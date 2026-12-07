import { AbstractLogger } from '@rosen-bridge/abstract-logger';
import {
  AssetBalance,
  BlockInfo,
  FailedError,
  NetworkError,
  NotFoundError,
  TokenDetail,
  UnexpectedApiError,
} from '@rosen-chains/abstract-chain';
import {
  AbstractKadenaNetwork,
  KADENA_NATIVE_DECIMALS,
  KADENA_NATIVE_MODULE,
  KadenaCommand,
  KadenaTx,
  KadenaTxStatus,
  KadenaUtils,
  KDA,
} from '@rosen-chains/kadena';
import RateLimitedAxios, {
  Axios as RateLimitedAxiosClass,
} from '@rosen-clients/rate-limited-axios';

import {
  decimalToSmallestUnit,
  ExactJson,
  parseTransaction,
  parseBlockHeader,
  toSafeInteger,
} from './parsers';
import {
  ChainwebBlockHeader,
  ChainwebCommandResult,
  ChainwebCut,
  ChainwebCutHash,
  ChainwebPage,
  ChainwebPayloadWithOutputs,
} from './types';

const MISSING_ROW_ERROR = 'No value found in table';
// returns the response body as text, so that it can be parsed exactly
const rawResponse = { transformResponse: (data: unknown) => data };

class KadenaChainwebNetwork extends AbstractKadenaNetwork {
  protected client: RateLimitedAxiosClass;
  protected readonly chainId: string;
  protected readonly networkId: string;

