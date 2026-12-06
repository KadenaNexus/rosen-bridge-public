import { blake2b } from '@noble/hashes/blake2b';

import type { AbstractLogger } from '@rosen-bridge/abstract-logger';
import type { RosenChainToken, TokenMap } from '@rosen-bridge/tokens';
import { Axios } from '@rosen-clients/rate-limited-axios';
import { NETWORKS } from '@rosen-ui/constants';

import { AbstractDataAdapter } from './abstracts';
import { KADENA_NATIVE_MODULE } from './constants';
import type {
  ChainAssetBalance,
  KadenaChainwebDataAdapterAuthParams,
  KadenaLocalResponse,
} from './types';

// a module name, with or without a namespace
const MODULE_REGEX = /^(?:[A-Za-z_][A-Za-z0-9_-]*\.)?[A-Za-z_][A-Za-z0-9_-]*$/;
// a non-negative decimal as Pact prints it
const AMOUNT_REGEX = /^[0-9]+(\.[0-9]+)?$/;

export class KadenaChainwebDataAdapter extends AbstractDataAdapter {
  chain = NETWORKS.kadena.key;
  protected client: Axios;
  protected networkId: string;
  protected chainId: string;

  /**
   * @param addresses accounts to track
   * @param tokenMap
   * @param authParams `url` is the base of a Chainweb node up to the network,
   *  e.g. `https://<host>/chainweb/0.0/mainnet01`. `chainId` is the chain
   *  that holds the bridge wallet
   * @param logger
   */
  constructor(
    protected addresses: string[],
    protected tokenMap: TokenMap,
    protected authParams: KadenaChainwebDataAdapterAuthParams,
    logger?: AbstractLogger,
  ) {
    super(addresses, tokenMap, logger);
    this.networkId = authParams.networkId ?? 'mainnet01';
    this.chainId = authParams.chainId ?? '2';
    this.client = new Axios({
      baseURL: `${authParams.url.replace(/\/+$/, '')}/chain/${this.chainId}/pact/api/v1`,
    });
  }

  /**
   * returns the Pact module of a token of the token map
   * @param tokenId
   */
  protected getModule = (tokenId: string): string => {
    const module = tokenId === NETWORKS.kadena.nativeToken ? KADENA_NATIVE_MODULE : tokenId;
    if (!MODULE_REGEX.test(module)) throw Error(`Token id [${tokenId}] is not a Pact module name`);
    return module;
  };

  /**
   * runs read-only Pact code on the node and returns its result
   * Nothing is signed or sent: the node only evaluates the code.
   * @param code
   */
  protected read = async (code: string): Promise<unknown> => {
    const cmd = JSON.stringify({
      networkId: this.networkId,
      payload: { exec: { code: code, data: {} } },
      signers: [],
      meta: {
        chainId: this.chainId,
        sender: '',
        gasLimit: 150000,
        gasPrice: 0.00000001,
        ttl: 600,
        creationTime: Math.floor(Date.now() / 1000) - 60,
      },
      nonce: `rosen:asset-data-adapter:${Date.now()}`,
    });
    const hash = Buffer.from(blake2b(new TextEncoder().encode(cmd), { dkLen: 32 })).toString(
      'base64url',
    );
    const response = await this.client.post<KadenaLocalResponse>(
      '/local?preflight=false&signatureVerification=false',
      { cmd: cmd, hash: hash, sigs: [] },
    );
    if (response.data.result?.status !== 'success')
      throw Error(
        `Kadena node failed to run the read: ${response.data.result?.error?.message ?? 'no reason given'}`,
      );
    return response.data.result.data;
  };

  /**
   * converts an amount printed by Pact to the smallest unit of a token
   * Amounts are asked for as text, so no digit is lost in a JSON number.
   * @param amount
   * @param decimals
   */
  protected toRawAmount = (amount: unknown, decimals: number): bigint => {
    if (typeof amount !== 'string' || !AMOUNT_REGEX.test(amount))
      throw Error(`Kadena node returned an unexpected amount [${JSON.stringify(amount)}]`);
    const [integer, fraction = ''] = amount.split('.');
    const significant = fraction.replace(/0+$/, '');
    if (significant.length > decimals)
      throw Error(`Amount [${amount}] has more than [${decimals}] decimal places`);
    return BigInt(integer + significant.padEnd(decimals, '0'));
  };

  /**
   * Fetches raw chain assets for a given address.
   * The balances of all supported tokens are read in one call. An account
   * that does not exist in a token has no balance in it.
   *
   * @param {string} address - target blockchain address
   * @returns {Promise<ChainAssetBalance[]>} list of asset balances for the address
   */
  getAddressAssets = async (address: string): Promise<ChainAssetBalance[]> => {
    const tokens = this.tokenMap.getTokens(this.chain, this.chain);
    if (!tokens.length) return [];

    const account = JSON.stringify(address);
    // a missing account makes get-balance fail, which reads as -1.0
    const code = `[${tokens
      .map(
        (token) =>
          `(format "{}" [(try -1.0 (${this.getModule(token.tokenId)}.get-balance ${account}))])`,
      )
      .join(' ')}]`;

    const balances = await this.read(code);
    if (!Array.isArray(balances) || balances.length !== tokens.length)
      throw Error(`Kadena node returned unexpected balances for address [${address}]`);

    return tokens.map((token, index) => ({
      assetId: token.tokenId,
      balance:
        typeof balances[index] === 'string' && balances[index].startsWith('-')
          ? 0n
          : this.toRawAmount(balances[index], token.decimals),
    }));
  };

  /**
   * Returns the raw total supply of a wrapped token on the current chain.
   * The wrapped token contract of the bridge has a `total-supply` function;
   * a module without it is not a wrapped token of the bridge.
   *
   * @param token - wrapped token info
   * @returns The raw total supply as a bigint (not normalized).
   */
  getRawTotalSupply = async (token: RosenChainToken): Promise<bigint> => {
    const module = this.getModule(token.tokenId);
    try {
      const supply = await this.read(`(format "{}" [(${module}.total-supply)])`);
      const total = this.toRawAmount(supply, token.decimals);
      this.logger.debug(`Total supply of token [${token.tokenId}] is [${total}]`);
      return total;
    } catch (error) {
      throw Error(
        `Total supply of token [${token.tokenId}] is not calculable: ${error instanceof Error ? error.message : error}`,
      );
    }
  };
}
