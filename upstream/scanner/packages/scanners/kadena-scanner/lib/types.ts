/**
 * a number in a transaction result, kept as text so that no precision is lost
 *  - `decimal`: a decimal in plain notation (no exponent, no trailing zeros)
 *  - `int`: an integer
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

export interface KadenaChainwebTransaction {
  /** transaction hash (request key) */
  hash: string;
  /** the signed command, exactly as it was submitted (a JSON string) */
  cmd: string;
  sigs: Array<KadenaSignature>;
  status: 'success' | 'failure';
  gas: number;
  /** null for failed transactions */
  txId: number | null;
  /** a failed transaction still has the event of its gas payment */
  events: Array<KadenaEvent>;
}

export interface ChainwebCutHash {
  height: number;
  hash: string;
}

export interface ChainwebCut {
  hashes: Record<string, ChainwebCutHash>;
  height: number;
  instance: string;
}

export interface ChainwebBlockHeader {
  hash: string;
  parent: string;
  height: number;
  /** microseconds since epoch */
  creationTime: number;
  payloadHash: string;
  chainId: number;
}

export interface ChainwebPayloadWithOutputs {
  /** list of [transaction, output], both base64url-encoded JSON */
  transactions: Array<[string, string]>;
  payloadHash: string;
}

export interface ChainwebBlock {
  header: ChainwebBlockHeader;
  payloadWithOutputs: ChainwebPayloadWithOutputs;
}

export interface ChainwebPage<T> {
  limit: number;
  items: Array<T>;
  next: string | null;
}
