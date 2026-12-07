import { ed25519 } from '@noble/curves/ed25519';
import { blake2b } from '@noble/hashes/blake2b';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type RosenChainToken, type RosenTokens, TokenMap } from '@rosen-bridge/tokens';
import { generateLockTx } from '@rosen-network/kadena';
import { KadenaNetwork } from '@rosen-network/kadena/dist/client';
import {
  hashCommand,
  type SignedLockTx,
  type UnsignedLockTx,
} from '@rosen-network/kadena/dist/command';
import {
  ConnectionRejectedError,
  SubmitTransactionError,
  UserDeniedTransactionSignatureError,
  type WalletTransferParams,
} from '@rosen-ui/wallet-api';

import { EckoWallet } from '../../src';

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

// a key made for these tests only
const secretKey = new Uint8Array(32).fill(7);
const publicKey = toHex(ed25519.getPublicKey(secretKey));
const account = `k:${publicKey}`;
const lockAddress = 'k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf';
const ergoAddress = '9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd';

const signCommand = (cmd: string): string =>
  toHex(ed25519.sign(blake2b(new TextEncoder().encode(cmd), { dkLen: 32 }), secretKey));

const tokens = [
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
];
const kda = tokens[0].kadena as unknown as RosenChainToken;

const getTokenMap = async (): Promise<TokenMap> => {
  const tokenMap = new TokenMap();
  await tokenMap.updateConfigByJson(tokens as unknown as RosenTokens);
  return tokenMap;
};

const transferParams: WalletTransferParams = {
  token: kda,
  amount: 2500000000n,
  fromChain: 'kadena',
  toChain: 'ergo',
  toAddress: ergoAddress,
  bridgeFee: 3000000n,
  networkFee: 1000000n,
  lockAddress: lockAddress,
};

type Request = { method: string; networkId?: string; data?: Record<string, unknown> };

/**
 * a stand-in for the object eckoWALLET adds to the page
 * @param quickSign what the wallet answers to a signing request
 */
const mockProvider = (quickSign: (cmd: string) => unknown) => {
  const requests: Request[] = [];
  const provider = {
    isKadena: true,
    request: vi.fn(async (request: Request): Promise<unknown> => {
      requests.push(request);
      switch (request.method) {
        case 'kda_connect':
        case 'kda_checkStatus':
          return { status: 'success' };
        case 'kda_requestAccount':
          return { status: 'success', wallet: { account: account, publicKey: publicKey } };
        case 'kda_requestQuickSign': {
          const datas = request.data?.commandSigDatas as Array<{ cmd: string }>;
          return quickSign(datas[0].cmd);
        }
        default:
          return { status: 'fail', message: 'unknown method' };
      }
    }),
  };
  vi.stubGlobal('window', { kadena: provider });
  return { provider, requests };
};

const eckoAnswer = (cmd: string, key = 'quickSignData') => ({
  status: 'success',
  [key]: [
    {
      commandSigData: { cmd: cmd, sigs: [{ pubKey: publicKey, sig: signCommand(cmd) }] },
      outcome: { result: 'success' },
    },
  ],
});

const setup = (
  generate: (
    params: Parameters<ReturnType<typeof generateLockTx>>[0],
  ) => Promise<UnsignedLockTx> = generateLockTx(getTokenMap),
) => {
  const submitTransaction = vi.fn(async (signed: SignedLockTx) => signed.hash);
  const getBalance = vi.fn(async () => 1234500000000000n);
  const network = new KadenaNetwork({
    lockAddress: lockAddress,
    nextHeightInterval: 20,
    calculateFee: vi.fn(),
    getMinTransfer: vi.fn(),
    validateAddress: vi.fn(),
    generateLockTx: generate,
    getBalance: getBalance,
    submitTransaction: submitTransaction,
  });
  const wallet = new EckoWallet({ networks: [network], getTokenMap });
  return { wallet, submitTransaction, getBalance };
};

