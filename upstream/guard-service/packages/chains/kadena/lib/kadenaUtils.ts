import { BigNumber } from 'bignumber.js';
import { blake2b } from 'blakejs';
import { createPublicKey, verify } from 'crypto';

import { JsonBigIntFactory } from '@rosen-bridge/json-bigint';
import { TransactionFormatError } from '@rosen-chains/abstract-chain';

import {
  ACCOUNT_PREFIX,
  KADENA_NATIVE_DECIMALS,
  KADENA_NATIVE_MODULE,
  RECEIVER_GUARD_KEY,
} from './constants';
import { KadenaPaymentParams, KadenaTransfer } from './types';

const ADDRESS_REGEX = /^k:[0-9a-f]{64}$/;
const MODULE_REGEX = /^[A-Za-z_][A-Za-z0-9_-]*(\.[A-Za-z_][A-Za-z0-9_-]*)?$/;
const SIGNATURE_REGEX = /^[0-9a-f]{128}$/;
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/**
 * a JSON parser that keeps every number exact (as BigNumber)
 */
const ExactJson = JsonBigIntFactory({ alwaysParseAsBig: true });

/**
 * returns true if the address is a single-key account
 * @param address
 */
export const isValidAddress = (address: string): boolean =>
  ADDRESS_REGEX.test(address);

/**
 * returns true if the name is a well-formed module name
 * @param module
 */
export const isValidModule = (module: string): boolean =>
  MODULE_REGEX.test(module);

/**
 * returns the public key (hex) of a single-key account
 * @param address
 */
export const getPublicKey = (address: string): string => {
  if (!isValidAddress(address))
    throw new TransactionFormatError(
      `Address [${address}] is not a single-key account`,
    );
  return address.slice(ACCOUNT_PREFIX.length);
};

/**
 * returns blake2b-256 of a command
 * @param cmd
 */
export const hashCommandBytes = (cmd: string): Uint8Array =>
  blake2b(Buffer.from(cmd, 'utf-8'), undefined, 32);

/**
 * returns the hash of a command as it is used for transaction id
 * (base64url without padding)
 * @param cmd
 */
export const hashCommand = (cmd: string): string =>
  Buffer.from(hashCommandBytes(cmd)).toString('base64url');

/**
 * converts an amount in the smallest unit to a Pact decimal literal
 *  the result always has a fraction part and no needless trailing zeros
 *  e.g. (1500000n, 6) => 1.5 and (3000000n, 6) => 3.0
 * @param amount
 * @param decimals
 */
export const formatDecimal = (amount: bigint, decimals: number): string => {
  if (amount < 0n) throw new Error(`amount [${amount}] is negative`);
  if (!Number.isInteger(decimals) || decimals < 0)
    throw new Error(`invalid decimals [${decimals}]`);
  const digits = amount.toString().padStart(decimals + 1, '0');
  const integer = digits.slice(0, digits.length - decimals);
  const fraction = digits.slice(digits.length - decimals).replace(/0+$/, '');
  return `${integer}.${fraction === '' ? '0' : fraction}`;
};

/**
 * converts a decimal in plain notation to the smallest unit
 *  throws error if it has more decimal places than `decimals`
 * @param text e.g. 1.5
 * @param decimals
 */
