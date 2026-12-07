import { isPlainObject, isString } from 'lodash-es';

import { MinimalOnChainRosenData } from '../../types';
import { KadenaEvent, KadenaPactValue, KadenaTransfer } from './types';

export const KADENA_NATIVE_MODULE = 'coin';
export const TRANSFER_EVENT = 'TRANSFER';
export const ROSEN_DATA_KEY = 'rosen';

const UNSIGNED_INTEGER_REGEX = /^(0|[1-9][0-9]*)$/;
const UNSIGNED_DECIMAL_REGEX = /^(0|[1-9][0-9]*)(\.[0-9]+)?$/;
const MAX_DECIMAL_PLACES = 255;

/**
 * Parse and validate Rosen data written in the data of a command
 * @param data value of the `rosen` key in the command data
 * @returns Rosen data or undefined if it is invalid
 */
export const parseRosenData = (
  data: unknown,
): MinimalOnChainRosenData | undefined => {
  if (!isPlainObject(data)) return undefined;
  const { to, toAddress, networkFee, bridgeFee } = data as Record<
    string,
    unknown
  >;
  if (
    typeof to === 'string' &&
    to.trim().length > 0 &&
    typeof toAddress === 'string' &&
    toAddress.trim().length > 0 &&
    typeof networkFee === 'string' &&
    typeof bridgeFee === 'string' &&
    UNSIGNED_INTEGER_REGEX.test(networkFee) &&
    UNSIGNED_INTEGER_REGEX.test(bridgeFee)
  ) {
    return {
      toChain: to,
      toAddress: toAddress,
      bridgeFee: bridgeFee,
      networkFee: networkFee,
    };
  }
  return undefined;
};

// the only code accepted in a lock transaction: one call of `transfer` or
// `transfer-create` of one module with literal arguments, and nothing else
const MODULE_PATTERN = '(?:[A-Za-z_][A-Za-z0-9_-]*\\.)?[A-Za-z_][A-Za-z0-9_-]*';
const ACCOUNT_PATTERN = '"([^"\\\\\\x00-\\x1f]*)"';
const SPACE = '[ \\t\\r\\n]';
const LOCK_CODE_REGEX = new RegExp(
  `^${SPACE}*\\(${SPACE}*(${MODULE_PATTERN})\\.(transfer|transfer-create)` +
    `${SPACE}+${ACCOUNT_PATTERN}${SPACE}+${ACCOUNT_PATTERN}` +
    `(${SPACE}+\\(${SPACE}*read-keyset${SPACE}+"[A-Za-z0-9_-]+"${SPACE}*\\))?` +
    `${SPACE}+([0-9]+\\.[0-9]+)${SPACE}*\\)${SPACE}*$`,
);

/**
 * reads the transfer written in the code of a lock transaction
 *  The code must be exactly one `transfer` or `transfer-create` call with
 *  literal arguments. Any other code is refused, because a transfer event
 *  alone does not prove that funds moved: Pact emits the event when the
 *  TRANSFER capability is acquired, before the balances change, and a
 *  failure inside `(try ...)` is caught while the event stays in the result
 *  of a successful transaction. A single plain call either moves the funds
 *  or fails the whole transaction.
 * @param code the Pact code of the command
 * @returns the transfer, or undefined if the code has any other shape
 */
export const parseLockCode = (code: unknown): KadenaTransfer | undefined => {
  if (!isString(code)) return undefined;
  const match = LOCK_CODE_REGEX.exec(code);
  if (!match) return undefined;
  const [, module, call, sender, receiver, guard, amount] = match;
  // `transfer-create` takes a guard, `transfer` does not
  if ((call === 'transfer-create') !== (guard !== undefined)) return undefined;
  return {
    module: module,
    sender: sender,
    receiver: receiver,
    amount: amount,
  };
};

