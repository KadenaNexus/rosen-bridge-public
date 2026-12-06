import { blake2b } from '@noble/hashes/blake2b';
import { describe, expect, it, vi } from 'vitest';

import { KADENA_NATIVE_ASSET } from '../../lib/constants';
import * as testData from './testData';
import { TestKadenaChainwebAssetHealthCheck } from './testKadena';

const mockClient = {
  post: vi.fn(),
};

/**
 * Mock the module BEFORE the class under test is instantiated.
 * This prevents RateLimitedAxios internals from loading.
 */
vi.mock('@rosen-clients/rate-limited-axios', () => ({
  default: {
    create: () => mockClient,
  },
}));

const address =
  'k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725';
const kbUsdc = 'n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC';

const generateParam = (assetId = KADENA_NATIVE_ASSET, target = address) =>
  new TestKadenaChainwebAssetHealthCheck(
    assetId,
    assetId === KADENA_NATIVE_ASSET ? 'kda' : 'kb-USDC',
    target,
    100n,
    10n,
    'https://node.example.com/chainweb/0.0/mainnet01',
    'mainnet01',
    '2',
    assetId === KADENA_NATIVE_ASSET ? 12 : 6,
  );

describe('KadenaChainwebAssetHealthCheckParam', () => {
  beforeEach(() => {
    mockClient.post.mockReset();
  });

  describe('update', () => {
    /**
     * @target KadenaChainwebAssetHealthCheckParam.update Should update KDA
     * amount exactly using Chainweb api
     * @dependencies
     * - axios
     * @scenario
     * - mock return value of local api with balance 69035.583992430000
     * - create new instance of KadenaChainwebAssetHealthCheckParam
     * - update the parameter
     * @expected
     * - The KDA amount should be 69035583992430000
     * - a read-only command for balance and precision of `coin` should be
     *   sent with a valid hash and no signature
     */
    it('Should update KDA amount exactly using Chainweb api', async () => {
      const assetHealthCheckParam = generateParam();
      mockClient.post.mockResolvedValueOnce({
        data: testData.kdaBalanceResponse,
      });

      await assetHealthCheckParam.update();

      expect(assetHealthCheckParam.getTokenAmount()).toBe(69035583992430000n);
      const [url, body, config] = mockClient.post.mock.calls[0];
      expect(url).toEqual('/chain/2/pact/api/v1/local');
      expect(config.params).toEqual({
        preflight: false,
        signatureVerification: false,
      });
      const command = JSON.parse(body.cmd);
      expect(command.payload.exec.code).toEqual(
        `{"balance": (coin.get-balance "${address}"), "precision": (coin.precision)}`,
      );
      expect(command.networkId).toEqual('mainnet01');
      expect(command.meta.chainId).toEqual('2');
      expect(command.signers).toEqual([]);
      expect(body.sigs).toEqual([]);
      expect(body.hash).toEqual(
        Buffer.from(
          blake2b(Buffer.from(body.cmd, 'utf-8'), { dkLen: 32 }),
        ).toString('base64url'),
      );
    });

    /**
     * @target KadenaChainwebAssetHealthCheckParam.update Should update
     * token amount using Chainweb api
     * @dependencies
     * - axios
     * @scenario
     * - mock return value of local api with balance 265.581961 and
     *   precision 6
     * - create new instance of KadenaChainwebAssetHealthCheckParam for
     *   a token
     * - update the parameter
     * @expected
     * - The token amount should be 265581961
     * - the command should read balance and precision of the token module
     */
    it('Should update token amount using Chainweb api', async () => {
      const assetHealthCheckParam = generateParam(kbUsdc);
      mockClient.post.mockResolvedValueOnce({
        data: testData.tokenBalanceResponse,
      });

      await assetHealthCheckParam.update();

      expect(assetHealthCheckParam.getTokenAmount()).toBe(265581961n);
      expect(
        JSON.parse(mockClient.post.mock.calls[0][1].cmd).payload.exec.code,
      ).toEqual(
        `{"balance": (${kbUsdc}.get-balance "${address}"), "precision": (${kbUsdc}.precision)}`,
      );
    });

    /**
     * @target KadenaChainwebAssetHealthCheckParam.update Should set amount
     * to zero when the account does not exist
     * @dependencies
     * - axios
     * @scenario
     * - mock return value of local api for a missing account
     * - update the parameter
     * @expected
     * - The amount should be 0
     */
    it('Should set amount to zero when the account does not exist', async () => {
      const assetHealthCheckParam = generateParam(
        KADENA_NATIVE_ASSET,
        `k:${'ab'.repeat(32)}`,
      );
      mockClient.post.mockResolvedValueOnce({
        data: testData.kdaMissingAccountResponse,
      });

      await assetHealthCheckParam.update();

      expect(assetHealthCheckParam.getTokenAmount()).toBe(0n);
    });

    /**
     * @target KadenaChainwebAssetHealthCheckParam.update Should keep the
     * previous amount when the node reports another failure
     * @dependencies
     * - axios
     * @scenario
     * - mock return value of local api with a balance, then with the
     *   failure of an unknown module
     * - update the parameter twice
     * @expected
     * - The amount should stay the first balance
     */
    it('Should keep the previous amount when the node reports another failure', async () => {
      const assetHealthCheckParam = generateParam();
      mockClient.post.mockResolvedValueOnce({
        data: testData.kdaBalanceResponse,
      });
      mockClient.post.mockResolvedValueOnce({
        data: testData.unknownModuleResponse,
      });

      await assetHealthCheckParam.update();
      await assetHealthCheckParam.update();

      expect(assetHealthCheckParam.getTokenAmount()).toBe(69035583992430000n);
    });
  });

  describe('constructor', () => {
    /**
     * @target KadenaChainwebAssetHealthCheckParam.constructor Should throw
     * error when address or module is not well-formed
     * @dependencies
     * @scenario
     * - create new instances with an address and a module name which
     *   contain code, and expect exception thrown
     * @expected
     * - it should throw Error
     */
    it('Should throw error when address or module is not well-formed', () => {
      expect(() =>
        generateParam(KADENA_NATIVE_ASSET, 'x") (coin.transfer "a" "b" 1.0'),
      ).toThrow(Error);
      expect(() => generateParam('coin.get-balance "a") (coin')).toThrow(Error);
    });
  });
});
