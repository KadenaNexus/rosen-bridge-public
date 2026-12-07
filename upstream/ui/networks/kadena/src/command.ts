import { ed25519 } from '@noble/curves/ed25519';
import { blake2b } from '@noble/hashes/blake2b';

import {
  GAS_LIMIT,
  GAS_PRICE,
  MAX_CLOCK_DIFFERENCE,
  NATIVE_MODULE,
  NATIVE_TOKEN_ID,
  TTL,
} from './constants';

/**
 * This file has no access to the network or to the server environment, so
 * the wallet packages can use it in the browser to check what a wallet
 * returns.
 */

export interface LockCommandParams {
  networkId: string;
  chainId: string;
  /**
   * module of the token (`coin` for KDA)
   */
  module: string;
  fromAddress: string;
  publicKey: string;
  lockAddress: string;
  /**
   * the amount as a Pact decimal, e.g. `2.5`
   */
  amount: string;
  toChain: string;
  toAddress: string;
  networkFee: string;
  bridgeFee: string;
  /**
   * seconds since epoch
   */
  creationTime: number;
  nonce: string;
}

export interface UnsignedLockTx {
  cmd: string;
  hash: string;
  publicKey: string;
}

export interface SignedLockTx {
  cmd: string;
  hash: string;
  sigs: [{ sig: string }];
}

// the same rules as the Rosen extractor applies to the code of a lock
const MODULE_REGEX = /^(?:[A-Za-z_][A-Za-z0-9_-]*\.)?[A-Za-z_][A-Za-z0-9_-]*$/;
const AMOUNT_REGEX = /^[0-9]+\.[0-9]+$/;
const PUBLIC_KEY_REGEX = /^[0-9a-f]{64}$/;
const SIGNATURE_REGEX = /^[0-9a-f]{128}$/;
const UNSIGNED_INTEGER_REGEX = /^[0-9]+$/;
// printable ASCII without the double quote and the backslash
const PLAIN_TEXT_REGEX = /^[\x20\x21\x23-\x5b\x5d-\x7e]+$/;

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const hexToBytes = (hex: string): Uint8Array => {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(2 * i, 2 * i + 2), 16);
  return bytes;
};

const hashBytes = (cmd: string): Uint8Array =>
  blake2b(new TextEncoder().encode(cmd), { dkLen: 32 });

/**
 * returns the hash of a command, which is also its request key
 * (blake2b-256 of the command text, base64url without padding)
 * @param cmd
 */
export const hashCommand = (cmd: string): string => toBase64Url(hashBytes(cmd));

/**
 * checks that a signature is the signature of the given key over the
 * given command
 * @param cmd
 * @param publicKey
 * @param sig
 */
export const verifySignature = (cmd: string, publicKey: string, sig: string): boolean => {
  if (!PUBLIC_KEY_REGEX.test(publicKey) || !SIGNATURE_REGEX.test(sig)) return false;
  try {
    return ed25519.verify(hexToBytes(sig), hashBytes(cmd), hexToBytes(publicKey));
  } catch {
    return false;
  }
};

/**
 * returns the Pact module of a token of the Kadena token map
 * @param tokenId
 */
export const getTokenModule = (tokenId: string): string =>
  tokenId === NATIVE_TOKEN_ID ? NATIVE_MODULE : tokenId;

/**
 * converts an amount in the smallest unit of a token to a Pact decimal
 * (always with a decimal point, e.g. 2500000000000 with 12 decimals is `2.5`
 * and 3 with 0 decimals is `3.0`)
 * @param amount
 * @param decimals
 */
export const toPactDecimal = (amount: bigint, decimals: number): string => {
  if (amount <= 0n) throw Error(`amount [${amount}] is not positive`);
  if (!Number.isInteger(decimals) || decimals < 0) throw Error(`invalid decimals [${decimals}]`);
  const digits = amount.toString().padStart(decimals + 1, '0');
  const integer = digits.slice(0, digits.length - decimals);
  const fraction = digits.slice(digits.length - decimals).replace(/0+$/, '');
  return `${integer}.${fraction || '0'}`;
};

/**
 * converts a Pact decimal written as text to the smallest unit of a token
 * @param amount
 * @param decimals
 */
export const fromPactDecimal = (amount: string, decimals: number): bigint => {
  if (!/^[0-9]+(\.[0-9]+)?$/.test(amount)) throw Error(`invalid amount [${amount}]`);
  const [integer, fraction = ''] = amount.split('.');
  const significant = fraction.replace(/0+$/, '');
  if (significant.length > decimals)
    throw Error(`amount [${amount}] has more than [${decimals}] decimal places`);
  return BigInt(integer + significant.padEnd(decimals, '0'));
};

/**
 * returns the Pact code of a lock: exactly one transfer call with literal
 * arguments
 *
 * This shape is fixed. Watchers and guards accept a lock only when its
 * code is exactly this one call, because a transfer event alone does not
 * prove that funds moved. Any other shape (a wrapper, a second call, a
 * comment) is not recognized as a deposit.
 * @param module
 * @param fromAddress
 * @param lockAddress
 * @param amount
 */
