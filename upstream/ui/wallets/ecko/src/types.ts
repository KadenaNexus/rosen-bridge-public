import type { WalletConfig } from '@rosen-ui/wallet-api';

export type EckoWalletConfig = WalletConfig & {
  /**
   * the Kadena network the wallet must be on. Leave it out for mainnet
   */
  networkId?: string;
  /**
   * the chain that holds the bridge wallet. Leave it out for chain 2
   */
  chainId?: string;
};

export interface EckoAccount {
  account: string;
  publicKey: string;
}

/**
 * the object eckoWALLET adds to the page
 * Every answer has a `status` of `success` or `fail`. The rest of an
 * answer is read defensively, because it differs between wallet versions.
 */
export interface EckoProvider {
  isKadena?: boolean;
  request(args: { method: string; networkId?: string; data?: unknown }): Promise<unknown>;
}

/**
 * global type augmentation for the wallet
 */
declare global {
  interface Window {
    kadena?: EckoProvider;
  }
}
