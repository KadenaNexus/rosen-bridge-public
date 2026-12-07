import { AbstractLogger } from '@rosen-bridge/abstract-logger';
import JsonBigInt from '@rosen-bridge/json-bigint';
import { KadenaRosenExtractor } from '@rosen-bridge/rosen-extractor';
import { TokenMap } from '@rosen-bridge/tokens';
import {
  AbstractChain,
  AssetBalance,
  AssetNotSupportedError,
  BlockInfo,
  ChainUtils,
  EddsaSignMediator,
  ImpossibleBehavior,
  NotEnoughAssetsError,
  PaymentOrder,
  PaymentTransaction,
  PaymentTransactionJsonModel,
  SigningStatus,
  SinglePayment,
  TokenInfo,
  TransactionAssetBalance,
  TransactionFormatError,
  TransactionType,
  ValidityStatus,
} from '@rosen-chains/abstract-chain';

import {
  KADENA_CHAIN,
  KADENA_NATIVE_DECIMALS,
  KADENA_NATIVE_MODULE,
  KDA,
  NONCE_PREFIX,
} from './constants';
import * as KadenaUtils from './kadenaUtils';
import AbstractKadenaNetwork from './network/abstractKadenaNetwork';
import Serializer from './serializer';
import {
  KadenaCommand,
  KadenaConfigs,
  KadenaPaymentParams,
  KadenaTransfer,
  KadenaTx,
  KadenaTxStatus,
} from './types';

class KadenaChain extends AbstractChain<KadenaTx> {
  declare network: AbstractKadenaNetwork;
  declare configs: KadenaConfigs;
  CHAIN = KADENA_CHAIN;
  NATIVE_TOKEN_ID = KDA;
  extractor: KadenaRosenExtractor;
  supportedTokens: Array<string> = [];
  protected signMediator: EddsaSignMediator;
  /**
   * the check of token decimals for the current token map, once it has
   * started (see ensureTokenDecimals)
   */
  protected tokenDecimalsCheck: Promise<void> | undefined;

  constructor(
    network: AbstractKadenaNetwork,
    configs: KadenaConfigs,
    tokens: TokenMap,
    signMediator: EddsaSignMediator,
    logger?: AbstractLogger,
  ) {
    super(network, configs, tokens, logger);
    if (!KadenaUtils.isValidAddress(configs.addresses.lock))
      throw new ImpossibleBehavior(
        `Lock address [${configs.addresses.lock}] is not a single-key account`,
      );
    this.signMediator = signMediator;
    this.extractor = new KadenaRosenExtractor(
      configs.addresses.lock,
      tokens,
      logger?.child('kadenaRosenExtractor'),
    );

    const updateSupportedTokens = () => {
      this.supportedTokens = tokens
        .getConfig()
        .filter(
          (tokenSet) =>
            Object.keys(tokenSet).includes(KADENA_CHAIN) &&
            tokenSet[KADENA_CHAIN].tokenId !== KDA,
        )
        .map((tokenSet) => tokenSet[KADENA_CHAIN].tokenId);
    };
    // update supported tokens with current token map
    updateSupportedTokens();
    // register a callback on token map to update supported tokens on next updates
    tokens.registerCallback(updateSupportedTokens);
    // a changed token map has to be checked against the chain again
    tokens.registerCallback(() => {
      this.tokenDecimalsCheck = undefined;
    });
  }

  /**
   * checks that the token map and the chain agree on decimals: KDA has the
   * decimals this package works with, and every other Kadena token has the
   * precision its module reports on chain
   *  amounts are converted with the decimals of the token map, so a wrong
   *  entry would make every amount of that token wrong by a power of ten
   *  or make its transfers fail
   */
  verifyTokenDecimals = async (): Promise<void> => {
    for (const tokenSet of this.tokenMap.getConfig()) {
      if (!Object.keys(tokenSet).includes(KADENA_CHAIN)) continue;
      const token = tokenSet[KADENA_CHAIN];
      if (token.tokenId === KDA) {
        if (token.decimals !== KADENA_NATIVE_DECIMALS)
          throw new ImpossibleBehavior(
            `KDA has [${KADENA_NATIVE_DECIMALS}] decimals but the token map gives it [${token.decimals}]`,
          );
        continue;
      }
      const onChain = (await this.network.getTokenDetail(token.tokenId))
        .decimals;
      if (onChain !== token.decimals)
        throw new ImpossibleBehavior(
          `Token [${token.tokenId}] has precision [${onChain}] on chain but the token map gives it [${token.decimals}] decimals`,
        );
    }
    this.logger.debug(`Token decimals of the token map agree with the chain`);
  };

