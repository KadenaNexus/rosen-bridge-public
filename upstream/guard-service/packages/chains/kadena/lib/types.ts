import { ChainConfigs } from '@rosen-chains/abstract-chain';

export interface KadenaConfigs extends ChainConfigs {
  /** network id of the Chainweb network, e.g. mainnet01 */
  networkId: string;
  /** the Kadena chain which holds the bridge wallet, e.g. '2' */
  chainId: string;
  /** gas limit of every bridge command (unused gas is refunded by the chain) */
  gasLimit: bigint;
  /** price of a gas unit in the smallest unit of KDA (10^-12 KDA) */
  gasPrice: bigint;
  /** time to live of every bridge command in seconds */
  ttl: number;
  /**
   * maximum accepted distance in seconds between the creation time of
   * a new command and the time of the latest block
   */
  creationTimeTolerance: number;
  /**
   * seconds to wait after the end of the time to live of a command before
   * it is considered expired
   */
  expiryMargin: number;
}

/**
 * a number in a transaction result, kept as text so that no precision is lost
 */
export type KadenaPactNumber = { decimal: string } | { int: string };

export type KadenaPactValue =
  | string
  | boolean
  | null
  | KadenaPactNumber
  | Array<KadenaPactValue>
  | { [key: string]: KadenaPactValue };

export interface KadenaEvent {
  name: string;
  module: {
    namespace: string | null;
    name: string;
  };
  moduleHash: string;
  params: Array<KadenaPactValue>;
}

export interface KadenaSignature {
  sig?: string;
}

/**
 * a mined transaction with its result (the transaction type of the chain)
 */
export interface KadenaTx {
  hash: string;
  cmd: string;
  sigs: Array<KadenaSignature>;
  status: 'success' | 'failure';
  gas: number;
  txId: number | null;
  events: Array<KadenaEvent>;
}

/**
 * a command as it is submitted to a node
 */
export interface KadenaCommand {
  /** the command, a JSON string. Its hash is the transaction id */
  cmd: string;
  /** base64url of blake2b-256 of `cmd` */
  hash: string;
  sigs: Array<KadenaSignature>;
}

export interface KadenaTransfer {
  /** fully qualified name of the token module (`coin` for the native token) */
  module: string;
  /** amount in the smallest unit of the token */
  amount: bigint;
  /** decimals of the token */
  decimals: number;
}

export interface KadenaPaymentParams {
  networkId: string;
  chainId: string;
  /** the account which pays the transfers and the gas */
  sender: string;
  receiver: string;
  transfers: Array<KadenaTransfer>;
  gasLimit: bigint;
  /** price of a gas unit in the smallest unit of KDA */
  gasPrice: bigint;
  ttl: number;
  /** seconds since epoch */
  creationTime: number;
  nonce: string;
}

export enum KadenaTxStatus {
  succeed = 'succeed',
  failed = 'failed',
  notFound = 'not-found',
}