  /**
   * @param url base url of the Chainweb node api including the network,
   *  e.g. https://node.example.com/chainweb/0.0/mainnet01
   * @param networkId network id of the Chainweb network, e.g. mainnet01
   * @param chainId the Kadena chain which holds the bridge wallet, e.g. '2'
   * @param logger
   * @param timeout request timeout in milliseconds
   */
  constructor(
    url: string,
    networkId: string,
    chainId: string,
    logger?: AbstractLogger,
    timeout = 30000,
  ) {
    super(logger);
    this.networkId = networkId;
    this.chainId = chainId;
    this.client = RateLimitedAxios.create({
      baseURL: url,
      timeout: timeout,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  /**
   * gets the blockchain height
   * @returns the height of the followed chain in the current cut
   */
  getHeight = async (): Promise<number> => (await this.getChainTip()).height;

  /**
   * gets the time of the latest block in seconds since epoch
   * @returns the time
   */
  getChainTime = async (): Promise<number> => {
    const tip = await this.getChainTip();
    const header = await this.getBlockHeader(tip.hash);
    return Math.floor(header.creationTime / 1_000_000);
  };

  /**
   * gets confirmation for a transaction
   * @param transactionId the transaction id
   * @returns the transaction confirmation (-1 if tx is not on the canonical chain)
   */
  getTxConfirmation = async (transactionId: string): Promise<number> => {
    const result = await this.pollTransaction(transactionId);
    if (!result) return -1;
    const blockHeight = toSafeInteger(
      result.metaData?.blockHeight,
      'blockHeight',
    );
    const height = await this.getHeight();
    return Math.max(height - blockHeight + 1, 0);
  };

  /**
   * gets the status of a transaction on the canonical chain
   * @param hash transaction id
   * @returns the status
   */
  getTransactionStatus = async (hash: string): Promise<KadenaTxStatus> => {
    const result = await this.pollTransaction(hash);
    if (!result) return KadenaTxStatus.notFound;
    return result.result.status === 'success'
      ? KadenaTxStatus.succeed
      : KadenaTxStatus.failed;
  };

  /**
   * gets the amount of KDA in an address (tokens are fetched separately
   * with `getAddressBalanceForToken`)
   * @param address the address
   * @returns an object containing the amount of KDA
   */
  getAddressAssets = async (address: string): Promise<AssetBalance> => ({
    nativeToken: await this.getAddressBalanceForNativeToken(address),
    tokens: [],
  });

  /**
   * gets the KDA balance of an address in the smallest unit
   * @param address the address
   * @returns the balance (0 if the account does not exist)
   */
  getAddressBalanceForNativeToken = async (address: string): Promise<bigint> =>
    this.getBalance(address, KADENA_NATIVE_MODULE);

  /**
   * gets the balance of a token for an address in the smallest unit
   * @param address the address
   * @param tokenId fully qualified name of the token module
   * @returns the balance (0 if the account does not exist)
   */
  getAddressBalanceForToken = async (
    address: string,
    tokenId: string,
  ): Promise<bigint> => this.getBalance(address, tokenId);

  /**
   * gets id of all transactions in the given block
   *  throws NotFoundError if the block is not on the canonical chain
   * @param blockId the block id
   * @returns list of the transaction ids in the block
   */
  getBlockTransactionIds = async (blockId: string): Promise<Array<string>> =>
    (await this.getBlockTransactions(blockId)).map((tx) => tx.hash);

  /**
   * gets info of the given block
   *  throws NotFoundError if the block is not on the canonical chain
   * @param blockId the block id
   * @returns an object containing block info
   */
  getBlockInfo = async (blockId: string): Promise<BlockInfo> => {
    const header = await this.getCanonicalBlockHeader(blockId);
    return {
      hash: header.hash,
      parentHash: header.parent,
      height: header.height,
    };
  };

  /**
   * gets a transaction
   *  throws NotFoundError if the block is not on the canonical chain or
   *  the transaction is not in the block
   * @param transactionId the transaction id
   * @param blockId the block id
   * @returns the transaction
   */
  getTransaction = async (
    transactionId: string,
    blockId: string,
  ): Promise<KadenaTx> => {
    const transactions = await this.getBlockTransactions(blockId);
    const transaction = transactions.find((tx) => tx.hash === transactionId);
    if (!transaction)
      throw new NotFoundError(
        `Transaction [${transactionId}] is not in block [${blockId}]`,
      );
    return transaction;
  };

  /**
   * submits a command
   * @param transaction the signed command
   */
  submitTransaction = async (transaction: KadenaCommand): Promise<void> => {
    await this.request(
      `Failed to submit transaction [${transaction.hash}]`,
      () =>
        this.client.post(`/chain/${this.chainId}/pact/api/v1/send`, {
          cmds: [
            {
              cmd: transaction.cmd,
              hash: transaction.hash,
              sigs: transaction.sigs,
            },
          ],
        }),
    );
  };

  /**
   * gets all transactions in mempool
   *  the mempool is not used for Kadena: a command which is not mined stays
   *  valid until the end of its time to live and can be submitted again
   * @returns empty list
   */
  getMempoolTransactions = async (): Promise<Array<KadenaTx>> => [];

  /**
   * gets token details (name, decimals)
   * @param tokenId `kda` or fully qualified name of the token module
   */
  getTokenDetail = async (tokenId: string): Promise<TokenDetail> => {
    if (tokenId === KDA)
      return { tokenId: KDA, name: 'KDA', decimals: KADENA_NATIVE_DECIMALS };
    this.assertModule(tokenId);
    const result = await this.local(`(${tokenId}.precision)`);
    if (result.result.status !== 'success')
      throw new FailedError(
        `Failed to get precision of token [${tokenId}]: ${result.result.error?.message}`,
      );
    return {
      tokenId: tokenId,
      name: tokenId,
      decimals: toSafeInteger(result.result.data?.int, 'precision'),
    };
  };

  /**
   * gets the actual transaction id (the transaction id never changes in Kadena)
   * @param hash transaction id
   */
  getActualTxId = async (hash: string): Promise<string> => hash;

  // ----------------------- Custom Functions -----------------------

  /**
   * gets the latest block (height and hash) of the followed chain in the
   * node's current cut
   */
  getChainTip = async (): Promise<ChainwebCutHash> => {
    const cut = await this.request(`Failed to get the current cut`, () =>
      this.client.get<ChainwebCut>('/cut'),
    );
    const tip = cut.hashes?.[this.chainId];
    if (!tip)
      throw new UnexpectedApiError(
        `Chain [${this.chainId}] is not in the current cut`,
      );
    return tip;
  };

  /**
   * gets a block header by its hash (the block may be orphaned)
   *  the header is read in the node's default encoding, which every
   *  endpoint serves
   *  throws NotFoundError if the node does not have the block
   * @param blockId the block id
   */
  protected getBlockHeader = async (
    blockId: string,
  ): Promise<ChainwebBlockHeader> =>
    parseBlockHeader(
      await this.request(
        `Failed to get header of block [${blockId}]`,
        () =>
          this.client.get<unknown>(`/chain/${this.chainId}/header/${blockId}`),
        true,
      ),
    );

  /**
   * gets a block header by its hash and checks that the block is on the
   * branch which ends at the current cut
   *  throws NotFoundError if the block is unknown or orphaned
   * @param blockId the block id
   */
  protected getCanonicalBlockHeader = async (
    blockId: string,
  ): Promise<ChainwebBlockHeader> => {
    const header = await this.getBlockHeader(blockId);
    const tip = await this.getChainTip();
    const branch = await this.request(
      `Failed to get the canonical block at height [${header.height}]`,
      () =>
        this.client.post<ChainwebPage<unknown>>(
          `/chain/${this.chainId}/header/branch`,
          { lower: [], upper: [tip.hash] },
          { params: { minheight: header.height, maxheight: header.height } },
        ),
    );
    if (
      branch.items?.length !== 1 ||
      parseBlockHeader(branch.items[0]).hash !== header.hash
    )
      throw new NotFoundError(
        `Block [${blockId}] is not on the canonical chain`,
      );
    return header;
  };

  /**
   * gets all transactions of a block on the canonical chain
   * @param blockId the block id
   */
  protected getBlockTransactions = async (
    blockId: string,
  ): Promise<Array<KadenaTx>> => {
    const header = await this.getCanonicalBlockHeader(blockId);
    const payload = await this.request(
      `Failed to get payload of block [${blockId}]`,
      () =>
        this.client.get<ChainwebPayloadWithOutputs>(
          `/chain/${this.chainId}/payload/${header.payloadHash}/outputs`,
          { params: { height: header.height } },
        ),
    );
    return payload.transactions.map(([transaction, output]) =>
      parseTransaction(transaction, output),
    );
  };

  /**
   * gets the result of a mined transaction on the canonical chain
   * @param hash transaction id
   * @returns the result, or undefined if the transaction is not found
   */
  protected pollTransaction = async (
    hash: string,
  ): Promise<ChainwebCommandResult | undefined> => {
    const body = await this.request(
      `Failed to poll transaction [${hash}]`,
      () =>
        this.client.post<string>(
          `/chain/${this.chainId}/pact/api/v1/poll`,
          { requestKeys: [hash] },
          rawResponse,
        ),
    );
    const results = ExactJson.parse(body) as Record<
      string,
      ChainwebCommandResult
    >;
    const result = Object.hasOwn(results, hash) ? results[hash] : undefined;
    if (!result) return undefined;
    if (
      result.result?.status !== 'success' &&
      result.result?.status !== 'failure'
    )
      throw new UnexpectedApiError(
        `Unexpected status [${result.result?.status}] for transaction [${hash}]`,
      );
    // The result names the block that holds the transaction. It counts
    // only if that block is on the branch which ends at the current cut, so
    // a result from an orphaned block is never reported as mined.
    const blockHash = result.metaData?.blockHash;
    if (typeof blockHash !== 'string' || blockHash === '')
      throw new UnexpectedApiError(
        `Result of transaction [${hash}] has no block hash`,
      );
    const blockHeight = toSafeInteger(
      result.metaData?.blockHeight,
      'blockHeight',
    );
    let header: ChainwebBlockHeader;
    try {
      header = await this.getCanonicalBlockHeader(blockHash);
    } catch (e) {
      if (e instanceof NotFoundError) return undefined;
      throw e;
    }
    if (header.height !== blockHeight)
      throw new UnexpectedApiError(
        `Result of transaction [${hash}] gives height [${blockHeight}] for block [${blockHash}] of height [${header.height}]`,
      );
    return result;
  };

  /**
   * runs read-only code on the node (nothing is submitted)
   * @param code Pact code
   * @returns the result, parsed with exact numbers
   */
  protected local = async (code: string): Promise<ChainwebCommandResult> => {
    const cmd = JSON.stringify({
      networkId: this.networkId,
      payload: { exec: { code: code, data: {} } },
      signers: [],
      meta: {
        chainId: this.chainId,
        sender: '',
        gasLimit: 100000,
        gasPrice: 1e-8,
        ttl: 600,
        creationTime: Math.floor(Date.now() / 1000) - 60,
      },
      nonce: 'rosen-query',
    });
    const body = await this.request(`Failed to run a local query`, () =>
      this.client.post<string>(
        `/chain/${this.chainId}/pact/api/v1/local`,
        { cmd: cmd, hash: KadenaUtils.hashCommand(cmd), sigs: [] },
        {
          params: { preflight: false, signatureVerification: false },
          ...rawResponse,
        },
      ),
    );
    const result = ExactJson.parse(body) as ChainwebCommandResult;
    if (
      result?.result?.status !== 'success' &&
      result?.result?.status !== 'failure'
    )
      throw new UnexpectedApiError(`Unexpected result of a local query`);
    return result;
  };

  /**
   * gets the balance of a token module for an address in the smallest unit
   * @param address the address
   * @param module `coin` or fully qualified name of the token module
   * @returns the balance (0 if the account does not exist)
   */
  protected getBalance = async (
    address: string,
    module: string,
  ): Promise<bigint> => {
    if (!KadenaUtils.isValidAddress(address))
      throw new UnexpectedApiError(
        `Address [${address}] is not a single-key account`,
      );
    this.assertModule(module);
    const result = await this.local(
      `{"balance": (${module}.get-balance "${address}"), "precision": (${module}.precision)}`,
    );
    if (result.result.status !== 'success') {
      const message = result.result.error?.message ?? '';
      if (message.startsWith(MISSING_ROW_ERROR)) return 0n;
      throw new FailedError(
        `Failed to get balance of [${module}] for address [${address}]: ${message}`,
      );
    }
    const precision = toSafeInteger(
      result.result.data?.precision?.int,
      'precision',
    );
    return decimalToSmallestUnit(result.result.data?.balance, precision);
  };

  /**
   * throws error if the name is not a well-formed module name, so that
   * nothing else can be placed in the code of a local query
   * @param module
   */
  protected assertModule = (module: string): void => {
    if (!KadenaUtils.isValidModule(module))
      throw new UnexpectedApiError(`Invalid module name [${module}]`);
  };

  /**
   * sends a request and returns the response data
   * @param baseError prefix of the error message
   * @param send the request
   * @param notFoundOn404 throw NotFoundError when the response status is 404
   */
  protected request = async <T>(
    baseError: string,
    send: () => Promise<{ data: T }>,
    notFoundOn404 = false,
  ): Promise<T> => {
    try {
      return (await send()).data;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      // some axios adapters put the response on the cause of the error
      const response = e.response ?? e.cause?.response;
      if (response) {
        if (notFoundOn404 && response.status === 404)
          throw new NotFoundError(`${baseError}: not found`);
        throw new FailedError(
          `${baseError}: [${response.status}] ${
            typeof response.data === 'string'
              ? response.data
              : JSON.stringify(response.data)
          }`,
        );
      } else if (e.request) {
        throw new NetworkError(`${baseError}: ${e.message}`);
      } else {
        throw new UnexpectedApiError(`${baseError}: ${e.message}`);
      }
    }
  };
}

export default KadenaChainwebNetwork;
