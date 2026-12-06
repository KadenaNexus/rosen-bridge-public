import {
  AbstractNetworkConnector,
  Block,
} from '@rosen-bridge/scanner-interfaces';
import axios, { Axios } from '@rosen-clients/rate-limited-axios';

import {
  ChainwebBlock,
  ChainwebBlockHeader,
  ChainwebCut,
  ChainwebCutHash,
  ChainwebPage,
  ChainwebPayloadWithOutputs,
  KadenaChainwebTransaction,
} from '../types';
import { parseBlockHeader, parseTransaction } from './parsers';

class KadenaChainwebNetwork extends AbstractNetworkConnector<KadenaChainwebTransaction> {
  private readonly chainId: number;
  private client: Axios;

  /**
   * @param url base url of the Chainweb node api including the network,
   *  e.g. https://node.example.com/chainweb/0.0/mainnet01
   * @param chainId the Kadena chain to follow
   * @param timeout request timeout in milliseconds
   */
  constructor(url: string, chainId: number, timeout: number) {
    super();
    this.chainId = chainId;
    this.client = axios.create({
      baseURL: url,
      timeout: timeout,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ----------------------- Required Functions (AbstractNetworkConnector) -----------------------

  /**
   * Returns block at height
   *  the block is read from the branch ending at the current cut, so an
   *  orphaned block at the same height is never returned
   * @param height
   * @returns Block
   */
  getBlockAtHeight = async (height: number): Promise<Block> => {
    try {
      const tip = await this.getChainTip();
      if (height > tip.height)
        throw new Error(
          `height is above the current height [${tip.height}] of chain [${this.chainId}]`,
        );
      const response = await this.client.post<ChainwebPage<ChainwebBlock>>(
        `/chain/${this.chainId}/block/branch`,
        { lower: [], upper: [tip.hash] },
        { params: { minheight: height, maxheight: height } },
      );
      const blocks = response.data.items;
      if (blocks.length !== 1)
        throw new Error(`expected 1 block but got ${blocks.length}`);
      const block = blocks[0];
      if (block.header.height !== height)
        throw new Error(`got block at height ${block.header.height}`);

      return {
        hash: block.header.hash,
        height: block.header.height,
        parentHash: block.header.parent,
        txCount: block.payloadWithOutputs.transactions.length,
        timestamp: Math.floor(block.header.creationTime / 1_000_000),
      };
    } catch (error) {
      throw new Error(`Failed to get block at height ${height}: ${error}`);
    }
  };

  /**
   * Returns current height of the followed chain
   * @returns Current height
   */
  getCurrentHeight = async (): Promise<number> => {
    try {
      return (await this.getChainTip()).height;
    } catch (error) {
      throw new Error(`Failed to get current height: ${error}`);
    }
  };

  /**
   * Return transactions in a block with specified hash
   *  the coinbase (miner reward) is not included
   * @param blockHash
   * @returns
   */
  getBlockTxs = async (
    blockHash: string,
  ): Promise<Array<KadenaChainwebTransaction>> => {
    try {
      const header = await this.getBlockHeader(blockHash);
      const response = await this.client.get<ChainwebPayloadWithOutputs>(
        `/chain/${this.chainId}/payload/${header.payloadHash}/outputs`,
        { params: { height: header.height } },
      );
      return response.data.transactions.map(([transaction, output]) =>
        parseTransaction(transaction, output),
      );
    } catch (error) {
      throw new Error(
        `Failed to get block transactions for ${blockHash}: ${error}`,
      );
    }
  };

  // ----------------------- Custom Functions -----------------------

  /**
   * Returns the latest block (height and hash) of the followed chain
   * in the node's current cut
   * @returns ChainwebCutHash
   */
  getChainTip = async (): Promise<ChainwebCutHash> => {
    const response = await this.client.get<ChainwebCut>('/cut');
    const tip = response.data.hashes[this.chainId.toString()];
    if (!tip)
      throw new Error(`chain [${this.chainId}] is not in the current cut`);
    return tip;
  };

  /**
   * Returns block header with a specified hash
   * (read in the node's default encoding, which every endpoint serves)
   * @param blockHash
   * @returns ChainwebBlockHeader
   */
  getBlockHeader = async (blockHash: string): Promise<ChainwebBlockHeader> => {
    const response = await this.client.get<unknown>(
      `/chain/${this.chainId}/header/${blockHash}`,
    );
    return parseBlockHeader(response.data);
  };
}

export { KadenaChainwebNetwork };
