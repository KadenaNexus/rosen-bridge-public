import { isPlainObject, isString } from 'lodash-es';

import { MinimalOnChainRosenData } from '../../types';
import { KadenaEvent, KadenaPactValue, KadenaTransfer } from './types';

export const KADENA_NATIVE_MODULE = 'coin';
export const TRANSFER_EVENT = 'TRANSFER';
export const ROSEN_DATA_KEY = 'rosen';

const UNSIGNED_INTEGER_REGEX = /^(0|[1-9][0-9]*)$/;
const UNSIGNED_DECIMAL_REGEX = /^(0|[1-9][0-9]*)(\.[0-9]+)?$/;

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
    isString(to) &&
    isString(toAddress) &&
    isString(networkFee) &&
    isString(bridgeFee) &&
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

/**
 * returns the exec payload of a command (code and data), or undefined if
 * the command is not a valid exec command (e.g. a continuation)
 * @param cmd the signed command (a JSON string)
 */
export const getExecPayload = (
  cmd: string,
): { code: unknown; data: Record<string, unknown> } | undefined => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(cmd);
  } catch {
    return undefined;
  }
  if (!isPlainObject(parsed)) return undefined;
  const payload = (parsed as Record<string, unknown>).payload;
  if (!isPlainObject(payload)) return undefined;
  const exec = (payload as Record<string, unknown>).exec;
  if (!isPlainObject(exec)) return undefined;
  const data = (exec as Record<string, unknown>).data;
  if (!isPlainObject(data)) return undefined;
  return {
    code: (exec as Record<string, unknown>).code,
    data: data as Record<string, unknown>,
  };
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
  if ((kind !== 'decimal' && kind !== 'int') || !isString(text))
    return undefined;
  return UNSIGNED_DECIMAL_REGEX.test(text) ? text : undefined;
};

/**
 * converts a transfer event to KadenaTransfer, or undefined if the event is
 * not a well-formed transfer event
 * @param event
 */
export const parseTransferEvent = (
  event: KadenaEvent,
): KadenaTransfer | undefined => {
  if (event.name !== TRANSFER_EVENT || event.params.length !== 3)
    return undefined;
  const [sender, receiver, amount] = event.params;
  if (!isString(sender) || !isString(receiver)) return undefined;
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
 *  throws error if the amount has more decimal places than the token
 * @param amount e.g. 125.5
 * @param decimals decimals of the token
 */
export const toSmallestUnit = (amount: string, decimals: number): bigint => {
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