  /**
   * makes sure the decimals of the current token map were checked against
   * the chain before a payment is built or signed
   *  the check runs once per token map; a check that failed is run again
   *  the next time
   */
  protected ensureTokenDecimals = (): Promise<void> => {
    if (this.tokenDecimalsCheck === undefined) {
      const run = this.verifyTokenDecimals();
      this.tokenDecimalsCheck = run;
      run.catch(() => {
        if (this.tokenDecimalsCheck === run)
          this.tokenDecimalsCheck = undefined;
      });
    }
    return this.tokenDecimalsCheck;
  };

  /**
   * generates one unsigned PaymentTransaction per payment of an order
   *  every payment becomes a single command with one transfer per asset
   * @param eventId the event id
   * @param txType transaction type
   * @param order the payment order (list of single payments)
   * @param unsignedTransactions ongoing unsigned PaymentTransactions
   * @param serializedSignedTransactions the serialized string of ongoing signed transactions
   * @returns the generated PaymentTransactions
   */
  generateMultipleTransactions = async (
    eventId: string,
    txType: TransactionType,
    order: PaymentOrder,
    unsignedTransactions: PaymentTransaction[],
    serializedSignedTransactions: string[],
  ): Promise<PaymentTransaction[]> => {
    this.logger.debug(
      `Generating Kadena transaction for Order: ${JsonBigInt.stringify(order)}`,
    );
    if (order.length === 0) return [];
    await this.ensureTokenDecimals();

    // convert every payment to transfers
    const payments = order.map((payment) => ({
      receiver: payment.address,
      transfers: this.paymentToTransfers(payment),
    }));

    // check the balance of the lock address, considering ongoing transactions
    const commandFee: AssetBalance = {
      nativeToken: this.getWrappedCommandFee(),
      tokens: [],
    };
    let requiredAssets: AssetBalance = { nativeToken: 0n, tokens: [] };
    order.forEach((payment) => {
      requiredAssets = ChainUtils.sumAssetBalance(
        ChainUtils.sumAssetBalance(requiredAssets, payment.assets),
        commandFee,
      );
    });
    this.logger.debug(
      `Order required assets: ${JsonBigInt.stringify(requiredAssets)}`,
    );
    const ongoingTransactions = [
      ...unsignedTransactions.map((tx) => tx.txBytes),
      ...serializedSignedTransactions.map((tx) =>
        Uint8Array.from(Buffer.from(tx, 'hex')),
      ),
    ];
    for (const txBytes of ongoingTransactions) {
      requiredAssets = ChainUtils.sumAssetBalance(
        requiredAssets,
        this.getCommandAssets(Serializer.deserialize(txBytes).cmd),
      );
    }
    this.logger.debug(
      `Required assets: ${JsonBigInt.stringify(requiredAssets)}`,
    );
    if (!(await this.hasLockAddressEnoughAssets(requiredAssets))) {
      const unwrappedRequiredAssets = ChainUtils.unwrapAssetBalance(
        requiredAssets,
        this.tokenMap,
        this.NATIVE_TOKEN_ID,
        this.CHAIN,
      );
      throw new NotEnoughAssetsError(
        `Locked assets cannot cover required assets. KDA: ${unwrappedRequiredAssets.nativeToken.toString()}, tokens: ${JsonBigInt.stringify(
          unwrappedRequiredAssets.tokens,
        )}`,
      );
    }

    // a command can be mined once the time of the latest block has reached
    // its creation time, so the time of the latest block is always valid
    const creationTime = await this.network.getChainTime();

    const transactions = payments.map((payment, index) => {
      const cmd = KadenaUtils.buildPaymentCommand({
        networkId: this.configs.networkId,
        chainId: this.configs.chainId,
        sender: this.configs.addresses.lock,
        receiver: payment.receiver,
        transfers: payment.transfers,
        gasLimit: this.configs.gasLimit,
        gasPrice: this.configs.gasPrice,
        ttl: this.configs.ttl,
        creationTime: creationTime,
        nonce: this.getNonce(eventId, index),
      });
      const hash = KadenaUtils.hashCommand(cmd);
      return new PaymentTransaction(
        this.CHAIN,
        hash,
        eventId,
        Serializer.serialize({ cmd: cmd, hash: hash, sigs: [] }),
        txType,
      );
    });

    transactions.forEach((tx) => {
      this.logger.info(
        `${this.CHAIN} transaction [${tx.txId}] as type [${tx.txType}] generated for event [${tx.eventId}]`,
      );
    });
    return transactions;
  };

