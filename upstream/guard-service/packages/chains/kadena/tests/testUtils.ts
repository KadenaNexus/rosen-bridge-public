import { generateKeyPairSync, sign } from 'crypto';
import { vi } from 'vitest';

import { TokenMap } from '@rosen-bridge/tokens';
import {
  AssetBalance,
  PaymentTransaction,
  TransactionType,
} from '@rosen-chains/abstract-chain';

import {
  KadenaChain,
  KadenaConfigs,
  KadenaPaymentParams,
  KadenaUtils,
  Serializer,
} from '../lib';
import TestKadenaNetwork from './network/testKadenaNetwork';
import * as testData from './testData';

// a key pair generated for each test run; it is used as the lock address
const keyPair = generateKeyPairSync('ed25519');
export const lockPublicKey = keyPair.publicKey
  .export({ format: 'der', type: 'spki' })
  .subarray(12)
  .toString('hex');
export const lockAddress = `k:${lockPublicKey}`;
export const receiverAddress = `k:${'cd'.repeat(32)}`;
export const coldAddress = `k:${'c0'.repeat(32)}`;
export const chainTime = 1796324201;

/**
 * signs a message with the key of the lock address
 * @param message
 */
export const signWithLockKey = (message: Uint8Array): string =>
  sign(null, message, keyPair.privateKey).toString('hex');

export const configs: KadenaConfigs = {
  fee: 250000000n,
  addresses: {
    lock: lockAddress,
    cold: coldAddress,
    permit: 'permit',
    fraud: 'fraud',
  },
  rwtId: '9410db5b39388c6b515160e7248346d7ec63d5457292326da12a26cc02efb526',
  confirmations: {
    observation: 5,
    payment: 9,
    cold: 10,
    manual: 11,
    arbitrary: 12,
  },
  networkId: 'mainnet01',
  chainId: '2',
  gasLimit: 2500n,
  gasPrice: 100000n,
  ttl: 28800,
  creationTimeTolerance: 600,
  expiryMargin: 300,
};

export const mockedSignMediator = {
  sign: vi.fn(),
  isInSign: vi.fn().mockResolvedValue(true),
};

/**
 * generates a token map with the test tokens
 */
export const generateTokenMap = async (): Promise<TokenMap> => {
  const tokenMap = new TokenMap();
  await tokenMap.updateConfigByJson(testData.tokens);
  return tokenMap;
};

/**
 * generates a KadenaChain with a mocked network
 * @param overrideConfigs configs to change
 */
export const generateChain = async (
  overrideConfigs: Partial<KadenaConfigs> = {},
) => {
  const network = new TestKadenaNetwork();
  // the chain reports the decimals of the test token map
  vi.spyOn(network, 'getTokenDetail').mockImplementation(async (tokenId) => ({
    tokenId: tokenId,
    name: tokenId,
    decimals: tokenId === testData.kbUsdc ? 6 : 12,
  }));
  const chain = new KadenaChain(
    network,
    { ...configs, ...overrideConfigs },
    await generateTokenMap(),
    mockedSignMediator,
  );
  return { chain, network };
};

/**
 * mocks `hasLockAddressEnoughAssets` of a chain
 * @param chain
 * @param result
 */
export const mockHasLockAddressEnoughAssets = (
  chain: KadenaChain,
  result: boolean,
) => vi.spyOn(chain, 'hasLockAddressEnoughAssets').mockResolvedValue(result);

/**
 * default parameters of a payment command of the test chain:
 * 1.5 KDA from the lock address to the receiver
 */
export const paymentParams = (
  override: Partial<KadenaPaymentParams> = {},
): KadenaPaymentParams => ({
  networkId: configs.networkId,
  chainId: configs.chainId,
  sender: lockAddress,
  receiver: receiverAddress,
  transfers: [{ module: 'coin', amount: 1500000000000n, decimals: 12 }],
  gasLimit: configs.gasLimit,
  gasPrice: configs.gasPrice,
  ttl: configs.ttl,
  creationTime: chainTime,
  nonce: `rosen:${testData.eventId}:0`,
  ...override,
});

/**
 * generates a PaymentTransaction from a command
 * @param cmd
 * @param options
 */
export const toPaymentTransaction = (
  cmd: string,
  options: {
    eventId?: string;
    txType?: TransactionType;
    sigs?: Array<{ sig: string }>;
    txId?: string;
    hash?: string;
  } = {},
): PaymentTransaction => {
  const hash = KadenaUtils.hashCommand(cmd);
  return new PaymentTransaction(
    'kadena',
    options.txId ?? hash,
    options.eventId ?? testData.eventId,
    Serializer.serialize({
      cmd: cmd,
      hash: options.hash ?? hash,
      sigs: options.sigs ?? [],
    }),
    options.txType ?? TransactionType.payment,
  );
};

/**
 * generates a PaymentTransaction from parameters of a payment command
 * @param override parameters to change
 * @param options
 */
export const generatePaymentTransaction = (
  override: Partial<KadenaPaymentParams> = {},
  options: Parameters<typeof toPaymentTransaction>[1] = {},
): PaymentTransaction =>
  toPaymentTransaction(
    KadenaUtils.buildPaymentCommand(paymentParams(override)),
    options,
  );

/**
 * the wrapped maximum fee of a command with the test configs:
 * 2500 gas * 100000 = 250000000 (12 decimals) = 250000 (9 decimals)
 */
export const wrappedCommandFee = 250000n;

export const emptyAssets = (): AssetBalance => ({
  nativeToken: 0n,
  tokens: [],
});
