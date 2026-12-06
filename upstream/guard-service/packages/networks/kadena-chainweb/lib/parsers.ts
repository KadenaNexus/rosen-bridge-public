import { BigNumber } from 'bignumber.js';

import { JsonBigIntFactory } from '@rosen-bridge/json-bigint';
import { UnexpectedApiError } from '@rosen-chains/abstract-chain';
import { KadenaEvent, KadenaPactValue, KadenaTx } from '@rosen-chains/kadena';

import { ChainwebBlockHeader } from './types';

/**
 * a JSON parser that keeps every number exact (as BigNumber), since amounts
 * are returned as JSON numbers with up to 12 decimals
 */
export const ExactJson = JsonBigIntFactory({ alwaysParseAsBig: true });

/**
 * decodes a base64url-encoded string to text
 * @param encoded
 */
export const decodeBase64Url = (encoded: string): string =>
  Buffer.from(encoded, 'base64url').toString('utf-8');

/**
 * returns the plain-notation text of a number given as number or text,
 * or undefined if it is not a number
 * @param value
 */
export const toNumberText = (value: unknown): string | undefined => {
  if (BigNumber.isBigNumber(value))
    return value.isFinite() ? value.toFixed() : undefined;
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint'
  ) {
    const number = new BigNumber(value.toString());
    if (number.isFinite()) return number.toFixed();
  }
  return undefined;
};

/**
 * converts a value parsed by the exact JSON parser to KadenaPactValue
 *  - a bare number becomes `{ decimal: <plain notation> }`
 *  - `{ int: n }` and `{ decimal: d }` keep their kind, with text content
 * @param value
 */
export const normalizePactValue = (value: unknown): KadenaPactValue => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (
    BigNumber.isBigNumber(value) ||
    typeof value === 'number' ||
    typeof value === 'bigint'
  ) {
    const text = toNumberText(value);
    if (text === undefined)
      throw new UnexpectedApiError(`unexpected number [${value}]`);
    return { decimal: text };
  }
  if (Array.isArray(value)) return value.map(normalizePactValue);
  if (typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 1) {
      const [key, inner] = entries[0];
      if (key === 'int' || key === 'decimal') {
        const text = toNumberText(inner);
        if (text !== undefined)
          return key === 'int' ? { int: text } : { decimal: text };
      }
    }
    return Object.fromEntries(
      entries.map(([key, inner]) => [key, normalizePactValue(inner)]),
    );
  }
  throw new UnexpectedApiError(`unexpected value type [${typeof value}]`);
};

/**
 * converts a decimal returned by a node (a bare number or `{ decimal }`)
 * to the smallest unit of a token, without floating point
 *  throws error if it has more decimal places than `decimals`
 * @param value a value parsed by the exact JSON parser
 * @param decimals
 */
export const decimalToSmallestUnit = (
  value: unknown,
  decimals: number,
): bigint => {
  const normalized = normalizePactValue(value);
  const text =
    normalized !== null &&
    typeof normalized === 'object' &&
    !Array.isArray(normalized)
      ? ((normalized as Record<string, unknown>).decimal ??
        (normalized as Record<string, unknown>).int)
      : undefined;
  if (typeof text !== 'string')
    throw new UnexpectedApiError(`value is not a number`);
  const shifted = new BigNumber(text).shiftedBy(decimals);
  if (!shifted.isInteger() || shifted.isNegative())
    throw new UnexpectedApiError(
      `number [${text}] is negative or has more than [${decimals}] decimal places`,
    );
  return BigInt(shifted.toFixed());
};

/**
 * converts a parsed number to a safe integer
 * @param value
 * @param field name of the field, used in the error message
 */
export const toSafeInteger = (value: unknown, field: string): number => {
  const text = toNumberText(value);
  const number = Number(text);
  if (text === undefined || !Number.isSafeInteger(number))
    throw new UnexpectedApiError(
      `field [${field}] is not a safe integer: ${text}`,
    );
  return number;
};

/**
 * parses a transaction of a block payload with its output
 * @param encodedTransaction base64url-encoded transaction
 * @param encodedOutput base64url-encoded transaction output
 */