export const buildLockCode = (
  module: string,
  fromAddress: string,
  lockAddress: string,
  amount: string,
): string => {
  if (!MODULE_REGEX.test(module)) throw Error(`invalid token module [${module}]`);
  if (!AMOUNT_REGEX.test(amount)) throw Error(`invalid amount [${amount}]`);
  for (const account of [fromAddress, lockAddress])
    if (!PLAIN_TEXT_REGEX.test(account))
      throw Error(`account [${account}] has characters that cannot be used in a lock`);
  if (fromAddress === lockAddress) throw Error('the sender is the bridge wallet');
  return `(${module}.transfer "${fromAddress}" "${lockAddress}" ${amount})`;
};

/**
 * returns the command of a lock as text, ready to be signed
 * The text is plain ASCII, because some wallets hash other characters
 * differently from a node.
 * @param params
 */
export const buildLockCommand = (params: LockCommandParams): string => {
  if (!PUBLIC_KEY_REGEX.test(params.publicKey))
    throw Error(`invalid public key [${params.publicKey}]`);
  for (const fee of [params.networkFee, params.bridgeFee])
    if (!UNSIGNED_INTEGER_REGEX.test(fee)) throw Error(`invalid fee [${fee}]`);
  for (const text of [
    params.toChain,
    params.toAddress,
    params.networkId,
    params.chainId,
    params.nonce,
  ])
    if (!PLAIN_TEXT_REGEX.test(text))
      throw Error(`[${text}] has characters that cannot be used in a lock`);

  const code = buildLockCode(params.module, params.fromAddress, params.lockAddress, params.amount);

  return JSON.stringify({
    networkId: params.networkId,
    payload: {
      exec: {
        code: code,
        data: {
          rosen: {
            to: params.toChain,
            toAddress: params.toAddress,
            networkFee: params.networkFee,
            bridgeFee: params.bridgeFee,
          },
        },
      },
    },
    signers: [
      {
        pubKey: params.publicKey,
        clist: [
          { name: 'coin.GAS', args: [] },
          {
            name: `${params.module}.TRANSFER`,
            args: [params.fromAddress, params.lockAddress, { decimal: params.amount }],
          },
        ],
      },
    ],
    meta: {
      chainId: params.chainId,
      sender: params.fromAddress,
      gasLimit: GAS_LIMIT,
      gasPrice: GAS_PRICE,
      ttl: TTL,
      creationTime: params.creationTime,
    },
    nonce: params.nonce,
  });
};