  /**
   * gets input and output assets of a PaymentTransaction
   *  the input contains the transferring assets and the maximum fee of the
   *  command (gas limit times gas price)
   * @param transaction the PaymentTransaction
   * @returns an object containing the amount of input and output assets
   */
  getTransactionAssets = async (
    transaction: PaymentTransaction,
  ): Promise<TransactionAssetBalance> => {
    const assets = this.getCommandAssets(
      Serializer.deserialize(transaction.txBytes).cmd,
    );
    // no need to calculate outputAssets separately, they are always equal in account-based
    return {
      inputAssets: assets,
      outputAssets: structuredClone(assets),
    };
  };

  /**
   * extracts payment order of a PaymentTransaction
   * @param transaction the PaymentTransaction
   * @returns the transaction payment order (list of single payments)
   */
  extractTransactionOrder = (transaction: PaymentTransaction): PaymentOrder => {
    const params = this.parseCommand(
      Serializer.deserialize(transaction.txBytes).cmd,
    );
    return [
      {
        address: params.receiver,
        assets: ChainUtils.wrapAssetBalance(
          this.transfersToAssets(params.transfers),
          this.tokenMap,
          this.NATIVE_TOKEN_ID,
          this.CHAIN,
        ),
      },
    ];
  };

  /**
   * verifies gas limit, gas price and creation time of a PaymentTransaction
   *  - gas limit and gas price should be exactly the configured values
   *  - the creation time should be close to the time of the latest block,
   *    so that a new command can neither be held back for a later time nor
   *    be already near the end of its time to live
   * @param transaction the PaymentTransaction
   * @returns true if the transaction is verified
   */
  verifyTransactionFee = async (
    transaction: PaymentTransaction,
  ): Promise<boolean> => {
    const baseError = `Tx [${transaction.txId}] is not verified: `;
    let params: KadenaPaymentParams;
    try {
      params = this.parseCommand(
        Serializer.deserialize(transaction.txBytes).cmd,
      );
    } catch (error) {
      this.logger.warn(baseError + `failed to parse command: ${error}`);
      return false;
    }
    if (params.gasLimit !== this.configs.gasLimit) {
      this.logger.warn(
        baseError +
          `Transaction gas limit [${params.gasLimit}] is not the configured gas limit [${this.configs.gasLimit}]`,
      );
      return false;
    }
    if (params.gasPrice !== this.configs.gasPrice) {
      this.logger.warn(
        baseError +
          `Transaction gas price [${params.gasPrice}] is not the configured gas price [${this.configs.gasPrice}]`,
      );
      return false;
    }
    const chainTime = await this.network.getChainTime();
    if (
      Math.abs(params.creationTime - chainTime) >
      this.configs.creationTimeTolerance
    ) {
      this.logger.warn(
        baseError +
          `Transaction creation time [${params.creationTime}] is too far from the time of the latest block [${chainTime}]`,
      );
      return false;
    }
    return true;
  };