export const parseTransaction = (
  encodedTransaction: string,
  encodedOutput: string,
): KadenaTx => {
  const transaction = JSON.parse(decodeBase64Url(encodedTransaction)) as {
    hash?: unknown;
    cmd?: unknown;
    sigs?: unknown;
  };
  if (
    typeof transaction.hash !== 'string' ||
    typeof transaction.cmd !== 'string'
  )
    throw new UnexpectedApiError(`transaction has no hash or cmd`);

  const output = ExactJson.parse(decodeBase64Url(encodedOutput)) as {
    reqKey?: unknown;
    gas?: unknown;
    txId?: unknown;
    result?: { status?: unknown };
    events?: unknown;
  };
  if (output.reqKey !== transaction.hash)
    throw new UnexpectedApiError(
      `output request key [${output.reqKey}] does not match transaction hash [${transaction.hash}]`,
    );
  const status = output.result?.status;
  if (status !== 'success' && status !== 'failure')
    throw new UnexpectedApiError(
      `unexpected status [${status}] for transaction [${transaction.hash}]`,
    );

  const rawEvents = Array.isArray(output.events) ? output.events : [];
  const events = rawEvents.map((event): KadenaEvent => {
    const params = normalizePactValue(event.params);
    if (
      typeof event.name !== 'string' ||
      typeof event.module?.name !== 'string' ||
      !Array.isArray(params)
    )
      throw new UnexpectedApiError(
        `unexpected event format in transaction [${transaction.hash}]`,
      );
    return {
      name: event.name,
      module: {
        namespace: event.module.namespace ?? null,
        name: event.module.name,
      },
      moduleHash: event.moduleHash,
      params: params,
    };
  });

  return {
    hash: transaction.hash,
    cmd: transaction.cmd,
    sigs: (Array.isArray(transaction.sigs) ? transaction.sigs : []).map(
      (signature: { sig?: unknown }) =>
        typeof signature?.sig === 'string' ? { sig: signature.sig } : {},
    ),
    status: status,
    gas: toSafeInteger(output.gas, 'gas'),
    txId:
      output.txId === null || output.txId === undefined
        ? null
        : toSafeInteger(output.txId, 'txId'),
    events: events,
  };
};

/**
 * reads a block header as a Chainweb node returns it
 *  A node returns a header in its default (binary, base64url) encoding
 *  unless object encoding is requested, and some public endpoints refuse
 *  that request. The binary layout is: feature flags (8 bytes), creation
 *  time (8), parent hash (32), adjacent parents (2-byte count, then per
 *  parent a 4-byte chain id and a 32-byte hash), target (32), payload hash
 *  (32), chain id (4), weight (32), height (8), version (4), epoch start
 *  (8), nonce (8), block hash (32); numbers are little-endian.
 * @param header the header as text (binary encoding) or as an object
 */
export const parseBlockHeader = (header: unknown): ChainwebBlockHeader => {
  if (typeof header !== 'string') {
    const object = header as Partial<ChainwebBlockHeader> | null;
    if (
      !object ||
      typeof object.hash !== 'string' ||
      typeof object.parent !== 'string' ||
      typeof object.payloadHash !== 'string'
    )
      throw new UnexpectedApiError('unexpected block header format');
    return {
      hash: object.hash,
      parent: object.parent,
      height: Number(object.height),
      creationTime: Number(object.creationTime),
      payloadHash: object.payloadHash,
    };
  }
  const bytes = Buffer.from(header, 'base64url');
  const hashAt = (offset: number) =>
    bytes.subarray(offset, offset + 32).toString('base64url');
  if (bytes.length < 50)
    throw new UnexpectedApiError('unexpected block header length');
  const adjacentsEnd = 50 + bytes.readUInt16LE(48) * 36;
  if (bytes.length !== adjacentsEnd + 160)
    throw new UnexpectedApiError('unexpected block header length');
  return {
    hash: hashAt(adjacentsEnd + 128),
    parent: hashAt(16),
    height: Number(bytes.readBigUInt64LE(adjacentsEnd + 100)),
    creationTime: Number(bytes.readBigUInt64LE(8)),
    payloadHash: hashAt(adjacentsEnd + 32),
  };
};
