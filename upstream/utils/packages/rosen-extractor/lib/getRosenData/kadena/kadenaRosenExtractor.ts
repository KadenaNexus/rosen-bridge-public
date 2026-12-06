import { AbstractLogger } from '@rosen-bridge/abstract-logger';
import { TokenMap } from '@rosen-bridge/tokens';

import AbstractRosenDataExtractor from '../abstract/abstractRosenDataExtractor';
import { RosenData } from '../abstract/types';
import { KADENA_CHAIN } from '../const';
import { KadenaChainwebRosenExtractor } from './kadenaChainwebRosenExtractor';
import { KadenaTx } from './types';

export class KadenaRosenExtractor extends AbstractRosenDataExtractor<string> {
  readonly chain = KADENA_CHAIN;
  protected chainwebExtractor: KadenaChainwebRosenExtractor;

  constructor(
    lockAddress: string,
    tokens: TokenMap,
    logger?: AbstractLogger,
    storeRawData = true,
  ) {
    super(lockAddress, tokens, logger, storeRawData);
    this.chainwebExtractor = new KadenaChainwebRosenExtractor(
      lockAddress,
      tokens,
      logger,
      storeRawData,
    );
  }

  /**
   * extracts RosenData from given lock transaction in KadenaTx format
   * @param serializedTransaction stringified transaction in KadenaTx format
   */
  extractData = (serializedTransaction: string): RosenData | undefined => {
    let transaction: KadenaTx;
    try {
      transaction = JSON.parse(serializedTransaction);
    } catch (e) {
      throw new Error(
        `Failed to parse transaction json to KadenaTx format while extracting rosen data: ${e}`,
      );
    }
    if (
      typeof transaction?.hash !== 'string' ||
      typeof transaction.cmd !== 'string' ||
      !Array.isArray(transaction.events)
    ) {
      this.logger.debug(
        `No rosen data found: transaction is not in KadenaTx format`,
      );
      return undefined;
    }
    return this.chainwebExtractor.extractData(transaction);
  };
}