const MAX_JSON_DEPTH = 32;
// a JSON string: no raw control character, only the escapes JSON knows
const JSON_CONTROL_RANGE = '\\u0000-\\u001f';
const JSON_STRING_REGEX = new RegExp(
  `"(?:[^"\\\\${JSON_CONTROL_RANGE}]|\\\\(?:["\\\\/bfnrt]|u[0-9a-fA-F]{4}))*"`,
  'y',
);
const JSON_NUMBER_REGEX =
  /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
const JSON_SPACE_REGEX = /[ \t\r\n]*/y;

/**
 * checks that a text is one JSON value in which no object has the same key
 * twice
 *
 * A JSON object with a repeated key has no single meaning: `JSON.parse`
 * keeps the last value, a Kadena node keeps the first. A command with two
 * `code` fields is therefore one transaction for the node and another for
 * a reader that uses `JSON.parse`. Keys are compared after decoding, so
 * `"code"` and `"\u0063ode"` count as the same key.
 * @param text
 */
export const hasUniqueJsonKeys = (text: string): boolean => {
  let index = 0;

  const match = (regex: RegExp): string | undefined => {
    regex.lastIndex = index;
    const found = regex.exec(text);
    if (!found) return undefined;
    index += found[0].length;
    return found[0];
  };
  const skipSpace = (): void => {
    match(JSON_SPACE_REGEX);
  };

  const readValue = (depth: number): boolean => {
    if (depth > MAX_JSON_DEPTH) return false;
    skipSpace();
    const char = text[index];
    if (char === '{') {
      index++;
      const keys = new Set<string>();
      skipSpace();
      if (text[index] === '}') {
        index++;
        return true;
      }
      for (;;) {
        skipSpace();
        const literal = match(JSON_STRING_REGEX);
        if (literal === undefined) return false;
        const key = JSON.parse(literal) as string;
        if (keys.has(key)) return false;
        keys.add(key);
        skipSpace();
        if (text[index++] !== ':') return false;
        if (!readValue(depth + 1)) return false;
        skipSpace();
        const next = text[index++];
        if (next === '}') return true;
        if (next !== ',') return false;
      }
    }
    if (char === '[') {
      index++;
      skipSpace();
      if (text[index] === ']') {
        index++;
        return true;
      }
      for (;;) {
        if (!readValue(depth + 1)) return false;
        skipSpace();
        const next = text[index++];
        if (next === ']') return true;
        if (next !== ',') return false;
      }
    }
    if (char === '"') return match(JSON_STRING_REGEX) !== undefined;
    for (const word of ['true', 'false', 'null']) {
      if (text.startsWith(word, index)) {
        index += word.length;
        return true;
      }
    }
    return match(JSON_NUMBER_REGEX) !== undefined;
  };

  if (!readValue(0)) return false;
  skipSpace();
  return index === text.length;
};

const hasExactKeys = (
  value: Record<string, unknown>,
  required: string[],
  optional: string[] = [],
): boolean => {
  const keys = Object.keys(value);
  return (
    required.every((key) => keys.includes(key)) &&
    keys.every((key) => required.includes(key) || optional.includes(key))
  );
};

/**
 * returns the exec payload of a command (code and data), or undefined if
 * the command is not an exec command of the one known shape
 *
 * The reader must see the same transaction as the node ran, so a command
 * is refused when its meaning could depend on who parses it:
 * - any JSON object in it has the same key twice (see hasUniqueJsonKeys)
 * - it has a field this reader does not know, at the top level, in the
 *   payload or in the exec payload (e.g. a payload with both `exec` and
 *   `cont`)
 * @param cmd the signed command (a JSON string)
 */
