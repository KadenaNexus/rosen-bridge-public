import { AbstractLogger } from '@rosen-bridge/abstract-logger';
import { AbstractObservationExtractor } from '@rosen-bridge/abstract-observation-extractor';
import { DataSource } from '@rosen-bridge/extended-typeorm';
import { KadenaChainwebTransaction } from '@rosen-bridge/kadena-scanner';
import { KadenaChainwebRosenExtractor } from '@rosen-bridge/rosen-extractor';
import { TokenMap } from '@rosen-bridge/tokens';

export class KadenaChainwebObservationExtractor extends AbstractObservationExtractor<KadenaChainwebTransaction> {
  readonly FROM_CHAIN = 'kadena';

  constructor(
    lockAddress: string,
    dataSource: DataSource,
    tokens: TokenMap,
    logger?: AbstractLogger,
    storeRawData = true,
  ) {
    super(
      dataSource,
      tokens,
      new KadenaChainwebRosenExtractor(
        lockAddress,
        tokens,
        logger?.child('kadenaChainwebRosenExtractor'),
        storeRawData,
      ),
      logger,
    );
  }

  /**
   * gets Id for current extractor
   */
  getId = () => 'kadena-observation-extractor';

  /**
   * gets transaction id from TransactionType
   */
  getTxId = (tx: KadenaChainwebTransaction) => tx.hash;
}