/**
 * writes a JSON value with its keys in order, so two commands can be
 * compared by what they say instead of how they are written
 */
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value === 'object' && value !== null)
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
      .join(',')}}`;
  return JSON.stringify(value);
};

const MAX_JSON_DEPTH = 32;
// a JSON string: no raw control character, only the escapes JSON knows
const JSON_CONTROL_RANGE = '\\u0000-\\u001f';
const JSON_STRING_REGEX = new RegExp(
  `"(?:[^"\\\\${JSON_CONTROL_RANGE}]|\\\\(?:["\\\\/bfnrt]|u[0-9a-fA-F]{4}))*"`,
  'y',
);
const JSON_NUMBER_REGEX = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
const JSON_SPACE_REGEX = /[ \t\r\n]*/y;

/**
 * checks that a text is one JSON value in which no object has the same key
 * twice
 *
 * A JSON object with a repeated key has no single meaning: `JSON.parse`
 * keeps the last value, a Kadena node keeps the first. Keys are compared
 * after decoding, so `"code"` and `"\u0063ode"` count as the same key. The
 * Rosen extractor applies the same rule to a lock.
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

/**
 * checks that two commands are the same transaction in every field, even
 * if their text differs (order of keys, spacing, how a number is written)
 * @param a
 * @param b
 */
export const isSameCommand = (a: string, b: string): boolean => {
  // a command with a repeated key is not one transaction: a node and
  // JSON.parse read different values from it
  if (!hasUniqueJsonKeys(a) || !hasUniqueJsonKeys(b)) return false;
  try {
    return canonical(JSON.parse(a)) === canonical(JSON.parse(b));
  } catch {
    return false;
  }
};

const LOCK_NONCE_REGEX = /^rosen:lock:[0-9]{1,12}$/;

/**
 * checks, before a wallet is asked to sign, that a command built elsewhere
 * (by the server of the website) is exactly the lock the user asked for
 *
 * The command is not inspected field by field. It is built again here from
 * the transfer the user reviewed, and the two texts must be equal character
 * for character. So nothing can differ: not the code, the data, the chain,
 * the gas, the time to live, the signer or its capabilities, and there can
 * be no extra or repeated field. Only the creation time and the nonce are
 * taken from the command, and both are checked.
 * @param cmd the command to check
 * @param expected the lock as the user asked for it
 * @param now the current time in seconds since epoch
 */
export const verifyLockCommand = (
  cmd: string,
  expected: Omit<LockCommandParams, 'creationTime' | 'nonce'>,
  now: number,
): void => {
  if (typeof cmd !== 'string' || !hasUniqueJsonKeys(cmd))
    throw Error('the lock is not a command with one meaning');
  let creationTime: unknown;
  let nonce: unknown;
  try {
    const parsed = JSON.parse(cmd);
    creationTime = parsed?.meta?.creationTime;
    nonce = parsed?.nonce;
  } catch {
    throw Error('the lock is not a command');
  }
  if (
    typeof creationTime !== 'number' ||
    !Number.isInteger(creationTime) ||
    creationTime > now + MAX_CLOCK_DIFFERENCE ||
    creationTime < now - MAX_CLOCK_DIFFERENCE
  )
    throw Error('the creation time of the lock is not the current time');
  if (typeof nonce !== 'string' || !LOCK_NONCE_REGEX.test(nonce))
    throw Error('the nonce of the lock is not a lock nonce');

  const rebuilt = buildLockCommand({ ...expected, creationTime: creationTime, nonce: nonce });
  if (rebuilt !== cmd) throw Error('the lock is not the transfer that was asked for');
};

/**
 * finds the signature of a lock in whatever a wallet returned
 *
 * Wallets do not agree on the shape of a quicksign answer (`responses`,
 * `quickSignData`, `results`, a bare signed command), and a hash they
 * return is not always the hash of the command they return. So this does
 * not rely on the shape or on the hash: it walks the answer, refuses it if
 * it names a failure, another key or a command that is another
 * transaction, and accepts a signature only if it is the signature of the
 * expected key over the command.
 *
 * Some wallets write the command again before they sign it. Such a command
 * is accepted only if every field of it equals the lock that was sent to
 * the wallet; the returned lock then carries the text the wallet signed.
 * @param unsigned the lock that was sent to the wallet
 * @param answer what the wallet returned
 */
export const readWalletSignature = (unsigned: UnsignedLockTx, answer: unknown): SignedLockTx => {
  if (hashCommand(unsigned.cmd) !== unsigned.hash)
    throw Error('the hash of the lock does not belong to its command');
  if (!hasUniqueJsonKeys(unsigned.cmd)) throw Error('the lock has a field twice');

  const candidates: string[] = [];
  const commands: string[] = [unsigned.cmd];
  let failure: string | undefined;
  let otherTransaction = false;
  let otherKey = false;
  let seen = 0;

  const parse = (value: unknown): unknown => {
    if (typeof value === 'string' && /^\s*[[{]/.test(value)) {
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    }
    return value;
  };

  const walk = (raw: unknown, depth: number): void => {
    if (depth > 8 || ++seen > 2000) return;
    const value = parse(raw);
    if (value === null || value === undefined) return;
    if (typeof value === 'string') {
      if (SIGNATURE_REGEX.test(value.toLowerCase())) candidates.push(value.toLowerCase());
      return;
    }
    if (typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1);
      return;
    }
    const record = value as Record<string, unknown>;

    const verdict =
      typeof record.result === 'string'
        ? record.result
        : typeof record.status === 'string'
          ? record.status
          : undefined;
    if (verdict && /^(fail|failure|failed|error|nosig|reject|rejected)$/i.test(verdict)) {
      const reason =
        typeof record.msg === 'string'
          ? record.msg
          : typeof record.message === 'string'
            ? record.message
            : '';
      failure = reason.slice(0, 200) || verdict;
    }

    if (typeof record.cmd === 'string' && record.cmd !== unsigned.cmd) {
      if (isSameCommand(record.cmd, unsigned.cmd)) {
        if (!commands.includes(record.cmd) && commands.length < 4) commands.push(record.cmd);
      } else otherTransaction = true;
    }

    if (typeof record.sig === 'string' && SIGNATURE_REGEX.test(record.sig.toLowerCase())) {
      const key = [record.pubKey, record.publicKey, record.pubkey].find(
        (item) => typeof item === 'string',
      ) as string | undefined;
      if (key !== undefined && key.toLowerCase() !== unsigned.publicKey) otherKey = true;
    }

    for (const [key, item] of Object.entries(record)) {
      // a command is compared above as a whole and is not walked
      if (key === 'cmd') continue;
      // sigs given as a map from key to signature
      if (
        key === 'sigs' &&
        item !== null &&
        typeof item === 'object' &&
        !Array.isArray(item) &&
        Object.keys(item).some((signer) => signer.toLowerCase() !== unsigned.publicKey)
      )
        otherKey = true;
      walk(item, depth + 1);
    }
  };

  walk(answer, 0);

  if (failure !== undefined) throw Error(`the wallet did not sign: ${failure}`);
  if (otherTransaction) throw Error('the wallet returned another transaction than the lock');
  if (otherKey) throw Error('the wallet signed with another key than the connected account');

  for (const cmd of commands)
    for (const sig of candidates.slice(0, 16))
      if (verifySignature(cmd, unsigned.publicKey, sig))
        return { cmd: cmd, hash: hashCommand(cmd), sigs: [{ sig: sig }] };

  throw Error('the wallet returned no valid signature for the lock');
};
