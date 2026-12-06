export interface ChainwebCutHash {
  height: number;
  hash: string;
}

export interface ChainwebCut {
  hashes: Record<string, ChainwebCutHash>;
}

export interface ChainwebBlockHeader {
  hash: string;
  parent: string;
  height: number;
  /** microseconds since epoch */
  creationTime: number;
  payloadHash: string;
}

export interface ChainwebPayloadWithOutputs {
  /** list of [transaction, output], both base64url-encoded JSON */
  transactions: Array<[string, string]>;
}

export interface ChainwebPage<T> {
  items: Array<T>;
}

/**
 * result of a command, parsed with exact numbers
 */
export interface ChainwebCommandResult {
  reqKey: string;
  result: {
    status: 'success' | 'failure';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data?: any;
    error?: { message?: string; type?: string };
  };
  metaData?: { blockHeight?: unknown; blockHash?: string } | null;
}