  /**
   * verifies additional conditions for a PaymentTransaction
   *  1. the command is exactly in the fixed form of bridge payment commands
   *  2. transaction id is the hash of the command
   *  3. network, chain, sender and time to live are the configured ones
   *  4. the nonce contains the event id
   *  5. every transferred token is supported
   *  6. it has no signature when unsigned, and exactly one valid signature
   *     of the lock address when signed
   * @param transaction the PaymentTransaction
   * @param signingStatus
   * @returns true if all conditions are met
   */
  verifyTransactionExtraConditions = (
    transaction: PaymentTransaction,
    signingStatus: SigningStatus = SigningStatus.UnSigned,
  ): boolean => {
    const baseError = `Tx [${transaction.txId}] is not verified: `;
    let command: KadenaCommand;
    let params: KadenaPaymentParams;
    try {
      command = Serializer.deserialize(transaction.txBytes);
      params = this.parseCommand(command.cmd);
    } catch (error) {
      this.logger.warn(baseError + `failed to parse command: ${error}`);
      return false;
    }

    const hash = KadenaUtils.hashCommand(command.cmd);
    if (command.hash !== hash || transaction.txId !== hash) {
      this.logger.warn(
        baseError +
          `Transaction id is inconsistent (expected [${hash}] found [${transaction.txId}] and [${command.hash}])`,
      );
      return false;
    }

    if (
      params.networkId !== this.configs.networkId ||
      params.chainId !== this.configs.chainId
    ) {
      this.logger.warn(
        baseError +
          `unexpected network [${params.networkId}] or chain [${params.chainId}]`,
      );
      return false;
    }
    if (params.sender !== this.configs.addresses.lock) {
      this.logger.warn(
        baseError + `sender [${params.sender}] is not the lock address`,
      );
      return false;
    }
    if (params.ttl !== this.configs.ttl) {
      this.logger.warn(
        baseError +
          `time to live [${params.ttl}] is not the configured one [${this.configs.ttl}]`,
      );
      return false;
    }

    const noncePrefix = `${NONCE_PREFIX}:${transaction.eventId}:`;
    if (
      !params.nonce.startsWith(noncePrefix) ||
      !/^(0|[1-9][0-9]*)$/.test(params.nonce.slice(noncePrefix.length))
    ) {
      this.logger.warn(
        baseError +
          `nonce [${params.nonce}] does not match with the event id [${transaction.eventId}]`,
      );
      return false;
    }

    const unsupported = params.transfers.find(
      (transfer) =>
        transfer.module !== KADENA_NATIVE_MODULE &&
        !this.supportedTokens.includes(transfer.module),
    );
    if (unsupported) {
      this.logger.warn(
        baseError + `token [${unsupported.module}] is not supported`,
      );
      return false;
    }

    if (signingStatus === SigningStatus.UnSigned) {
      if (command.sigs.length !== 0) {
        this.logger.warn(baseError + `unsigned transaction has signature`);
        return false;
      }
    } else {
      if (
        command.sigs.length !== 1 ||
        !KadenaUtils.verifySignature(
          KadenaUtils.getPublicKey(params.sender),
          KadenaUtils.hashCommandBytes(command.cmd),
          command.sigs[0].sig ?? '',
        )
      ) {
        this.logger.warn(
          baseError + `signature of the lock address is missing or invalid`,
        );
        return false;
      }
    }
    return true;
  };

  /**
   * verifies additional conditions for a lock transaction
   * @param transaction the lock transaction
   * @param blockInfo
   * @returns true if the transaction is successful
   */
  verifyLockTransactionExtraConditions = async (
    transaction: KadenaTx,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    blockInfo: BlockInfo,
  ): Promise<boolean> => {
    if (transaction.status !== 'success') {
      this.logger.error(`Lock tx [${transaction.hash}] is not succeed`);
      return false;
    }
    return true;
  };

  /**
   * checks if a transaction is still valid and can be sent to the network
   *  - a successful transaction is valid
   *  - a failed transaction is invalid
   *  - a transaction which is not found is invalid only when its time to
   *    live has ended, since it can never be mined after that
   * @param transaction the transaction
   * @param _signingStatus
   * @returns the validity status of the transaction
   */
  isTxValid = async (
    transaction: PaymentTransaction,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _signingStatus: SigningStatus,
  ): Promise<ValidityStatus> => {
    let params: KadenaPaymentParams;
    try {
      params = this.parseCommand(
        Serializer.deserialize(transaction.txBytes).cmd,
      );
    } catch (error) {
      this.logger.warn(
        `Tx [${transaction.txId}] is invalid: failed to parse command due to error: ${error}`,
      );
      return {
        isValid: false,
        details: { reason: `failed to parse command`, unexpected: false },
      };
    }

    const status = await this.network.getTransactionStatus(transaction.txId);
    if (status === KadenaTxStatus.succeed)
      return { isValid: true, details: undefined };
    if (status === KadenaTxStatus.failed) {
      this.logger.info(
        `Tx [${transaction.txId}] is invalid: tx is failed in blockchain`,
      );
      return {
        isValid: false,
        details: { reason: `tx is failed in blockchain`, unexpected: true },
      };
    }

    const chainTime = await this.network.getChainTime();
    const expiry = params.creationTime + params.ttl + this.configs.expiryMargin;
    if (chainTime > expiry) {
      this.logger.info(
        `Tx [${transaction.txId}] is invalid: time to live has ended (creation time [${params.creationTime}], ttl [${params.ttl}], time of the latest block [${chainTime}])`,
      );
      return {
        isValid: false,
        details: { reason: `time to live has ended`, unexpected: false },
      };
    }
    return { isValid: true, details: undefined };
  };

