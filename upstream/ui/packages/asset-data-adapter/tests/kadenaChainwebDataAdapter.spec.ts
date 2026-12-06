import { blake2b } from '@noble/hashes/blake2b';

import { TokenMap } from '@rosen-bridge/tokens';

import { KadenaChainwebDataAdapter } from '../lib';
import {
  kadenaBridgeAddress,
  kadenaTokenMapConfig,
  localFailureResponse,
  localResponse,
} from './mocked/kadenaChainwebDataAdapter.mock';

interface TestContext {
  adapter: KadenaChainwebDataAdapter;
  mockTokenMap: TokenMap;
}

const mockClient = {
  post: vi.fn(),
};

const sentCommand = (call = 0): { url: string; body: { cmd: string; hash: string; sigs: [] } } => {
  const [url, body] = mockClient.post.mock.calls[call];
  return { url, body };
};

describe('KadenaChainwebDataAdapter', () => {
  beforeEach<TestContext>(async (ctx) => {
    vi.mock('@rosen-clients/rate-limited-axios', () => ({
      Axios: vi.fn(() => mockClient),
    }));
    mockClient.post.mockReset();

    ctx.mockTokenMap = new TokenMap();
    await ctx.mockTokenMap.updateConfigByJson(kadenaTokenMapConfig);
    ctx.adapter = new KadenaChainwebDataAdapter([kadenaBridgeAddress], ctx.mockTokenMap, {
      url: 'https://node.example/chainweb/0.0/mainnet01/',
    });
  });

  describe('getAddressAssets', () => {
    /**
     * @target should fetch the balances of all supported tokens in one read
     * @scenario
     * - the node answers the read with the balance of KDA and of the token
     *   as text
     * @expected
     * - one read is made, on the local endpoint, which does not send a
     *   transaction
     * - the code asks for the balance of the address in `coin` and in the
     *   module of the token
     * - the command is unsigned and its hash is the hash of its text
     * - the result holds both balances in the smallest unit, with every
     *   digit kept
     */
    it<TestContext>('should fetch the balances of all supported tokens in one read', async ({
      adapter,
    }) => {
      mockClient.post.mockResolvedValue(localResponse(['1234567.123456789012', '999984.5']));

      const result = await adapter.getAddressAssets(kadenaBridgeAddress);

      expect(mockClient.post).toHaveBeenCalledTimes(1);
      const { url, body } = sentCommand();
      expect(url).toEqual('/local?preflight=false&signatureVerification=false');
      const command = JSON.parse(body.cmd);
      expect(command.payload.exec.code).toEqual(
        `[(format "{}" [(try -1.0 (coin.get-balance "${kadenaBridgeAddress}"))]) ` +
          `(format "{}" [(try -1.0 (free.rosen-test-token.get-balance "${kadenaBridgeAddress}"))])]`,
      );
      expect(command.networkId).toEqual('mainnet01');
      expect(command.meta.chainId).toEqual('2');
      expect(command.signers).toEqual([]);
      expect(body.sigs).toEqual([]);
      expect(body.hash).toEqual(
        Buffer.from(blake2b(new TextEncoder().encode(body.cmd), { dkLen: 32 })).toString(
          'base64url',
        ),
      );
      expect(result).toEqual([
        { assetId: 'kda', balance: 1234567123456789012n },
        { assetId: 'free.rosen-test-token', balance: 99998450n },
      ]);
    });

    /**
     * @target should return a zero balance for a token in which the
     * address has no account
     * @scenario
     * - the node answers with a balance for KDA and the fallback value of
     *   the read for the token
     * @expected
     * - the token has a balance of zero
     */
    it<TestContext>('should return a zero balance for a token in which the address has no account', async ({
      adapter,
    }) => {
      mockClient.post.mockResolvedValue(localResponse(['0.15', '-1.0']));

      const result = await adapter.getAddressAssets(kadenaBridgeAddress);

      expect(result).toEqual([
        { assetId: 'kda', balance: 150000000000n },
        { assetId: 'free.rosen-test-token', balance: 0n },
      ]);
    });

    /**
     * @target should throw when the node fails the read
     * @scenario
     * - the node answers that it cannot resolve a module
     * @expected
     * - the error names the reason of the node
     */
    it<TestContext>('should throw when the node fails the read', async ({ adapter }) => {
      mockClient.post.mockResolvedValue(
        localFailureResponse('Cannot resolve free.rosen-test-token'),
      );

      await expect(adapter.getAddressAssets(kadenaBridgeAddress)).rejects.toThrow(
        'Cannot resolve free.rosen-test-token',
      );
    });

    /**
     * @target should throw when the answer does not hold one amount per
     * token
     * @scenario
     * - run test with one amount for two tokens, with an amount that is a
     *   JSON number, and with an amount with too many decimal places
     * @expected
     * - each throws, so a wrong balance is never reported
     */
    it<TestContext>('should throw when the answer does not hold one amount per token', async ({
      adapter,
    }) => {
      mockClient.post.mockResolvedValue(localResponse(['1.0']));
      await expect(adapter.getAddressAssets(kadenaBridgeAddress)).rejects.toThrow();

      mockClient.post.mockResolvedValue(localResponse([1.5, '1.0']));
      await expect(adapter.getAddressAssets(kadenaBridgeAddress)).rejects.toThrow();

      mockClient.post.mockResolvedValue(localResponse(['1.0', '1.005']));
      await expect(adapter.getAddressAssets(kadenaBridgeAddress)).rejects.toThrow();
    });

    /**
     * @target should use the configured network and chain
     * @scenario
     * - create an adapter for another network and chain
     * - run test
     * @expected
     * - the command is for that network and chain
     */
    it<TestContext>('should use the configured network and chain', async ({ mockTokenMap }) => {
      mockClient.post.mockResolvedValue(localResponse(['0.0', '0.0']));
      const adapter = new KadenaChainwebDataAdapter([kadenaBridgeAddress], mockTokenMap, {
        url: 'http://localhost:8080/chainweb/0.0/development',
        networkId: 'development',
        chainId: '0',
      });

      await adapter.getAddressAssets(kadenaBridgeAddress);

      const command = JSON.parse(sentCommand().body.cmd);
      expect(command.networkId).toEqual('development');
      expect(command.meta.chainId).toEqual('0');
    });
  });

  describe('fetch', () => {
    /**
     * @target should report the balances of tracked addresses in the
     * amounts used inside the bridge
     * @scenario
     * - the node answers with 0.15 KDA and no token account
     * @expected
     * - KDA is reported with 9 decimals for the address
     * - the token has an empty list
     */
    it<TestContext>('should report the balances of tracked addresses in the amounts used inside the bridge', async ({
      adapter,
    }) => {
      mockClient.post.mockResolvedValue(localResponse(['0.15', '-1.0']));

      const result = await adapter.fetch();

      expect(result).toEqual({
        'kda': [{ address: kadenaBridgeAddress, balance: 150000000n }],
        'free.rosen-test-token': [],
      });
    });
  });

  describe('getRawTotalSupply', () => {
    /**
     * @target should read the total supply from the contract of the
     * wrapped token
     * @scenario
     * - the node answers the read with the supply as text
     * @expected
     * - the code calls `total-supply` of the module of the token
     * - the supply is in the smallest unit of the token
     */
    it<TestContext>('should read the total supply from the contract of the wrapped token', async ({
      adapter,
      mockTokenMap,
    }) => {
      mockClient.post.mockResolvedValue(localResponse('1000000.0'));
      const token = mockTokenMap.getTokens('kadena', 'kadena')[1];

      const result = await adapter.getRawTotalSupply(token);

      expect(JSON.parse(sentCommand().body.cmd).payload.exec.code).toEqual(
        '(format "{}" [(free.rosen-test-token.total-supply)])',
      );
      expect(result).toEqual(100000000n);
    });

    /**
     * @target should throw when the contract has no total supply
     * @scenario
     * - the node fails the read
     * @expected
     * - the error says the total supply is not calculable
     */
    it<TestContext>('should throw when the contract has no total supply', async ({
      adapter,
      mockTokenMap,
    }) => {
      mockClient.post.mockResolvedValue(localFailureResponse('Cannot resolve total-supply'));
      const token = mockTokenMap.getTokens('kadena', 'kadena')[1];

      await expect(adapter.getRawTotalSupply(token)).rejects.toThrow(
        'Total supply of token [free.rosen-test-token] is not calculable',
      );
    });

    /**
     * @target should refuse a token id that is not a module name
     * @scenario
     * - run test with a token id that holds Pact code
     * @expected
     * - it throws and the node is not contacted
     */
    it<TestContext>('should refuse a token id that is not a module name', async ({
      adapter,
      mockTokenMap,
    }) => {
      const token = {
        ...mockTokenMap.getTokens('kadena', 'kadena')[1],
        tokenId: 'coin.get-balance "x") (free.x',
      };

      await expect(adapter.getRawTotalSupply(token)).rejects.toThrow('is not a Pact module name');
      expect(mockClient.post).not.toHaveBeenCalled();
    });
  });

  describe('getAllTokensTotalSupply', () => {
    /**
     * @target should report the supply of wrapped tokens only
     * @scenario
     * - the node answers the read with the supply of the token
     * @expected
     * - only the wrapped token is listed, not KDA
     */
    it<TestContext>('should report the supply of wrapped tokens only', async ({ adapter }) => {
      mockClient.post.mockResolvedValue(localResponse('1000000.0'));

      const result = await adapter.getAllTokensTotalSupply();

      expect(mockClient.post).toHaveBeenCalledTimes(1);
      expect(result).toEqual([{ assetId: 'free.rosen-test-token', totalSupply: 100000000n }]);
    });
  });
});
