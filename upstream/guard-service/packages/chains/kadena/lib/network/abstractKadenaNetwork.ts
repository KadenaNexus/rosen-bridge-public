import { AbstractChainNetwork } from '@rosen-chains/abstract-chain';

import { KadenaCommand, KadenaTx, KadenaTxStatus } from '../types';

abstract class AbstractKadenaNetwork extends AbstractChainNetwork<KadenaTx> {
  /**
   * submits a command
   * @param transaction the signed command
   */
  abstract submitTransaction: (transaction: KadenaCommand) => Promise<void>;

  /**
   * gets the KDA balance of an address in the smallest unit
   *  (0 if the account does not exist)
   * @param address
   */
  abstract getAddressBalanceForNativeToken: (
    address: string,
  ) => Promise<bigint>;

  /**
   * gets the balance of a token for an address in the smallest unit
   *  (0 if the account does not exist)
   * @param address
   * @param tokenId fully qualified name of the token module
   */
  abstract getAddressBalanceForToken: (
    address: string,
    tokenId: string,
  ) => Promise<bigint>;

  /**
   * gets the status of a transaction on the canonical chain
   * @param hash transaction id
   */
  abstract getTransactionStatus: (hash: string) => Promise<KadenaTxStatus>;

  /**
   * gets the time of the latest block in seconds since epoch
   *  a command can be mined only while this time is between its creation
   *  time and the end of its time to live
   */
  abstract getChainTime: () => Promise<number>;
}

export default AbstractKadenaNetwork;