  /**
   * requests the corresponding signer service to sign the transaction
   * @param transaction the transaction
   * @param _requiredSign the required number of sign
   * @returns the signed transaction
   */
  signTransaction = async (
    transaction: PaymentTransaction,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _requiredSign: number,
  ): Promise<PaymentTransaction> => {
    await this.ensureTokenDecimals();
    const command = Serializer.deserialize(transaction.txBytes);
    const hashBytes = KadenaUtils.hashCommandBytes(command.cmd);
    const signature = (await this.signMediator.sign(hashBytes)).toLowerCase();
    if (
      !KadenaUtils.verifySignature(
        KadenaUtils.getPublicKey(this.configs.addresses.lock),
        hashBytes,
        signature,
      )
    )
      throw new ImpossibleBehavior(
        `Signature of tx [${transaction.txId}] is not valid for the lock address`,
      );
    return new PaymentTransaction(
      transaction.network,
      transaction.txId,
      transaction.eventId,
      Serializer.serialize({
        cmd: command.cmd,
        hash: command.hash,
        sigs: [{ sig: signature }],
      }),
      transaction.txType,
    );
  };

  /**
   * checks if the corresponding signer service is signing the transaction or not
   * @param transaction the transaction
   * @returns true if the signer is still signing it, otherwise false
   */
  isTransactionInSign = async (
    transaction: PaymentTransaction,
  ): Promise<boolean> => {
    const command = Serializer.deserialize(transaction.txBytes);
    return this.signMediator.isInSign(
      KadenaUtils.hashCommandBytes(command.cmd),
    );
  };

  /**
   * submits a transaction to the blockchain
   * @param transaction the transaction
   */
  submitTransaction = async (
    transaction: PaymentTransaction,
  ): Promise<void> => {
    let command: KadenaCommand;
    try {
      command = Serializer.deserialize(transaction.txBytes);
    } catch (error) {
      this.logger.warn(
        `Failed to deserialize tx [${transaction.txId}]: ${error}`,
      );
      return;
    }
    try {
      if (command.sigs.length !== 1) {
        this.logger.warn(
          `Cannot submit transaction [${transaction.txId}]: transaction is not signed`,
        );
        return;
      }
      // check lock still has enough assets
      const txAssets = await this.getTransactionAssets(transaction);
      if (!(await this.hasLockAddressEnoughAssets(txAssets.inputAssets))) {
        this.logger.warn(
          `Cannot submit transaction [${
            transaction.txId
          }]: Locked assets cannot cover transaction assets: ${JsonBigInt.stringify(
            txAssets.inputAssets,
          )}`,
        );
        return;
      }
    } catch (e) {
      this.logger.warn(
        `An error occurred while checking transaction [${transaction.txId}] for submission: ${e}`,
      );
      if (e instanceof Error && e.stack) {
        this.logger.warn(e.stack);
      }
      return;
    }

    try {
      await this.network.submitTransaction(command);
      this.logger.info(
        `${this.CHAIN} Transaction [${transaction.txId}] submitted`,
      );
    } catch (e) {
      this.logger.warn(
        `An error occurred while submitting ${this.CHAIN} transaction [${transaction.txId}]: ${e}`,
      );
      if (e instanceof Error && e.stack) {
        this.logger.warn(e.stack);
      }
    }
  };

