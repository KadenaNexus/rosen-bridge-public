import { describe, it, expect, beforeEach } from 'vitest';

import { KadenaChainwebNetwork } from '../../lib/network/kadenaChainwebNetwork';
import {
  axiosInstance,
  mockAxiosGet,
  mockAxiosGetToThrow,
  mockAxiosPost,
  resetAxiosMock,
} from '../mocked/axios.mock';
import * as testData from '../testData';

describe('KadenaChainwebNetwork', () => {
  let network: KadenaChainwebNetwork;

  beforeEach(() => {
    resetAxiosMock();
    network = new KadenaChainwebNetwork('', testData.chainId, 1);
  });

  describe('getBlockAtHeight', () => {
    /**
     * @target `KadenaChainwebNetwork.getBlockAtHeight` should return block
     * info successfully
     * @dependencies
     * @scenario
     * - mock axios to return cut
     * - mock axios to return block of the branch
     * - run test
     * - check returned value
     * - check if functions got called
     * @expected
     * - it should be expected block info
     * - axios.get should got called once to get the cut
     * - axios.post should got called once to get the block at mocked height
     *   on the branch ending at the cut hash of the chain
     */
    it('should return block info successfully', async () => {
      mockAxiosGet(testData.cutResponse);
      mockAxiosPost(testData.blockBranchResponse);

      const result = await network.getBlockAtHeight(testData.blockHeight);

      expect(result).toEqual(testData.block);
      expect(axiosInstance.get).toHaveBeenCalledTimes(1);
      expect(axiosInstance.get).toHaveBeenCalledWith('/cut');
      expect(axiosInstance.post).toHaveBeenCalledTimes(1);
      expect(axiosInstance.post).toHaveBeenCalledWith(
        `/chain/${testData.chainId}/block/branch`,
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
     * @target `KadenaChainwebNetwork.getBlockAtHeight` should throw error
     * when height is above the current height
     * @dependencies
     * @scenario
     * - mock axios to return cut
     * - run test and expect exception thrown
     * - check if function got called
     * @expected
     * - it should throw Error
     * - axios.post should not got called
     */
    it('should throw error when height is above the current height', async () => {
      mockAxiosGet(testData.cutResponse);

      await expect(async () => {
        await network.getBlockAtHeight(testData.currentHeight + 1);
      }).rejects.toThrow(Error);
      expect(axiosInstance.post).not.toHaveBeenCalled();
    });

    /**
     * @target `KadenaChainwebNetwork.getBlockAtHeight` should throw error
     * when no block is returned
     * @dependencies
     * @scenario
     * - mock axios to return cut
     * - mock axios to return an empty page
     * - run test and expect exception thrown
     * @expected
     * - it should throw Error
     */
    it('should throw error when no block is returned', async () => {
      mockAxiosGet(testData.cutResponse);
      mockAxiosPost({ limit: 0, items: [], next: null });

      await expect(async () => {
        await network.getBlockAtHeight(testData.blockHeight);
      }).rejects.toThrow(Error);
    });

    /**
     * @target `KadenaChainwebNetwork.getBlockAtHeight` should throw error
     * when the chain is not in the cut
     * @dependencies
     * @scenario
     * - mock axios to return a cut without the chain
     * - run test and expect exception thrown
     * @expected
     * - it should throw Error
     */
    it('should throw error when the chain is not in the cut', async () => {
      mockAxiosGet({ ...testData.cutResponse, hashes: {} });

      await expect(async () => {
        await network.getBlockAtHeight(testData.blockHeight);
      }).rejects.toThrow(Error);
    });
  });

  describe('getCurrentHeight', () => {
    /**
     * @target `KadenaChainwebNetwork.getCurrentHeight` should return current
     * height successfully
     * @dependencies
     * @scenario
     * - mock axios to return cut
     * - run test
     * - check returned value
     * - check if function got called
     * @expected
     * - it should be the height of the chain in the cut
     * - axios.get should got called once to get the cut
     */
    it('should return current height successfully', async () => {
      mockAxiosGet(testData.cutResponse);

      const result = await network.getCurrentHeight();

      expect(result).toEqual(testData.currentHeight);
      expect(axiosInstance.get).toHaveBeenCalledTimes(1);
      expect(axiosInstance.get).toHaveBeenCalledWith('/cut');
    });

    /**
     * @target `KadenaChainwebNetwork.getCurrentHeight` should throw error
     * when the request fails
     * @dependencies
     * @scenario
     * - mock axios to throw
     * - run test and expect exception thrown
     * @expected
     * - it should throw Error
     */
    it('should throw error when the request fails', async () => {
      mockAxiosGetToThrow(new Error('timeout'));

      await expect(async () => {
        await network.getCurrentHeight();
      }).rejects.toThrow(Error);
    });
  });

  describe('getBlockTxs', () => {
    /**
     * @target `KadenaChainwebNetwork.getBlockTxs` should return block
     * transactions successfully
     * @dependencies
     * @scenario
     * - mock axios to return block header
     * - mock axios to return payload with outputs
     * - run test
     * - check returned value
     * - check if function got called
     * @expected
     * - it should be expected transactions
     * - axios.get should got called 2 times
     *   - to get block header with mocked block hash
     *   - to get payload outputs with payload hash and height of the header
     */
    it('should return block transactions successfully', async () => {
      mockAxiosGet(testData.blockHeaderResponse);
      mockAxiosGet(testData.payloadOutputsResponse);

      const result = await network.getBlockTxs(testData.blockHash);

      expect(result).toEqual(testData.transactions);
      expect(axiosInstance.get).toHaveBeenCalledTimes(2);
      expect(axiosInstance.get).toHaveBeenCalledWith(
        `/chain/${testData.chainId}/header/${testData.blockHash}`,
      );
      expect(axiosInstance.get).toHaveBeenCalledWith(
        `/chain/${testData.chainId}/payload/${testData.payloadHash}/outputs`,
        { params: { height: testData.blockHeight } },
      );
    });

    /**
     * @target `KadenaChainwebNetwork.getBlockTxs` should return empty list
     * when block has no transaction
     * @dependencies
     * @scenario
     * - mock axios to return block header
     * - mock axios to return payload with no transaction
     * - run test
     * - check returned value
     * @expected
     * - it should be an empty list
     */
    it('should return empty list when block has no transaction', async () => {
      mockAxiosGet(testData.blockHeaderResponse);
      mockAxiosGet({ ...testData.payloadOutputsResponse, transactions: [] });

      const result = await network.getBlockTxs(testData.blockHash);

      expect(result).toEqual([]);
    });

    /**
     * @target `KadenaChainwebNetwork.getBlockTxs` should throw error when
     * block header is not found
     * @dependencies
     * @scenario
     * - mock axios to throw
     * - run test and expect exception thrown
     * @expected
     * - it should throw Error
     */
    it('should throw error when block header is not found', async () => {
      mockAxiosGetToThrow(new Error('Request failed with status code 404'));

      await expect(async () => {
        await network.getBlockTxs(testData.blockHash);
      }).rejects.toThrow(Error);
    });
  });
});
