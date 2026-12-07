import AbstractRosenDataExtractor from '../abstract/abstractRosenDataExtractor';
import { RosenData } from '../abstract/types';
import { KADENA_CHAIN, KADENA_NATIVE_TOKEN } from '../const';
import { KadenaChainwebTransaction } from './types';
import {
  getExecPayload,
  KADENA_NATIVE_MODULE,
  parseLockCode,
  parseRosenData,
  parseTransferEvent,
  ROSEN_DATA_KEY,
  toSmallestUnit,
  TRANSFER_EVENT,
} from './utils';

export class KadenaChainwebRosenExtractor extends AbstractRosenDataExtractor<KadenaChainwebTransaction> {
  readonly chain = KADENA_CHAIN;

  /**
   * extracts RosenData from given lock transaction in Chainweb format
   *  a valid lock transaction:
   *    1. is successful
   *    2. is an exec command with valid rosen data under the `rosen` key
   *       of its data
   *    3. has a code which is exactly one `transfer` or `transfer-create`
   *       call to the lock address (a transfer event alone does not prove
   *       that funds moved, see `parseLockCode`)
   *    4. has exactly one transfer event to the lock address, with the
   *       module, sender, receiver and amount written in the code
   *    5. transfers a supported token from the pinned version of its module
   *       (KDA can omit the pin)
   *    6. transfers an amount exactly representable in bridge units
   * @param transaction the lock transaction in Chainweb format
   */
  extractData = (
    transaction: KadenaChainwebTransaction,
  ): RosenData | undefined => {
    const baseError = `No rosen data found for tx [${transaction.hash}]`;
    try {
      if (transaction.status !== 'success') {
        this.logger.debug(baseError + `: transaction is not successful`);
        return undefined;
      }

      const payload = getExecPayload(transaction.cmd);
      if (!payload) {
        this.logger.debug(baseError + `: not an exec command with data`);
        return undefined;
      }
      const data = payload.data;
      const rosenData = parseRosenData(data[ROSEN_DATA_KEY]);
      if (!rosenData) {
        this.logger.debug(baseError + `: missing or invalid rosen data`);
        return undefined;
      }

      const lockTransfers = [];
      for (const event of transaction.events) {
        if (event.name !== TRANSFER_EVENT) continue;
        const transfer = parseTransferEvent(event);
        if (!transfer) {
          this.logger.debug(baseError + `: malformed transfer event`);
          return undefined;
        }
        if (transfer.receiver === this.lockAddress)
          lockTransfers.push(transfer);
      }
      if (lockTransfers.length !== 1 || !lockTransfers[0]) {
        this.logger.debug(
          baseError +
            `: expected exactly one transfer to the lock address but found [${lockTransfers.length}]`,
        );
        return undefined;
      }
      const transfer = lockTransfers[0];
      if (transfer.sender === '') {
        this.logger.debug(baseError + `: transfer has no sender`);
        return undefined;
      }

      const coded = parseLockCode(payload.code);
      if (
        !coded ||
        coded.module !== transfer.module ||
        coded.sender !== transfer.sender ||
        coded.receiver !== transfer.receiver
      ) {
        this.logger.debug(
          baseError +
            `: the code is not a single transfer matching the transfer event`,
        );
        return undefined;
      }

      const sourceTokenId =
        transfer.module === KADENA_NATIVE_MODULE
          ? KADENA_NATIVE_TOKEN
          : transfer.module;
      const tokens = this.tokens.search(KADENA_CHAIN, {
        tokenId: sourceTokenId,
      });
      if (tokens.length !== 1) {
        this.logger.debug(
          baseError +
            `: token [${sourceTokenId}] is not supported on chain: [${KADENA_CHAIN}].`,
        );
        return undefined;
      }
      const token = tokens[0];
      if (!Object.hasOwn(token, rosenData.toChain)) {
        this.logger.debug(
          baseError +
            `: token [${sourceTokenId}] is not supported on chain: [${rosenData.toChain}].`,
        );
        return undefined;
      }

      // The code rule is only as good as the module behind it: a module
      // whose transfer emits the event without moving a balance would pass.
      // So a token other than KDA is read only with the hash of the reviewed
      // version of its module pinned in the token map, and only while the
      // module on chain is that version. `coin` changes only with the chain
      // itself; a pin on it is checked when one is given.
      const pinnedHash = token[KADENA_CHAIN].extra?.moduleHash;
      if (
        transfer.module !== KADENA_NATIVE_MODULE &&
        (typeof pinnedHash !== 'string' || pinnedHash === '')
      ) {
        this.logger.debug(
          baseError +
            `: token [${sourceTokenId}] has no pinned module hash in the token map`,
        );
        return undefined;
      }
      if (pinnedHash !== undefined && pinnedHash !== transfer.moduleHash) {
        this.logger.debug(
          baseError +
            `: token [${sourceTokenId}] is not the pinned version of its module`,
        );
        return undefined;
      }

      const sourceDecimals = token[KADENA_CHAIN].decimals;
      const amount = toSmallestUnit(transfer.amount, sourceDecimals);
      if (amount !== toSmallestUnit(coded.amount, sourceDecimals)) {
        this.logger.debug(
          baseError +
            `: the amount in the code differs from the transfer event`,
        );
        return undefined;
      }
      if (amount <= 0n) {
        this.logger.debug(baseError + `: transfer amount is zero`);
        return undefined;
      }

      const bridgeDecimals = this.tokens.getSignificantDecimals(sourceTokenId);
      if (
        bridgeDecimals === undefined ||
        !Number.isInteger(bridgeDecimals) ||
        bridgeDecimals < 0 ||
        bridgeDecimals > sourceDecimals
      ) {
        this.logger.debug(baseError + `: invalid bridge token precision`);
        return undefined;
      }
      const unitsPerBridgeUnit = 10n ** BigInt(sourceDecimals - bridgeDecimals);
      if (amount % unitsPerBridgeUnit !== 0n) {
        this.logger.debug(
          baseError + `: transfer amount is not representable in bridge units`,
        );
        return undefined;
      }

      return {
        toChain: rosenData.toChain,
        toAddress: rosenData.toAddress,
        bridgeFee: rosenData.bridgeFee,
        networkFee: rosenData.networkFee,
        fromAddress: transfer.sender,
        sourceChainTokenId: sourceTokenId,
        amount: amount.toString(),
        targetChainTokenId: this.tokens.getID(token, rosenData.toChain),
        sourceTxId: transaction.hash,
        rawData: JSON.stringify(data[ROSEN_DATA_KEY]),
      };
    } catch (e) {
      this.logger.debug(
        `An error occurred while getting Kadena rosen data from Chainweb: ${e}`,
      );
      if (e instanceof Error && e.stack) {
        this.logger.debug(e.stack);
      }
      return undefined;
    }
  };
}
