import { ed25519 } from '@noble/curves/ed25519';

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

// a key made for these tests only
export const secretKey = new Uint8Array(32).fill(7);
export const publicKey = toHex(ed25519.getPublicKey(secretKey));
export const fromAddress = `k:${publicKey}`;
export const lockAddress = 'k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf';
export const ergoAddress = '9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd';

/**
 * a real command and its hash as returned by a mainnet node
 */
export const nodeCommand = {
  hash: '9k9eUxD7QftqAxBoi8-xa3A-OiJ0DziPGVsLIzB76Gs',
  cmd: '{"networkId":"mainnet01","payload":{"exec":{"code":"(coin.transfer \\"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15\\" \\"k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf\\" 125.5)","data":{"rosen":{"to":"ergo","toAddress":"9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd","networkFee":"1000000","bridgeFee":"3000000"}}}},"signers":[{"pubKey":"5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","clist":[{"name":"coin.GAS","args":[]},{"name":"coin.TRANSFER","args":["k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf",{"decimal":"125.5"}]}]}],"meta":{"chainId":"2","sender":"k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15","gasLimit":2500,"gasPrice":1e-07,"ttl":28800,"creationTime":1796151362},"nonce":"rosen-sample-kda-lock"}',
};

export const lockParams = {
  networkId: 'mainnet01',
  chainId: '2',
  module: 'coin',
  fromAddress: fromAddress,
  publicKey: publicKey,
  lockAddress: lockAddress,
  amount: '2.5',
  toChain: 'ergo',
  toAddress: ergoAddress,
  networkFee: '1000000',
  bridgeFee: '3000000',
  creationTime: 1796151362,
  nonce: 'rosen:lock:1796151422',
};

/**
 * the rule of the Rosen extractor for the code of a Kadena lock
 * (rosen-extractor, lib/getRosenData/kadena/utils.ts). A lock whose code
 * does not match is not seen by watchers and guards.
 */
const MODULE_PATTERN = '(?:[A-Za-z_][A-Za-z0-9_-]*\\.)?[A-Za-z_][A-Za-z0-9_-]*';
const ACCOUNT_PATTERN = '"([^"\\\\\\x00-\\x1f]*)"';
const SPACE = '[ \\t\\r\\n]';
export const EXTRACTOR_LOCK_CODE_REGEX = new RegExp(
  `^${SPACE}*\\(${SPACE}*(${MODULE_PATTERN})\\.(transfer|transfer-create)` +
    `${SPACE}+${ACCOUNT_PATTERN}${SPACE}+${ACCOUNT_PATTERN}` +
    `(${SPACE}+\\(${SPACE}*read-keyset${SPACE}+"[A-Za-z0-9_-]+"${SPACE}*\\))?` +
    `${SPACE}+([0-9]+\\.[0-9]+)${SPACE}*\\)${SPACE}*$`,
);

/**
 * KDA has 12 decimals on Kadena and 9 as a wrapped token on Ergo, so
 * amounts inside the bridge are counted with 9 decimals
 */
export const tokens = [
  {
    ergo: {
      tokenId: '1c7435e608ab710c56bbe0f635e2a5e86ddf856f7d3d2d1d4dfefa62fbbfb9b4',
      name: 'rsKDA',
      decimals: 9,
      type: 'EIP-004',
      residency: 'wrapped',
      extra: {},
    },
    kadena: {
      tokenId: 'kda',
      name: 'KDA',
      decimals: 12,
      type: 'native',
      residency: 'native',
      extra: {},
    },
  },
  {
    ergo: {
      tokenId: '2c7435e608ab710c56bbe0f635e2a5e86ddf856f7d3d2d1d4dfefa62fbbfb9b4',
      name: 'TEST',
      decimals: 2,
      type: 'EIP-004',
      residency: 'native',
      extra: {},
    },
    kadena: {
      tokenId: 'free.rosen-test-token',
      name: 'rsTEST',
      decimals: 2,
      type: 'fungible-v2',
      residency: 'wrapped',
      extra: {},
    },
  },
];
