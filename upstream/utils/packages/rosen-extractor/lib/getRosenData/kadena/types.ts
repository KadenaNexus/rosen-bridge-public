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

// Transaction type of the Chainweb node api (same as in the Kadena scanner)
export interface KadenaChainwebTransaction {
  hash: string;
  cmd: string;
  sigs: Array<{ sig?: string }>;
  status: 'success' | 'failure';
  gas: number;
  txId: number | null;
  events: Array<KadenaEvent>;
}

/**
 * the transaction format of the Kadena chain in Rosen (KadenaTx)
 *  it is the same as the format of the Chainweb node api: every number of
 *  a result is already kept as text, so it can be serialized with plain JSON
 */
export type KadenaTx = KadenaChainwebTransaction;

export interface KadenaTransfer {
  /** fully qualified name of the token module (`coin` for the native token) */
  module: string;
  sender: string;
  receiver: string;
  /** amount in plain decimal notation */
  amount: string;
  /** hash of the module version which emitted the event (events only) */
  moduleHash?: string;
}