export const getExecPayload = (
  cmd: string,
): { code: string; data: Record<string, unknown> } | undefined => {
  if (typeof cmd !== 'string' || !hasUniqueJsonKeys(cmd)) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(cmd);
  } catch {
    return undefined;
  }
  if (!isPlainObject(parsed)) return undefined;
  const command = parsed as Record<string, unknown>;
  if (
    !hasExactKeys(
      command,
      ['networkId', 'payload', 'signers', 'meta', 'nonce'],
      ['verifiers'],
    )
  )
    return undefined;
  // a command with verifier plugins is not a plain transfer
  if (
    command.verifiers !== undefined &&
    !(Array.isArray(command.verifiers) && command.verifiers.length === 0)
  )
    return undefined;
  const payload = command.payload;
  if (!isPlainObject(payload)) return undefined;
  if (!hasExactKeys(payload as Record<string, unknown>, ['exec']))
    return undefined;
  const exec = (payload as Record<string, unknown>).exec;
  if (!isPlainObject(exec)) return undefined;
  const fields = exec as Record<string, unknown>;
  if (!hasExactKeys(fields, ['code', 'data'])) return undefined;
  const { code, data } = fields;
  if (typeof code !== 'string' || !isPlainObject(data)) return undefined;
  return { code, data: data as Record<string, unknown> };
};

/**
 * returns the data of an exec command, or undefined if the command is not
 * a valid exec command (e.g. a continuation)
 * @param cmd the signed command (a JSON string)
 */
export const getExecData = (cmd: string): Record<string, unknown> | undefined =>
  getExecPayload(cmd)?.data;

/**
 * returns the fully qualified name of the module of an event
 * @param event
 */
export const getModuleName = (event: KadenaEvent): string =>
  event.module.namespace
    ? `${event.module.namespace}.${event.module.name}`
    : event.module.name;

/**
 * returns the plain text of a number value, or undefined if the value is
 * not a non-negative number
 * @param value
 */
const getAmountText = (value: KadenaPactValue): string | undefined => {
  if (!isPlainObject(value)) return undefined;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length !== 1) return undefined;
  const [kind, text] = entries[0];
  if (typeof text !== 'string') return undefined;
  if (kind === 'int' && UNSIGNED_INTEGER_REGEX.test(text)) return text;
  if (kind === 'decimal' && UNSIGNED_DECIMAL_REGEX.test(text)) return text;
  return undefined;
};

/**
 * converts a transfer event to KadenaTransfer, or undefined if the event is
 * not a well-formed transfer event
 * @param event
 */
export const parseTransferEvent = (
  event: KadenaEvent,
): KadenaTransfer | undefined => {
  if (
    event?.name !== TRANSFER_EVENT ||
    !Array.isArray(event.params) ||
    event.params.length !== 3 ||
    typeof event.module?.name !== 'string' ||
    event.module.name.length === 0 ||
    (event.module.namespace !== null &&
      (typeof event.module.namespace !== 'string' ||
        event.module.namespace.length === 0)) ||
    typeof event.moduleHash !== 'string' ||
    event.moduleHash.length === 0
  )
    return undefined;
  const [sender, receiver, amount] = event.params;
  if (
    typeof sender !== 'string' ||
    typeof receiver !== 'string' ||
    receiver.length === 0
  )
    return undefined;
  const amountText = getAmountText(amount);
  if (amountText === undefined) return undefined;
  return {
    module: getModuleName(event),
    sender: sender,
    receiver: receiver,
    amount: amountText,
    moduleHash: event.moduleHash,
  };
};

/**
 * converts an amount in plain decimal notation to the smallest unit of
 * the token, without using floating point numbers
 *  throws if the precision is invalid or the amount exceeds it
 * @param amount e.g. 125.5
 * @param decimals decimals of the token
 */
export const toSmallestUnit = (amount: string, decimals: number): bigint => {
  if (
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > MAX_DECIMAL_PLACES
  )
    throw Error(`invalid decimal precision [${decimals}]`);
  if (!UNSIGNED_DECIMAL_REGEX.test(amount))
    throw Error(`invalid amount [${amount}]`);
  const [integer, fraction = ''] = amount.split('.');
  const significantFraction = fraction.replace(/0+$/, '');
  if (significantFraction.length > decimals)
    throw Error(
      `amount [${amount}] has more than [${decimals}] decimal places`,
    );
  return BigInt(integer + significantFraction.padEnd(decimals, '0'));
};
