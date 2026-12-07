import { DefaultLogger } from '@rosen-bridge/abstract-logger';
import { FailoverStrategy, NetworkConnectorManager } from '@rosen-bridge/abstract-scanner';
import type { TokenMap } from '@rosen-bridge/extended-tokens';
import type { DataSource } from '@rosen-bridge/extended-typeorm';
import { KadenaChainwebObservationExtractor } from '@rosen-bridge/kadena-observation-extractor';
import {
  KadenaChainwebNetwork,
  KadenaChainwebScanner,
  type KadenaChainwebTransaction,
} from '@rosen-bridge/kadena-scanner';

import { configs } from '../configs';

const logger = DefaultLogger.getInstance().child(import.meta.url);

/**
 * Creates and configures a Kadena network connector manager.
 * Every connection is a Chainweb node; the scanner follows one chain of
 * the network, the chain that holds the bridge wallet.
 *
 * @returns Configured Kadena network connector manager
 */
export const createKadenaNetworkConnectorManager = () => {
  const networkConnectorManager = new NetworkConnectorManager<KadenaChainwebTransaction>(
    new FailoverStrategy(),
    logger.child('chainwebNetworkConnectorManager'),
  );
  configs.chains.kadena.chainweb.connections.forEach((chainweb) => {
    if (chainweb.url && chainweb.timeout) {
      networkConnectorManager.addConnector(
        new KadenaChainwebNetwork(chainweb.url, chainweb.chainId ?? 2, chainweb.timeout * 1000),
      );
    }
  });

  return networkConnectorManager;
};

/**
 * Creates and configures a Kadena scanner instance.
 *
 * @param dataSource - TypeORM DataSource for DB connection
 * @param tokenMap
 * @returns Configured and ready-to-use KadenaChainwebScanner instance
 * @throws Error if observation extractor creation or registration fails;
 *  the scanner is not returned without its extractor
 */
export const getKadenaScanner = async (dataSource: DataSource, tokenMap: TokenMap) => {
  logger.info('Starting Kadena scanner initialization...');

  const kadenaScanner = new KadenaChainwebScanner({
    dataSource,
    initialHeight: configs.chains.kadena.initialHeight ?? 1,
    network: createKadenaNetworkConnectorManager(),
    blockRetrieveGap: configs.chains.kadena.blockRetrieveGap,
    blockCleanupConfig: { active: configs.chains.kadena.blockCleanupActive === true },
    logger: logger.child('kadenaChainwebScanner'),
  });

  // A scanner without its observation extractor reads blocks and reports
  // itself healthy while no deposit is ever seen. So a failure here is not
  // only logged: it stops the initialization.
  try {
    logger.debug('Creating Kadena observation extractor...');
    const observationExtractor = new KadenaChainwebObservationExtractor(
      configs.contracts.kadena.addresses.lock,
      dataSource,
      tokenMap,
      logger.child('kadenaChainwebObservationExtractor'),
    );

    logger.debug('Registering observation extractor with scanner...');
    await kadenaScanner.registerExtractor(observationExtractor);
    logger.info('Kadena observation extractor registered successfully');
  } catch (error) {
    logger.error(
      `Failed to create or register Kadena observation extractor: ${error instanceof Error ? error.message : error}`,
    );
    if (error instanceof Error && error.stack) {
      logger.debug(error.stack);
    }
    throw error;
  }
  logger.info('Kadena scanner initialization completed successfully');
  return kadenaScanner;
};