beforeEach(() => {
  vi.stubEnv('KADENA_CHAINWEB_API', 'https://node.example/chainweb/0.0/mainnet01');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('EckoWallet', () => {
  describe('isAvailable', () => {
    /**
     * @target EckoWallet.isAvailable should be true only when the page has
     * the eckoWALLET object
     * @dependencies
     * @scenario
     * - run test without the object, with another object under the same
     *   name, and with the eckoWALLET object
     * @expected
     * - only the last should be available
     */
    it('should be true only when the page has the eckoWALLET object', () => {
      const { wallet } = setup();

      vi.stubGlobal('window', {});
      expect(wallet.isAvailable()).toBe(false);

      vi.stubGlobal('window', { kadena: { request: vi.fn() } });
      expect(wallet.isAvailable()).toBe(false);

      mockProvider(() => undefined);
      expect(wallet.isAvailable()).toBe(true);
    });

    /**
     * @target EckoWallet.isAvailable should be false inside the browser of
     * the Linx app
     * @dependencies
     * @scenario
     * - mock the wallet object in a browser that names Linx
     * - run test
     * @expected
     * - it should not be available (the Linx wallet is, there)
     */
    it('should be false inside the browser of the Linx app', () => {
      const { wallet } = setup();
      const { provider } = mockProvider(() => undefined);
      vi.stubGlobal('window', {
        kadena: provider,
        navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7) Linx/2.4' },
      });

      expect(wallet.isAvailable()).toBe(false);
    });
  });

  describe('connect', () => {
    /**
     * @target EckoWallet.connect should ask the wallet to connect on
     * mainnet
     * @dependencies
     * @scenario
     * - mock the wallet
     * - run test
     * @expected
     * - the wallet should get one connect request for mainnet01
     */
    it('should ask the wallet to connect on mainnet', async () => {
      const { requests } = mockProvider(() => undefined);
      const { wallet } = setup();

      await wallet.connect();

      expect(requests).toEqual([{ method: 'kda_connect', networkId: 'mainnet01' }]);
    });

    /**
     * @target EckoWallet.connect should throw when the wallet does not
     * connect
     * @dependencies
     * @scenario
     * - mock a wallet that refuses the connection
     * - run test
     * @expected
     * - it should throw ConnectionRejectedError
     */
    it('should throw when the wallet does not connect', async () => {
      const { provider } = mockProvider(() => undefined);
      provider.request.mockResolvedValue({ status: 'fail', message: 'Rejected by user' });
      const { wallet } = setup();

      await expect(wallet.connect()).rejects.toThrow(ConnectionRejectedError);
    });
  });

  describe('getAddress', () => {
    /**
     * @target EckoWallet.getAddress should return the account selected in
     * the wallet
     * @dependencies
     * @scenario
     * - mock the wallet
     * - run test
     * @expected
     * - it should return the account
     */
    it('should return the account selected in the wallet', async () => {
      mockProvider(() => undefined);
      const { wallet } = setup();

      expect(await wallet.getAddress()).toEqual(account);
    });

    /**
     * @target EckoWallet.getAddress should read the account from the
     * status answer when the wallet has no account request
     * @dependencies
     * @scenario
     * - mock a wallet that fails the account request and gives the account
     *   with its status, the key written with a `k:` prefix
     * - run test
     * @expected
     * - it should return the account
     */
    it('should read the account from the status answer when the wallet has no account request', async () => {
      const { provider } = mockProvider(() => undefined);
      provider.request.mockImplementation(async (request: Request) =>
        request.method === 'kda_checkStatus'
          ? { status: 'success', account: { account: account, publicKey: `k:${publicKey}` } }
          : { status: 'fail', message: 'unknown method' },
      );
      const { wallet } = setup();

      expect(await wallet.getAddress()).toEqual(account);
    });
  });

  describe('getBalance', () => {
    /**
     * @target EckoWallet.getBalance should read the balance from the
     * bridge chain through the network, not from the wallet
     * @dependencies
     * @scenario
     * - mock the wallet and a network that reports 1234.5 KDA
     * - run test
     * @expected
     * - the network should be asked for the account and the token
     * - the balance should be counted in the 9 decimals used inside the
     *   bridge
     */
    it('should read the balance from the bridge chain through the network', async () => {
      mockProvider(() => undefined);
      const { wallet, getBalance } = setup();

      const result = await wallet.getBalance(kda);

      expect(getBalance).toHaveBeenCalledWith(account, kda);
      expect(result).toEqual(1234500000000n);
    });
  });

  describe('transfer', () => {
    /**
     * @target EckoWallet.transfer should have the wallet sign the lock and
     * submit it
     * @dependencies
     * @scenario
     * - mock a wallet that signs what it is given, for each answer shape
     * - run test
     * @expected
     * - the wallet should be asked to sign one command with the key of the
     *   account, whose code is the single transfer of 2.5 KDA
     * - the submitted lock should be that command with a valid signature
     * - it should return the request key
     */
    it.each([['quickSignData'], ['results'], ['responses']])(
      'should have the wallet sign the lock and submit it (answer in %s)',
      async (key) => {
        const { requests } = mockProvider((cmd) => eckoAnswer(cmd, key));
        const { wallet, submitTransaction } = setup();

        const result = await wallet.transfer(transferParams);

        const signing = requests.filter((request) => request.method === 'kda_requestQuickSign');
        expect(signing).toHaveLength(1);
        const datas = signing[0].data?.commandSigDatas as Array<{
          cmd: string;
          sigs: Array<{ pubKey: string; sig: null }>;
        }>;
        expect(datas).toHaveLength(1);
        expect(datas[0].sigs).toEqual([{ pubKey: publicKey, sig: null }]);
        expect(JSON.parse(datas[0].cmd).payload.exec.code).toEqual(
          `(coin.transfer "${account}" "${lockAddress}" 2.5)`,
        );
        expect(signing[0].data?.networkId).toEqual('mainnet01');

        expect(submitTransaction).toHaveBeenCalledTimes(1);
        const signed = submitTransaction.mock.calls[0][0];
        expect(signed.cmd).toEqual(datas[0].cmd);
        expect(signed.sigs).toEqual([{ sig: signCommand(datas[0].cmd) }]);
        expect(result).toEqual(signed.hash);
      },
    );

    /**
     * @target EckoWallet.transfer should throw
     * UserDeniedTransactionSignatureError when the user rejects the request
     * @dependencies
     * @scenario
     * - mock a wallet that answers with a rejection
     * - run test
     * @expected
     * - it should throw UserDeniedTransactionSignatureError
     * - nothing should be submitted
     */
    it('should throw UserDeniedTransactionSignatureError when the user rejects', async () => {
      mockProvider(() => ({ status: 'fail', message: 'Rejected by user' }));
      const { wallet, submitTransaction } = setup();

      await expect(wallet.transfer(transferParams)).rejects.toThrow(
        UserDeniedTransactionSignatureError,
      );
      expect(submitTransaction).not.toHaveBeenCalled();
    });

    /**
     * @target EckoWallet.transfer should not submit when the wallet
     * returns a signature that is not valid for the lock
     * @dependencies
     * @scenario
     * - mock a wallet that signs another command, and one that returns
     *   another command
     * - run test for both
     * @expected
     * - both should throw SubmitTransactionError
     * - nothing should be submitted
     */
    it('should not submit when the wallet returns a signature that is not valid', async () => {
      const { wallet, submitTransaction } = setup();

      mockProvider((cmd) => ({
        status: 'success',
        quickSignData: [
          { commandSigData: { cmd: cmd, sigs: [{ pubKey: publicKey, sig: signCommand('x') }] } },
        ],
      }));
      await expect(wallet.transfer(transferParams)).rejects.toThrow(SubmitTransactionError);

      mockProvider((cmd) => eckoAnswer(cmd.replace('2.5', '9.5')));
      await expect(wallet.transfer(transferParams)).rejects.toThrow(SubmitTransactionError);

      expect(submitTransaction).not.toHaveBeenCalled();
    });

    /**
     * @target EckoWallet.transfer should not ask the wallet to sign a lock
     * that is not the transfer the user asked for
     * @dependencies
     * @scenario
     * - mock a network whose lock has another amount, another receiver or
     *   another target address
     * - run test for each
     * @expected
     * - each should throw SubmitTransactionError
     * - the wallet should not get a signing request
     * - nothing should be submitted
     */
    it.each([
      ['another amount', { amount: 9500000000n }],
      ['another receiver', { lockAddress: `k:${'cd'.repeat(32)}` }],
      [
        'another target address',
        { toAddress: '9hZxV3YNSfbCqS6GEses7DhAVSatvaoNtdsiNvkimPGG2c8fzkG' },
      ],
      ['another fee', { bridgeFee: 1n }],
    ])('should not ask the wallet to sign a lock with %s', async (_description, change) => {
      const { requests } = mockProvider((cmd) => eckoAnswer(cmd));
      const { wallet, submitTransaction } = setup((params) =>
        generateLockTx(getTokenMap)({ ...params, ...change }),
      );

      await expect(wallet.transfer(transferParams)).rejects.toThrow(SubmitTransactionError);

      expect(requests.some((request) => request.method === 'kda_requestQuickSign')).toBe(false);
      expect(submitTransaction).not.toHaveBeenCalled();
    });

    /**
     * @target EckoWallet.transfer should not ask the wallet to sign a lock
     * whose text was changed, even if every field JSON.parse reads from it
     * is the transfer the user asked for
     * @dependencies
     * @scenario
     * - mock a network whose lock has a field twice (an attacker's value
     *   first, which a node would run, and the real one last, which
     *   JSON.parse returns), another chain, more gas, a longer time to
     *   live, or a signer without limits
     * - run test for each
     * @expected
     * - each should throw SubmitTransactionError
     * - the wallet should not get a signing request
     * - nothing should be submitted
     */
    it.each([
      [
        'the code twice',
        (c: string) =>
          c.replace('"code":', '"code":"(coin.transfer \\"a\\" \\"attacker\\" 500.0)","code":'),
      ],
      [
        'the signers twice',
        (c: string) => c.replace('"signers":', `"signers":[{"pubKey":"${publicKey}"}],"signers":`),
      ],
      ['another chain', (c: string) => c.replace('"chainId":"2"', '"chainId":"1"')],
      ['more gas', (c: string) => c.replace('"gasLimit":2500', '"gasLimit":150000')],
      ['a longer time to live', (c: string) => c.replace('"ttl":900', '"ttl":172800')],
      ['a signer without limits', (c: string) => c.replace(/,"clist":\[.*?\]\}\]\}\]/, '}]')],
    ])('should not ask the wallet to sign a lock with %s', async (_description, change) => {
      const { requests } = mockProvider((cmd) => eckoAnswer(cmd));
      const { wallet, submitTransaction } = setup(async (params) => {
        const lockTx = await generateLockTx(getTokenMap)(params);
        const cmd = change(lockTx.cmd);
        expect(cmd).not.toEqual(lockTx.cmd);
        return { cmd: cmd, hash: hashCommand(cmd), publicKey: lockTx.publicKey };
      });

      await expect(wallet.transfer(transferParams)).rejects.toThrow(SubmitTransactionError);

      expect(requests.some((request) => request.method === 'kda_requestQuickSign')).toBe(false);
      expect(submitTransaction).not.toHaveBeenCalled();
    });
  });
});
