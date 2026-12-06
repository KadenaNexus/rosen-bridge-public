import { Kadena as KadenaIcon } from '@rosen-bridge/icons';
import { Network, type NetworkConfig } from '@rosen-network/base/dist/network';
import { NETWORKS } from '@rosen-ui/constants';

import type { generateLockTx, getBalance, submitTransaction } from './utils';

type KadenaNetworkConfig = NetworkConfig & {
  generateLockTx: ReturnType<typeof generateLockTx>;
  getBalance: typeof getBalance;
  submitTransaction: typeof submitTransaction;
};

export class KadenaNetwork extends Network<KadenaNetworkConfig> {
  public label = NETWORKS.kadena.label;

  public logo = KadenaIcon;

  public name = NETWORKS.kadena.key;

  public generateLockTx: KadenaNetworkConfig['generateLockTx'] = (...args) => {
    return this.config.generateLockTx(...args);
  };

  public getBalance: KadenaNetworkConfig['getBalance'] = (...args) => {
    return this.config.getBalance(...args);
  };

  public submitTransaction: KadenaNetworkConfig['submitTransaction'] = (...args) => {
    return this.config.submitTransaction(...args);
  };
}