  /**
   * checks if a transaction is in mempool (returns false if the tx has enough confirmation)
   * @param _transactionId the transaction id
   * @returns true if the transaction is in mempool
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  isTxInMempool = async (_transactionId: string): Promise<boolean> => {
    // the mempool is not used: a command which is not mined stays valid
    // until the end of its time to live and can be submitted again
    return false;
  };

  /**
   * gets the minimum amount of native token for a transfer
   * @returns the minimum amount
   */
  getMinimumNativeToken = (): bigint => 0n;

  /**
   * converts json representation of the payment transaction to PaymentTransaction
   * @param jsonString the json representation of the payment transaction
   * @returns PaymentTransaction object
   */
  PaymentTransactionFromJson = (jsonString: string): PaymentTransaction => {
    const obj = JSON.parse(jsonString) as PaymentTransactionJsonModel;
    return new PaymentTransaction(
      this.CHAIN,
      obj.txId,
      obj.eventId,
      Uint8Array.from(Buffer.from(obj.txBytes, 'hex')),
      obj.txType as TransactionType,
    );
  };

  /**
   * generates PaymentTransaction object from a raw command
   * @param rawTxJsonString a command (JSON string), or an object with the
   *  command in its `cmd` field
   * @returns PaymentTransaction object
   */
  rawTxToPaymentTransaction = async (
    rawTxJsonString: string,
  ): Promise<PaymentTransaction> => {
    let cmd = rawTxJsonString;
    try {
      const parsed = JSON.parse(rawTxJsonString);
      if (typeof parsed?.cmd === 'string') cmd = parsed.cmd;
    } catch (e) {
      throw new TransactionFormatError(
        `raw transaction is not valid JSON: ${e}`,
      );
    }
    // check that the command is a bridge payment command
    this.parseCommand(cmd);
    const hash = KadenaUtils.hashCommand(cmd);
    const tx = new PaymentTransaction(
      this.CHAIN,
      hash,
      '',
      Serializer.serialize({ cmd: cmd, hash: hash, sigs: [] }),
      TransactionType.manual,
    );
    this.logger.info(`Parsed ${this.CHAIN} transaction [${hash}] successfully`);
    return tx;
  };

  /**
   * serializes the transaction of this chain into string
   */
  protected serializeTx = (tx: KadenaTx): string => JSON.stringify(tx);

  /**
   * gets the amount of each asset in the given address (wrapped values)
   * @param address
   * @param tokenIds if provided, only the balance of these tokens is fetched
   * @returns an object containing the amount of each asset
   */
  getAddressAssets = async (
    address: string,
    tokenIds?: string[],
  ): Promise<AssetBalance> => {
    if (address === '') {
      this.logger.debug(`returning empty assets for empty address`);
      return { nativeToken: 0n, tokens: [] };
    }
    const nativeTokenBalance =
      await this.network.getAddressBalanceForNativeToken(address);
    const targetAssets =
      tokenIds === undefined
        ? this.supportedTokens
        : this.supportedTokens.filter((id) => tokenIds.includes(id));
    const tokens: Array<TokenInfo> = await Promise.all(
      targetAssets.map(async (tokenId) => ({
        id: tokenId,
        value: await this.network.getAddressBalanceForToken(address, tokenId),
      })),
    );
    return ChainUtils.wrapAssetBalance(
      { nativeToken: nativeTokenBalance, tokens: tokens },
      this.tokenMap,
      this.NATIVE_TOKEN_ID,
      this.CHAIN,
    );
  };

  /**
   * verifies consistency within the PaymentTransaction object
   * @param transaction the PaymentTransaction
   * @returns true if the transaction is verified
   */
  verifyPaymentTransaction = async (
    transaction: PaymentTransaction,
  ): Promise<boolean> => {
    const baseError = `Tx [${transaction.txId}] is not verified: `;
    let command: KadenaCommand;
    try {
      command = Serializer.deserialize(transaction.txBytes);
    } catch (error) {
      this.logger.warn(baseError + `failed to deserialize tx: ${error}`);
      return false;
    }
    const hash = KadenaUtils.hashCommand(command.cmd);
    if (transaction.txId !== hash || command.hash !== hash) {
      this.logger.warn(
        baseError +
          `Transaction id is inconsistent (expected [${hash}] found [${transaction.txId}] and [${command.hash}])`,
      );
      return false;
    }
    return true;
  };

