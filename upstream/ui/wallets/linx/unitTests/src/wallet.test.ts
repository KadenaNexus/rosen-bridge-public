import { ed25519 } from '@noble/curves/ed25519';
import { blake2b } from '@noble/hashes/blake2b';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type RosenChainToken, type RosenTokens, TokenMap } from '@rosen-bridge/tokens';
import { generateLockTx } from '@rosen-network/kadena';
import { KadenaNetwork } from '@rosen-network/kadena/dist/client';
import { isSameCommand, type SignedLockTx } from '@rosen-network/kadena/dist/command';
import type { WalletTransferParams } from '@rosen-ui/wallet-api';

import { LinxWallet } from '../../src';

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

// a key made for these tests only
const secretKey = new Uint8Array(32).fill(7);
const publicKey = toHex(ed25519.getPublicKey(secretKey));
const account = `k:${publicKey}`;
const lockAddress = 'k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf';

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
  toAddress: '9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd',
  bridgeFee: 3000000n,
  networkFee: 1000000n,
  lockAddress: lockAddress,
};

const LINX_BROWSER = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Linx/2.4';
const DESKTOP_BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0';

type Request = { method: string; data?: Record<string, unknown> };

/**
 * a stand-in for the wallet object inside the Linx browser: no account
 * request, the account comes with connect and status, and the command is
 * written again before it is signed
 */
const mockLinx = (userAgent: string) => {
  const signedCommands: string[] = [];
  const provider = {
    isKadena: true,
    request: vi.fn(async (request: Request): Promise<unknown> => {
      switch (request.method) {
        case 'kda_connect':
        case 'kda_checkStatus':
          return { status: 'success', account: { account: account, publicKey: publicKey } };
        case 'kda_requestQuickSign': {
          const datas = request.data?.commandSigDatas as Array<{ cmd: string }>;
          const parsed = JSON.parse(datas[0].cmd);
          const theirs = JSON.stringify({
            payload: parsed.payload,
            meta: parsed.meta,
            signers: parsed.signers,
            networkId: parsed.networkId,
            nonce: parsed.nonce,
          });
          signedCommands.push(theirs);
          return {
            status: 'success',
            results: [
              {
                commandSigData: {
                  cmd: theirs,
                  sigs: [{ pubKey: publicKey, sig: signCommand(theirs) }],
                },
                outcome: { result: 'success', hash: 'not-the-hash-of-the-command' },
              },
            ],
          };
        }
        default:
          return { status: 'fail', message: 'unknown method' };
      }
    }),
  };
  vi.stubGlobal('window', { kadena: provider, navigator: { userAgent: userAgent } });
  return { provider, signedCommands };
};

const setup = () => {
  const submitTransaction = vi.fn(async (signed: SignedLockTx) => signed.hash);
  const network = new KadenaNetwork({
    lockAddress: lockAddress,
    nextHeightInterval: 20,
    calculateFee: vi.fn(),
    getMinTransfer: vi.fn(),
    validateAddress: vi.fn(),
    generateLockTx: generateLockTx(getTokenMap),
    getBalance: vi.fn(async () => 0n),
    submitTransaction: submitTransaction,
  });
  return { wallet: new LinxWallet({ networks: [network], getTokenMap }), submitTransaction };
};

beforeEach(() => {
  vi.stubEnv('KADENA_CHAINWEB_API', 'https://node.example/chainweb/0.0/mainnet01');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('LinxWallet', () => {
  describe('isAvailable', () => {
    /**
     * @target LinxWallet.isAvailable should be true only inside the
     * browser of the Linx app
     * @dependencies
     * @scenario
     * - mock the wallet object in a desktop browser and in the Linx browser
     * - run test for both, and for the Linx browser without the object
     * @expected
     * - only the Linx browser with the object should be available
     */
    it('should be true only inside the browser of the Linx app', () => {
      const { wallet } = setup();

      mockLinx(DESKTOP_BROWSER);
      expect(wallet.isAvailable()).toBe(false);

      mockLinx(LINX_BROWSER);
      expect(wallet.isAvailable()).toBe(true);

      vi.stubGlobal('window', { navigator: { userAgent: LINX_BROWSER } });
      expect(wallet.isAvailable()).toBe(false);
    });
  });

  describe('getAddress', () => {
    /**
     * @target LinxWallet.getAddress should return the account that comes
     * with the status of the wallet
     * @dependencies
     * @scenario
     * - mock the wallet object of Linx
     * - run test
     * @expected
     * - it should return the account
     */
    it('should return the account that comes with the status of the wallet', async () => {
      mockLinx(LINX_BROWSER);
      const { wallet } = setup();

      expect(await wallet.getAddress()).toEqual(account);
    });
  });

  describe('transfer', () => {
    /**
     * @target LinxWallet.transfer should submit the command as the wallet
     * wrote and signed it
     * @dependencies
     * @scenario
     * - mock the wallet object of Linx, which writes the command again,
     *   signs that text and returns a hash that is not its hash
     * - run test
     * @expected
     * - the submitted command should be the text the wallet signed
     * - every field of it should equal a lock of 2.5 KDA to the bridge
     * - its hash should be its own and its signature valid
     * - it should return that hash
     */
    it('should submit the command as the wallet wrote and signed it', async () => {
      const { signedCommands } = mockLinx(LINX_BROWSER);
      const { wallet, submitTransaction } = setup();

      const result = await wallet.transfer(transferParams);

      expect(submitTransaction).toHaveBeenCalledTimes(1);
      const signed = submitTransaction.mock.calls[0][0];
      expect(signed.cmd).toEqual(signedCommands[0]);
      expect(JSON.parse(signed.cmd).payload.exec.code).toEqual(
        `(coin.transfer "${account}" "${lockAddress}" 2.5)`,
      );
      expect(signed.sigs).toEqual([{ sig: signCommand(signed.cmd) }]);
      expect(signed.hash).not.toEqual('not-the-hash-of-the-command');
      expect(isSameCommand(signed.cmd, signedCommands[0])).toBe(true);
      expect(result).toEqual(signed.hash);
    });
  });
});
