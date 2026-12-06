import { KadenaChainwebAssetHealthCheckParam } from '../../lib/kadena/chainweb';

export class TestKadenaChainwebAssetHealthCheck extends KadenaChainwebAssetHealthCheckParam {
  /**
   * @returns protected token amount
   */
  getTokenAmount = () => {
    return this.tokenAmount;
  };
}