export const parseDecimal = (text: string, decimals: number): bigint => {
  if (!/^(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(text))
    throw new TransactionFormatError(`invalid decimal [${text}]`);
  const [integer, fraction = ''] = text.split('.');
  const significantFraction = fraction.replace(/0+$/, '');
  if (significantFraction.length > decimals)
    throw new TransactionFormatError(
      `decimal [${text}] has more than [${decimals}] decimal places`,
    );
  return BigInt(integer + significantFraction.padEnd(decimals, '0'));
};

/**
 * builds a payment command in the one fixed form used by the bridge
 *  - one `transfer-create` per transfer, in the given order
 *  - the guard of the receiver is read from the command data
 *  - the only signer is the sender, with the gas capability and one
 *    transfer capability per transfer
 * @param params
 * @returns the command (a JSON string)
 */
export const buildPaymentCommand = (params: KadenaPaymentParams): string => {
  const senderKey = getPublicKey(params.sender);
  const receiverKey = getPublicKey(params.receiver);
  // a transfer from an account to itself always fails on chain
  if (params.receiver === params.sender)
    throw new TransactionFormatError(
      `a payment cannot be sent to the account [${params.sender}] that pays it`,
    );
  if (params.transfers.length === 0)
    throw new TransactionFormatError(`a payment needs at least one transfer`);
  const modules = new Set<string>();
  params.transfers.forEach((transfer) => {
    if (!isValidModule(transfer.module))
      throw new TransactionFormatError(
        `invalid module name [${transfer.module}]`,
      );
    if (modules.has(transfer.module))
      throw new TransactionFormatError(
        `module [${transfer.module}] is transferred more than once`,
      );
    if (transfer.amount <= 0n)
      throw new TransactionFormatError(
        `transfer amount of [${transfer.module}] is not positive`,
      );
    modules.add(transfer.module);
  });
  if (params.gasLimit <= 0n || params.gasPrice <= 0n)
    throw new TransactionFormatError(`gas limit and price must be positive`);

  const amounts = params.transfers.map((transfer) =>
    formatDecimal(transfer.amount, transfer.decimals),
  );
  const code = params.transfers
    .map(
      (transfer, index) =>
        `(${transfer.module}.transfer-create "${params.sender}" "${params.receiver}" (read-keyset "${RECEIVER_GUARD_KEY}") ${amounts[index]})`,
    )
    .join('\n');

  const command = {
    networkId: params.networkId,
    payload: {
      exec: {
        code: code,
        data: {
          [RECEIVER_GUARD_KEY]: { keys: [receiverKey], pred: 'keys-all' },
        },
      },
    },
    signers: [
      {
        pubKey: senderKey,
        scheme: 'ED25519',
        clist: [
          { name: `${KADENA_NATIVE_MODULE}.GAS`, args: [] },
          ...params.transfers.map((transfer, index) => ({
            name: `${transfer.module}.TRANSFER`,
            args: [params.sender, params.receiver, { decimal: amounts[index] }],
          })),
        ],
      },
    ],
    meta: {
      chainId: params.chainId,
      sender: params.sender,
      gasLimit: toSafeNumber(params.gasLimit, 'gasLimit'),
      gasPrice: Number(formatDecimal(params.gasPrice, KADENA_NATIVE_DECIMALS)),
      ttl: params.ttl,
      creationTime: params.creationTime,
    },
    nonce: params.nonce,
  };
  return JSON.stringify(command);
};

/**
 * parses a payment command and returns its parameters
 *  throws TransactionFormatError if the command is not exactly in the form
 *  built by `buildPaymentCommand`, i.e. if rebuilding the command from the
 *  returned parameters does not give the same text
 * @param cmd the command (a JSON string)
 * @param getDecimals returns decimals of a token module
 */
export const parsePaymentCommand = (
  cmd: string,
  getDecimals: (module: string) => number,
): KadenaPaymentParams => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let command: any;
  try {
    command = ExactJson.parse(cmd);
  } catch (e) {
    throw new TransactionFormatError(`command is not valid JSON: ${e}`);
  }
  let params: KadenaPaymentParams;
  try {
    const signers = command.signers;
    if (!Array.isArray(signers) || signers.length !== 1)
      throw new Error(`expected exactly one signer`);
    const clist = signers[0].clist;
    if (!Array.isArray(clist) || clist.length < 2)
      throw new Error(`signer has no transfer capability`);
    const sender = command.meta.sender;
    let receiver: string | undefined;
    const transfers: Array<KadenaTransfer> = clist
      .slice(1)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((capability: any) => {
        const name: string = capability.name;
        if (typeof name !== 'string' || !name.endsWith('.TRANSFER'))
          throw new Error(`unexpected capability [${name}]`);
        const module = name.slice(0, name.length - '.TRANSFER'.length);
        const args = capability.args;
        if (!Array.isArray(args) || args.length !== 3)
          throw new Error(`unexpected arguments of capability [${name}]`);
        if (receiver !== undefined && receiver !== args[1])
          throw new Error(`transfers have different receivers`);
        receiver = args[1];
        if (typeof args[2]?.decimal !== 'string')
          throw new Error(`amount of capability [${name}] is not a decimal`);
        const decimals = getDecimals(module);
        return {
          module: module,
          amount: parseDecimal(args[2].decimal, decimals),
          decimals: decimals,
        };
      });
    if (typeof receiver !== 'string') throw new Error(`no receiver found`);
    params = {
      networkId: command.networkId,
      chainId: command.meta.chainId,
      sender: sender,
      receiver: receiver,
      transfers: transfers,
      gasLimit: toBigInt(command.meta.gasLimit, 'gasLimit'),
      gasPrice: toBigInt(
        new BigNumber(command.meta.gasPrice).shiftedBy(KADENA_NATIVE_DECIMALS),
        'gasPrice',
      ),
      ttl: toSafeNumber(toBigInt(command.meta.ttl, 'ttl'), 'ttl'),
      creationTime: toSafeNumber(
        toBigInt(command.meta.creationTime, 'creationTime'),
        'creationTime',
      ),
      nonce: command.nonce,
    };
    if (
      typeof params.networkId !== 'string' ||
      typeof params.chainId !== 'string' ||
      typeof params.sender !== 'string' ||
      typeof params.nonce !== 'string'
    )
      throw new Error(`a text field is missing`);
  } catch (e) {
    if (e instanceof TransactionFormatError) throw e;
    throw new TransactionFormatError(
      `command is not a bridge payment command: ${e}`,
    );
  }

  let rebuilt: string;
  try {
    rebuilt = buildPaymentCommand(params);
  } catch (e) {
    throw new TransactionFormatError(
      `command is not a bridge payment command: ${e}`,
    );
  }
  if (rebuilt !== cmd)
    throw new TransactionFormatError(
      `command is not in the fixed form of bridge payment commands`,
    );
  return params;
};

/**
 * verifies an ed25519 signature
 * @param publicKey hex
 * @param message
 * @param signature hex
 */
export const verifySignature = (
  publicKey: string,
  message: Uint8Array,
  signature: string,
): boolean => {
  if (!SIGNATURE_REGEX.test(signature) || !/^[0-9a-f]{64}$/.test(publicKey))
    return false;
  try {
    const key = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(publicKey, 'hex')]),
      format: 'der',
      type: 'spki',
    });
    return verify(null, message, key, Buffer.from(signature, 'hex'));
  } catch {
    return false;
  }
};

/**
 * converts a parsed number to bigint
 *  throws error if it is not a non-negative integer
 * @param value
 * @param field name of the field, used in the error message
 */
const toBigInt = (value: unknown, field: string): bigint => {
  if (!BigNumber.isBigNumber(value) || !value.isInteger() || value.isNegative())
    throw new Error(`field [${field}] is not a non-negative integer`);
  return BigInt(value.toFixed());
};

/**
 * converts a bigint to number
 *  throws error if it is not a safe integer
 * @param value
 * @param field name of the field, used in the error message
 */
const toSafeNumber = (value: bigint, field: string): number => {
  const number = Number(value);
  if (!Number.isSafeInteger(number))
    throw new TransactionFormatError(
      `field [${field}] is not a safe integer: ${value}`,
    );
  return number;
};
