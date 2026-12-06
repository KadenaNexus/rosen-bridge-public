import { GeneralScanner, ScannerConfig } from '@rosen-bridge/abstract-scanner';

import { KadenaChainwebTransaction } from '../types';

export class KadenaChainwebScanner extends GeneralScanner<KadenaChainwebTransaction> {
  constructor(config: ScannerConfig<KadenaChainwebTransaction>) {
    super(
      'kadena',
      config.dataSource,
      config.initialHeight,
      config.network,
      config.blockRetrieveGap,
      config.blockCleanupConfig,
      config.logger,
      config.suffix,
      config.heightGap,
    );
  }
}