  /**
   * returns the nonce of a bridge command
   * @param eventId
   * @param index index of the command among the commands generated together
   */
  protected getNonce = (eventId: string, index: number): string =>
    `${NONCE_PREFIX}:${eventId}:${index}`;

  /**
   * returns decimals of a token module on Kadena
   * @param module `coin` or fully qualified name of a supported token module
   */
  protected getDecimals = (module: string): number => {
    if (module === KADENA_NATIVE_MODULE) return KADENA_NATIVE_DECIMALS;
    const tokens = this.tokenMap.search(this.CHAIN, { tokenId: module });
    if (module === KDA || tokens.length !== 1)
      throw new AssetNotSupportedError(`Asset id [${module}] is not supported`);
    return tokens[0][this.CHAIN].decimals;
  };

  /**
   * parses a bridge payment command
   *  throws TransactionFormatError if it is not in the fixed form
   * @param cmd
   */
  protected parseCommand = (cmd: string): KadenaPaymentParams => {
    try {
      return KadenaUtils.parsePaymentCommand(cmd, this.getDecimals);
    } catch (e) {
      if (e instanceof AssetNotSupportedError)
        throw new TransactionFormatError(`${e.message}`);
      throw e;
    }
  };

  /**
   * converts a single payment (wrapped values) to transfers
   * @param payment
   */
  protected paymentToTransfers = (
    payment: SinglePayment,
  ): Array<KadenaTransfer> => {
    if (!KadenaUtils.isValidAddress(payment.address))
      throw new TransactionFormatError(
        `Address [${payment.address}] is not a single-key account`,
      );
    // the bridge wallet cannot pay itself: the transfer would fail on chain
    // and cost gas on every try, so it is never built
    if (payment.address === this.configs.addresses.lock)
      throw new TransactionFormatError(
        `Address [${payment.address}] is the lock address and cannot be paid`,
      );
    const transfers: Array<KadenaTransfer> = [];
    if (payment.assets.nativeToken > 0n)
      transfers.push({
        module: KADENA_NATIVE_MODULE,
        amount: this.tokenMap.unwrapAmount(
          this.NATIVE_TOKEN_ID,
          payment.assets.nativeToken,
          this.CHAIN,
        ).amount,
        decimals: KADENA_NATIVE_DECIMALS,
      });
    payment.assets.tokens.forEach((token) => {
      if (!this.supportedTokens.includes(token.id))
        throw new AssetNotSupportedError(
          `Asset id [${token.id}] is not supported`,
        );
      if (token.value > 0n)
        transfers.push({
          module: token.id,
          amount: this.tokenMap.unwrapAmount(token.id, token.value, this.CHAIN)
            .amount,
          decimals: this.getDecimals(token.id),
        });
    });
    if (transfers.length === 0)
      throw new TransactionFormatError(
        `Payment to [${payment.address}] transfers nothing`,
      );
    return transfers;
  };

  /**
   * converts transfers to an asset balance (unwrapped values)
   * @param transfers
   */
  protected transfersToAssets = (
    transfers: Array<KadenaTransfer>,
  ): AssetBalance => {
    const assets: AssetBalance = { nativeToken: 0n, tokens: [] };
    transfers.forEach((transfer) => {
      if (transfer.module === KADENA_NATIVE_MODULE)
        assets.nativeToken += transfer.amount;
      else assets.tokens.push({ id: transfer.module, value: transfer.amount });
    });
    return assets;
  };

  /**
   * returns the maximum fee of a bridge command (wrapped value)
   */
  protected getWrappedCommandFee = (): bigint =>
    this.tokenMap.wrapAmount(
      this.NATIVE_TOKEN_ID,
      this.configs.gasLimit * this.configs.gasPrice,
      this.CHAIN,
    ).amount;

  /**
   * returns the assets spent by a bridge command: its transfers and its
   * maximum fee (wrapped values)
   * @param cmd
   */
  protected getCommandAssets = (cmd: string): AssetBalance => {
    const params = this.parseCommand(cmd);
    const assets = this.transfersToAssets(params.transfers);
    assets.nativeToken += params.gasLimit * params.gasPrice;
    return ChainUtils.wrapAssetBalance(
      assets,
      this.tokenMap,
      this.NATIVE_TOKEN_ID,
      this.CHAIN,
    );
  };
}

export default KadenaChain;
