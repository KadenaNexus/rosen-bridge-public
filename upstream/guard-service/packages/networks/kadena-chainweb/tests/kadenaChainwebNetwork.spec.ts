import {
  FailedError,
  NetworkError,
  NotFoundError,
  UnexpectedApiError,
} from '@rosen-chains/abstract-chain';
import { KadenaTxStatus, KadenaUtils } from '@rosen-chains/kadena';

import { KadenaChainwebNetwork } from '../lib';
import {
  axiosInstance,
  mockAxiosGet,
  mockAxiosGetToThrow,
  mockAxiosPost,
  mockAxiosPostToThrow,
  resetAxiosMock,
} from './mocked/rateLimitedAxios.mock';
import * as testData from './testData';

/**
 * mocks the requests of reading a canonical block header:
 * the header, the cut and the branch
 */
const mockCanonicalBlock = () => {
  mockAxiosGet(testData.blockHeaderResponse);
  mockAxiosGet(testData.cutResponse);
  mockAxiosPost(testData.branchResponse);
};

describe('KadenaChainwebNetwork', () => {
  let network: KadenaChainwebNetwork;

  beforeEach(() => {
    resetAxiosMock();
    network = new KadenaChainwebNetwork(
      'https://node.example.com/chainweb/0.0/mainnet01',
      testData.networkId,
      testData.chainId,
    );
  });

  describe('getHeight', () => {
    /**
     * @target `KadenaChainwebNetwork.getHeight` should return the height of
     * the chain in the current cut
     * @dependencies
     * @scenario
     * - mock axios to return cut
     * - run test
     * - check returned value
     * - check if function got called
     * @expected
     * - it should be the height of chain 2
     * - axios.get should got called once to get the cut
     */
    it('should return the height of the chain in the current cut', async () => {
      mockAxiosGet(testData.cutResponse);

      const result = await network.getHeight();

      expect(result).toEqual(testData.tipHeight);
      expect(axiosInstance.get).toHaveBeenCalledTimes(1);
      expect(axiosInstance.get).toHaveBeenCalledWith('/cut');
    });

    /**
     * @target `KadenaChainwebNetwork.getHeight` should throw error when the
     * chain is not in the cut
     * @dependencies
     * @scenario
     * - mock axios to return a cut without the chain
     * - run test and expect exception thrown
     * @expected
     * - it should throw UnexpectedApiError
     */
    it('should throw error when the chain is not in the cut', async () => {
      mockAxiosGet({ hashes: {} });

      await expect(async () => {
        await network.getHeight();
      }).rejects.toThrow(UnexpectedApiError);
    });

    /**
     * @target `KadenaChainwebNetwork.getHeight` should throw NetworkError
     * when the node does not respond
     * @dependencies
     * @scenario
     * - mock axios to throw an error without response
     * - run test and expect exception thrown
     * @expected
     * - it should throw NetworkError
     */
    it('should throw NetworkError when the node does not respond', async () => {
      mockAxiosGetToThrow({ request: {}, message: 'timeout' });

      await expect(async () => {
        await network.getHeight();
      }).rejects.toThrow(NetworkError);
    });
  });

  describe('getChainTime', () => {
    /**
     * @target `KadenaChainwebNetwork.getChainTime` should return the time
     * of the latest block in seconds
     * @dependencies
     * @scenario
     * - mock axios to return cut
     * - mock axios to return header of the latest block
     * - run test
     * - check returned value
     * - check if function got called
     * @expected
     * - it should be the creation time of the block in seconds
     * - axios.get should got called to get the header of the cut hash
     */
    it('should return the time of the latest block in seconds', async () => {
      mockAxiosGet(testData.cutResponse);
      mockAxiosGet(testData.tipHeaderResponse);

      const result = await network.getChainTime();

      expect(result).toEqual(testData.tipTime);
      expect(axiosInstance.get).toHaveBeenCalledWith(
        `/chain/2/header/${testData.tipHash}`,
      );
    });
  });

  describe('getTxConfirmation', () => {
    /**
     * @target `KadenaChainwebNetwork.getTxConfirmation` should return
     * confirmation of a mined transaction
     * @dependencies
     * @scenario
     * - mock axios to return poll result of a mined transaction
     * - mock axios to return the header of its block, cut and the block of
     *   the same height on the canonical branch
     * - mock axios to return cut
     * - run test
     * - check returned value
     * - check if function got called
     * @expected
     * - it should be the height difference plus one
     * - axios.post should got called to poll the transaction
     * - axios.post should got called to check that the block of the
     *   transaction is on the branch which ends at the cut hash
     */
    it('should return confirmation of a mined transaction', async () => {
      mockAxiosPost(testData.pollSuccessResponse);
      mockCanonicalBlock();
      mockAxiosGet(testData.cutResponse);

      const result = await network.getTxConfirmation(testData.txId);

      expect(result).toEqual(testData.tipHeight - testData.blockHeight + 1);
      expect(axiosInstance.post).toHaveBeenCalledWith(
        '/chain/2/pact/api/v1/poll',
        { requestKeys: [testData.txId] },
        { transformResponse: expect.any(Function) },
      );
      expect(axiosInstance.get).toHaveBeenCalledWith(
        `/chain/2/header/${testData.blockHash}`,
      );
      expect(axiosInstance.post).toHaveBeenCalledWith(
        '/chain/2/header/branch',
        { lower: [], upper: [testData.tipHash] },
        {
          params: {
            minheight: testData.blockHeight,
            maxheight: testData.blockHeight,
          },
        },
      );
    });

    /**
     * @target `KadenaChainwebNetwork.getTxConfirmation` should return -1
     * when the block of the transaction is not on the canonical chain
     * @dependencies
     * @scenario
     * - mock axios to return a poll result which names an orphaned block
     * - mock axios to return the header of that block, cut and the
     *   canonical block of the same height
     * - run test
     * - check returned value
     * @expected
     * - it should be -1
     */
    it('should return -1 when the block of the transaction is not on the canonical chain', async () => {
      mockAxiosPost(testData.pollOrphanedResponse);
      mockAxiosGet(testData.orphanHeaderResponse);
      mockAxiosGet(testData.cutResponse);
      mockAxiosPost(testData.orphanBranchResponse);

      const result = await network.getTxConfirmation(testData.txId);

      expect(result).toEqual(-1);
    });

    /**
     * @target `KadenaChainwebNetwork.getTxConfirmation` should throw
     * UnexpectedApiError when the poll result gives another height than
     * the height of its block
     * @dependencies
     * @scenario
     * - mock axios to return a poll result with a changed block height
     * - mock axios to return the header of its block, cut and branch
     * - run test and expect exception thrown
     * @expected
     * - it should throw UnexpectedApiError
     */
    it('should throw UnexpectedApiError when the poll result gives another height than its block', async () => {
      mockAxiosPost(testData.pollWrongHeightResponse);
      mockCanonicalBlock();

      await expect(async () => {
        await network.getTxConfirmation(testData.txId);
      }).rejects.toThrow(UnexpectedApiError);
    });

    /**
     * @target `KadenaChainwebNetwork.getTxConfirmation` should return -1
     * when transaction is not found
     * @dependencies
     * @scenario
     * - mock axios to return an empty poll result
     * - run test
     * - check returned value
     * @expected
     * - it should be -1
     */
    it('should return -1 when transaction is not found', async () => {
      mockAxiosPost(testData.pollUnknownResponse);

      const result = await network.getTxConfirmation('unknown');

      expect(result).toEqual(-1);
    });
  });

  describe('getTransactionStatus', () => {
    /**
     * @target `KadenaChainwebNetwork.getTransactionStatus` should return
     * the status of a transaction
     * @dependencies
     * @scenario
     * - mock axios to return poll results of a successful, a failed and
     *   an unknown transaction, and for the first two the header of the
     *   block, cut and the canonical block of the same height
     * - run test for each
     * - check returned value
     * @expected
     * - it should be succeed, failed and not-found
     */
    it('should return the status of a transaction', async () => {
      mockAxiosPost(testData.pollSuccessResponse);
      mockCanonicalBlock();
      const succeed = await network.getTransactionStatus(testData.txId);

      mockAxiosPost(testData.pollFailedResponse);
      mockAxiosGet(testData.failedBlockHeaderResponse);
      mockAxiosGet(testData.cutResponse);
      mockAxiosPost(testData.failedBranchResponse);
      const failed = await network.getTransactionStatus(testData.failedTxId);

      mockAxiosPost(testData.pollUnknownResponse);
      const notFound = await network.getTransactionStatus('unknown');

      expect(succeed).toEqual(KadenaTxStatus.succeed);
      expect(failed).toEqual(KadenaTxStatus.failed);
      expect(notFound).toEqual(KadenaTxStatus.notFound);
    });

    /**
     * @target `KadenaChainwebNetwork.getTransactionStatus` should return
     * not-found when the block of the transaction is not on the canonical
     * chain
     * @dependencies
     * @scenario
     * - mock axios to return a poll result which names an orphaned block
     * - mock axios to return the header of that block, cut and the
     *   canonical block of the same height
     * - run test
     * - check returned value
     * @expected
     * - it should be not-found
     */
    it('should return not-found when the block of the transaction is not on the canonical chain', async () => {
      mockAxiosPost(testData.pollOrphanedResponse);
      mockAxiosGet(testData.orphanHeaderResponse);
      mockAxiosGet(testData.cutResponse);
      mockAxiosPost(testData.orphanBranchResponse);

      const result = await network.getTransactionStatus(testData.txId);

      expect(result).toEqual(KadenaTxStatus.notFound);
    });

    /**
     * @target `KadenaChainwebNetwork.getTransactionStatus` should not
     * return the result of another transaction
     * @dependencies
     * @scenario
     * - mock axios to return poll result of another transaction
     * - run test
     * - check returned value
     * @expected
     * - it should be not-found
     */
    it('should not return the result of another transaction', async () => {
      mockAxiosPost(testData.pollSuccessResponse);

      const result = await network.getTransactionStatus(testData.failedTxId);

      expect(result).toEqual(KadenaTxStatus.notFound);
    });
  });

  describe('getAddressBalanceForNativeToken', () => {
    /**
     * @target `KadenaChainwebNetwork.getAddressBalanceForNativeToken`
     * should return the exact balance in the smallest unit
     * @dependencies
     * @scenario
     * - mock axios to return local result with balance 69035.583992430000
     * - run test
     * - check returned value
     * - check if function got called
     * @expected
     * - it should be 69035583992430000
     * - axios.post should got called with a read-only command which reads
     *   balance and precision of `coin`, with a valid hash
     */
    it('should return the exact balance in the smallest unit', async () => {
      mockAxiosPost(testData.localKdaBalanceResponse);

      const result = await network.getAddressBalanceForNativeToken(
        testData.address,
      );

      expect(result).toEqual(69035583992430000n);
      const [url, body, config] = axiosInstance.post.mock.calls[0];
      expect(url).toEqual('/chain/2/pact/api/v1/local');
      expect(config.params).toEqual({
        preflight: false,
        signatureVerification: false,
      });
      const command = JSON.parse(body.cmd);
      expect(command.payload.exec.code).toEqual(
        `{"balance": (coin.get-balance "${testData.address}"), "precision": (coin.precision)}`,
      );
      expect(command.networkId).toEqual(testData.networkId);
      expect(command.meta.chainId).toEqual(testData.chainId);
      expect(command.signers).toEqual([]);
      expect(body.sigs).toEqual([]);
      expect(body.hash).toEqual(KadenaUtils.hashCommand(body.cmd));
    });

    /**
     * @target `KadenaChainwebNetwork.getAddressBalanceForNativeToken`
     * should return 0 when the account does not exist
     * @dependencies
     * @scenario
     * - mock axios to return local result of a missing account
     * - run test
     * - check returned value
     * @expected
     * - it should be 0
     */
    it('should return 0 when the account does not exist', async () => {
      mockAxiosPost(testData.localKdaMissingAccountResponse);

      const result = await network.getAddressBalanceForNativeToken(
        `k:${'ab'.repeat(32)}`,
      );

      expect(result).toEqual(0n);
    });

    /**
     * @target `KadenaChainwebNetwork.getAddressBalanceForNativeToken`
     * should throw error when address is not a single-key account
     * @dependencies
     * @scenario
     * - run test with an address which contains code and expect exception
     *   thrown
     * - check if function got called
     * @expected
     * - it should throw UnexpectedApiError
     * - axios.post should not got called
     */
    it('should throw error when address is not a single-key account', async () => {
      await expect(async () => {
        await network.getAddressBalanceForNativeToken(
          'x") (coin.transfer "a" "b" 1.0',
        );
      }).rejects.toThrow(UnexpectedApiError);
      expect(axiosInstance.post).not.toHaveBeenCalled();
    });
  });

  describe('getAddressBalanceForToken', () => {
    /**
     * @target `KadenaChainwebNetwork.getAddressBalanceForToken` should
     * return the exact balance in the smallest unit of the token
     * @dependencies
     * @scenario
     * - mock axios to return local result with balance 265.581961 and
     *   precision 6
     * - run test
     * - check returned value
     * @expected
     * - it should be 265581961
     */
    it('should return the exact balance in the smallest unit of the token', async () => {
      mockAxiosPost(testData.localTokenBalanceResponse);

      const result = await network.getAddressBalanceForToken(
        testData.address,
        testData.kbUsdc,
      );

      expect(result).toEqual(265581961n);
    });

    /**
     * @target `KadenaChainwebNetwork.getAddressBalanceForToken` should
     * return 0 when the account does not exist
     * @dependencies
     * @scenario
     * - mock axios to return local result of a missing account
     * - run test
     * - check returned value
     * @expected
     * - it should be 0
     */
    it('should return 0 when the account does not exist', async () => {
      mockAxiosPost(testData.localTokenMissingAccountResponse);

      const result = await network.getAddressBalanceForToken(
        `k:${'ab'.repeat(32)}`,
        testData.kbUsdc,
      );

      expect(result).toEqual(0n);
    });

    /**
     * @target `KadenaChainwebNetwork.getAddressBalanceForToken` should
     * throw error when the module does not exist
     * @dependencies
     * @scenario
     * - mock axios to return local result of an unknown module
     * - run test and expect exception thrown
     * @expected
     * - it should throw FailedError
     */
    it('should throw error when the module does not exist', async () => {
      mockAxiosPost(testData.localUnknownModuleResponse);

      await expect(async () => {
        await network.getAddressBalanceForToken(testData.address, 'free.nope');
      }).rejects.toThrow(FailedError);
    });

    /**
     * @target `KadenaChainwebNetwork.getAddressBalanceForToken` should
     * throw error when module name is not well-formed
     * @dependencies
     * @scenario
     * - run test with a module name which contains code and expect
     *   exception thrown
     * - check if function got called
     * @expected
     * - it should throw UnexpectedApiError
     * - axios.post should not got called
     */
    it('should throw error when module name is not well-formed', async () => {
      await expect(async () => {
        await network.getAddressBalanceForToken(
          testData.address,
          'coin.get-balance "a") (coin',
        );
      }).rejects.toThrow(UnexpectedApiError);
      expect(axiosInstance.post).not.toHaveBeenCalled();
    });
  });

  describe('getAddressAssets', () => {
    /**
     * @target `KadenaChainwebNetwork.getAddressAssets` should return the
     * KDA balance of the address
     * @dependencies
     * @scenario
     * - mock axios to return local result of KDA balance
     * - run test
     * - check returned value
     * @expected
     * - native token should be the balance and tokens should be empty
     */
    it('should return the KDA balance of the address', async () => {
      mockAxiosPost(testData.localKdaBalanceResponse);

      const result = await network.getAddressAssets(testData.address);

      expect(result).toEqual({ nativeToken: 69035583992430000n, tokens: [] });
    });
  });

  describe('getBlockInfo', () => {
    /**
     * @target `KadenaChainwebNetwork.getBlockInfo` should return block info
     * of a canonical block
     * @dependencies
     * @scenario
     * - mock axios to return block header, cut and branch
     * - run test
     * - check returned value
     * - check if function got called
     * @expected
     * - it should be expected block info
     * - axios.post should got called to get the block of the same height
     *   on the branch which ends at the cut hash
     */
    it('should return block info of a canonical block', async () => {
      mockCanonicalBlock();

      const result = await network.getBlockInfo(testData.blockHash);

      expect(result).toEqual(testData.blockInfo);
      expect(axiosInstance.get).toHaveBeenCalledWith(
        `/chain/2/header/${testData.blockHash}`,
      );
      expect(axiosInstance.post).toHaveBeenCalledWith(
        '/chain/2/header/branch',
        { lower: [], upper: [testData.tipHash] },
        {
          params: {
            minheight: testData.blockHeight,
            maxheight: testData.blockHeight,
          },
        },
      );
    });

    /**
     * @target `KadenaChainwebNetwork.getBlockInfo` should throw
     * NotFoundError when the block is orphaned
     * @dependencies
     * @scenario
     * - mock axios to return header of an orphaned mainnet block, cut and
     *   the canonical block of the same height
     * - run test and expect exception thrown
     * @expected
     * - it should throw NotFoundError
     */
    it('should throw NotFoundError when the block is orphaned', async () => {
      mockAxiosGet(testData.orphanHeaderResponse);
      mockAxiosGet(testData.cutResponse);
      mockAxiosPost(testData.orphanBranchResponse);

      await expect(async () => {
        await network.getBlockInfo(testData.orphanBlockHash);
      }).rejects.toThrow(NotFoundError);
    });

    /**
     * @target `KadenaChainwebNetwork.getBlockInfo` should throw
     * NotFoundError when the node does not have the block
     * @dependencies
     * @scenario
     * - mock axios to throw an error with status 404
     * - run test and expect exception thrown
     * @expected
     * - it should throw NotFoundError
     */
    it('should throw NotFoundError when the node does not have the block', async () => {
      mockAxiosGetToThrow({ response: { status: 404, data: 'not found' } });

      await expect(async () => {
        await network.getBlockInfo('unknown');
      }).rejects.toThrow(NotFoundError);
    });

    /**
     * @target `KadenaChainwebNetwork.getBlockInfo` should throw
     * FailedError when the node responds with another error
     * @dependencies
     * @scenario
     * - mock axios to throw an error with status 500
     * - run test and expect exception thrown
     * @expected
     * - it should throw FailedError
     */
    it('should throw FailedError when the node responds with another error', async () => {
      mockAxiosGetToThrow({ response: { status: 500, data: 'error' } });

      await expect(async () => {
        await network.getBlockInfo(testData.blockHash);
      }).rejects.toThrow(FailedError);
    });
  });

  describe('getBlockTransactionIds', () => {
    /**
     * @target `KadenaChainwebNetwork.getBlockTransactionIds` should return
     * transaction ids of a canonical block
     * @dependencies
     * @scenario
     * - mock axios to return block header, cut and branch
     * - mock axios to return payload with outputs
     * - run test
     * - check returned value
     * - check if function got called
     * @expected
     * - it should be the hashes of the five transactions of the block
     * - axios.get should got called to get the payload outputs with the
     *   payload hash and height of the header
     */
    it('should return transaction ids of a canonical block', async () => {
      mockCanonicalBlock();
      mockAxiosGet(testData.payloadOutputsResponse);

      const result = await network.getBlockTransactionIds(testData.blockHash);

      expect(result).toEqual(testData.transactions.map((tx) => tx.hash));
      expect(axiosInstance.get).toHaveBeenCalledWith(
        `/chain/2/payload/${testData.payloadHash}/outputs`,
        { params: { height: testData.blockHeight } },
      );
    });

    /**
     * @target `KadenaChainwebNetwork.getBlockTransactionIds` should throw
     * NotFoundError when the block is orphaned
     * @dependencies
     * @scenario
     * - mock axios to return header of an orphaned mainnet block, cut and
     *   the canonical block of the same height
     * - run test and expect exception thrown
     * - check if function got called
     * @expected
     * - it should throw NotFoundError
     * - the payload should not be requested
     */
    it('should throw NotFoundError when the block is orphaned', async () => {
      mockAxiosGet(testData.orphanHeaderResponse);
      mockAxiosGet(testData.cutResponse);
      mockAxiosPost(testData.orphanBranchResponse);

      await expect(async () => {
        await network.getBlockTransactionIds(testData.orphanBlockHash);
      }).rejects.toThrow(NotFoundError);
      expect(axiosInstance.get).toHaveBeenCalledTimes(2);
    });
  });

  describe('getTransaction', () => {
    /**
     * @target `KadenaChainwebNetwork.getTransaction` should return the
     * transaction with exact numbers
     * @dependencies
     * @scenario
     * - mock axios to return block header, cut, branch and payload
     * - run test
     * - check returned value
     * @expected
     * - it should be the expected transaction
     */
    it('should return the transaction with exact numbers', async () => {
      mockCanonicalBlock();
      mockAxiosGet(testData.payloadOutputsResponse);

      const result = await network.getTransaction(
        testData.txId,
        testData.blockHash,
      );

      expect(result).toEqual(
        testData.transactions.find((tx) => tx.hash === testData.txId),
      );
    });

    /**
     * @target `KadenaChainwebNetwork.getTransaction` should throw
     * NotFoundError when the transaction is not in the block
     * @dependencies
     * @scenario
     * - mock axios to return block header, cut, branch and payload
     * - run test with another transaction id and expect exception thrown
     * @expected
     * - it should throw NotFoundError
     */
    it('should throw NotFoundError when the transaction is not in the block', async () => {
      mockCanonicalBlock();
      mockAxiosGet(testData.payloadOutputsResponse);

      await expect(async () => {
        await network.getTransaction(testData.failedTxId, testData.blockHash);
      }).rejects.toThrow(NotFoundError);
    });
  });

  describe('submitTransaction', () => {
    /**
     * @target `KadenaChainwebNetwork.submitTransaction` should send the
     * signed command to the node
     * @dependencies
     * @scenario
     * - mock axios to return request keys
     * - run test
     * - check if function got called
     * @expected
     * - axios.post should got called with the command in `cmds`
     */
    it('should send the signed command to the node', async () => {
      const command = {
        cmd: '{"nonce":"n"}',
        hash: 'hash',
        sigs: [{ sig: 'ab' }],
      };
      mockAxiosPost({ requestKeys: ['hash'] });

      await network.submitTransaction(command);

      expect(axiosInstance.post).toHaveBeenCalledWith(
        '/chain/2/pact/api/v1/send',
        { cmds: [command] },
      );
    });

    /**
     * @target `KadenaChainwebNetwork.submitTransaction` should throw
     * FailedError with the message of the node when it rejects the command
     * @dependencies
     * @scenario
     * - mock axios to throw an error with status 400
     * - run test and expect exception thrown
     * @expected
     * - it should throw FailedError containing the message of the node
     */
    it('should throw FailedError with the message of the node when it rejects the command', async () => {
      mockAxiosPostToThrow({
        response: { status: 400, data: 'Validation failed for hash' },
      });

      await expect(async () => {
        await network.submitTransaction({ cmd: '{}', hash: 'hash', sigs: [] });
      }).rejects.toThrow(/Validation failed for hash/);
    });
  });

  describe('getMempoolTransactions', () => {
    /**
     * @target `KadenaChainwebNetwork.getMempoolTransactions` should return
     * empty list without any request
     * @dependencies
     * @scenario
     * - run test
     * - check returned value
     * - check if function got called
     * @expected
     * - it should be an empty list
     * - no request should be sent
     */
    it('should return empty list without any request', async () => {
      const result = await network.getMempoolTransactions();

      expect(result).toEqual([]);
      expect(axiosInstance.get).not.toHaveBeenCalled();
      expect(axiosInstance.post).not.toHaveBeenCalled();
    });
  });

  describe('getTokenDetail', () => {
    /**
     * @target `KadenaChainwebNetwork.getTokenDetail` should return detail
     * of KDA without any request
     * @dependencies
     * @scenario
     * - run test
     * - check returned value
     * @expected
     * - decimals should be 12
     */
    it('should return detail of KDA without any request', async () => {
      const result = await network.getTokenDetail('kda');

      expect(result).toEqual({ tokenId: 'kda', name: 'KDA', decimals: 12 });
      expect(axiosInstance.post).not.toHaveBeenCalled();
    });

    /**
     * @target `KadenaChainwebNetwork.getTokenDetail` should return
     * decimals of a token from its precision
     * @dependencies
     * @scenario
     * - mock axios to return local result of precision
     * - run test
     * - check returned value
     * @expected
     * - decimals should be 6
     */
    it('should return decimals of a token from its precision', async () => {
      mockAxiosPost(testData.localPrecisionResponse);

      const result = await network.getTokenDetail(testData.kbUsdc);

      expect(result).toEqual({
        tokenId: testData.kbUsdc,
        name: testData.kbUsdc,
        decimals: 6,
      });
    });

    /**
     * @target `KadenaChainwebNetwork.getTokenDetail` should throw error
     * when the module does not exist
     * @dependencies
     * @scenario
     * - mock axios to return local result of an unknown module
     * - run test and expect exception thrown
     * @expected
     * - it should throw FailedError
     */
    it('should throw error when the module does not exist', async () => {
      mockAxiosPost(testData.localUnknownModuleResponse);

      await expect(async () => {
        await network.getTokenDetail('free.nope');
      }).rejects.toThrow(FailedError);
    });
  });

  describe('getActualTxId', () => {
    /**
     * @target `KadenaChainwebNetwork.getActualTxId` should return the same
     * transaction id
     * @dependencies
     * @scenario
     * - run test
     * - check returned value
     * @expected
     * - it should be the given id
     */
    it('should return the same transaction id', async () => {
      expect(await network.getActualTxId(testData.txId)).toEqual(testData.txId);
    });
  });
});
