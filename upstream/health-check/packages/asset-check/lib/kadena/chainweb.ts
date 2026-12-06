import { blake2b } from '@noble/hashes/blake2b';
import { BigNumber } from 'bignumber.js';

import { JsonBigIntFactory } from '@rosen-bridge/json-bigint';
import axios, { Axios } from '@rosen-clients/rate-limited-axios';

import { AbstractAssetHealthCheckParam } from '../abstract';
import { KADENA_NATIVE_ASSET } from '../constants';
import { ChainwebLocalResult } from './types';

const KADENA_NATIVE_MODULE = 'coin';
const ADDRESS_REGEX = /^k:[0-9a-f]{64}$/;
const MODULE_REGEX = /^[A-Za-z_][A-Za-z0-9_-]*(\.[A-Za-z_][A-Za-z0-9_-]*)?$/;
const MISSING_ROW_ERROR = 'No value found in table';

/**
 * a JSON parser that keeps every number exact (as BigNumber), since balances
 * are returned as JSON numbers with up to 12 decimals
 */
const ExactJson = JsonBigIntFactory({ alwaysParseAsBig: true });

export class KadenaChainwebAssetHealthCheckParam extends AbstractAssetHealthCheckParam {
  protected client: Axios;
  protected networkId: string;
  protected chainId: string;
  protected module: string;

  /**
   * @param assetId `kda` or fully qualified name of the token module
   * @param assetName
   * @param address a single-key account (`k:` + public key)
   * @param warnThreshold in the smallest unit of the asset
   * @param criticalThreshold in the smallest unit of the asset
   * @param chainwebUrl base url of the Chainweb node api including the
   *  network, e.g. https://node.example.com/chainweb/0.0/mainnet01
   * @param networkId network id of the Chainweb network, e.g. mainnet01
   * @param chainId the Kadena chain which holds the address, e.g. '2'
   * @param assetDecimal
   * @param timeout request timeout in milliseconds
   */
  constructor(
    assetId: string,
    assetName: string,
    address: string,
    warnThreshold: bigint,
    criticalThreshold: bigint,
    chainwebUrl: string,
    networkId: string,
    chainId: string,
    assetDecimal = 0,
    timeout?: number,
  ) {
    super(
      'Kadena',
      assetId,
      assetId === KADENA_NATIVE_ASSET ? assetName.toUpperCase() : assetName,
      address,
      warnThreshold,
      criticalThreshold,
      assetDecimal,
    );
    this.module =
      assetId === KADENA_NATIVE_ASSET ? KADENA_NATIVE_MODULE : assetId;
    // the address and the module are placed in the code of a read-only
    // command, so only well-formed values are accepted
    if (!ADDRESS_REGEX.test(address))
      throw new Error(`Address [${address}] is not a single-key account`);
    if (!MODULE_REGEX.test(this.module))
      throw new Error(`Invalid module name [${this.module}]`);
    this.networkId = networkId;
    this.chainId = chainId;
    this.client = axios.create({
      baseURL: chainwebUrl,
      timeout: timeout,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  /**
   * update health status for this param
   *  the balance is read with a read-only command (nothing is submitted)
   *  and converted to the smallest unit without floating point
   */
  updateStatus = async () => {
    const cmd = JSON.stringify({
      networkId: this.networkId,
      payload: {
        exec: {
          code: `{"balance": (${this.module}.get-balance "${this.address}"), "precision": (${this.module}.precision)}`,
          data: {},
        },
      },
      signers: [],
      meta: {
        chainId: this.chainId,
        sender: '',
        gasLimit: 100000,
        gasPrice: 1e-8,
        ttl: 600,
        creationTime: Math.floor(Date.now() / 1000) - 60,
      },
      nonce: 'rosen-health-check',
    });
    const hash = Buffer.from(
      blake2b(Buffer.from(cmd, 'utf-8'), { dkLen: 32 }),
    ).toString('base64url');

    const response = await this.client.post<string>(
      `/chain/${this.chainId}/pact/api/v1/local`,
      { cmd: cmd, hash: hash, sigs: [] },
      {
        params: { preflight: false, signatureVerification: false },
        // keep the response body as text, so that it can be parsed exactly
        transformResponse: (data: unknown) => data,
      },
    );
    const result = (ExactJson.parse(response.data) as ChainwebLocalResult)
      ?.result;

    if (result?.status === 'failure') {
      const message = result.error?.message ?? '';
      // an account which does not exist yet holds nothing
      if (message.startsWith(MISSING_ROW_ERROR)) {
        this.tokenAmount = 0n;
        return;
      }
      throw new Error(
        `Failed to get balance of [${this.module}] for address [${this.address}]: ${message}`,
      );
    }
    if (result?.status !== 'success')
      throw new Error(`Unexpected response of the Chainweb node`);

    const precision = toBigNumber(result.data?.precision?.int);
    const balance = toBigNumber(
      result.data?.balance?.decimal ?? result.data?.balance,
    );
    if (
      !precision ||
      !balance ||
      !precision.isInteger() ||
      precision.isNegative()
    )
      throw new Error(`Unexpected balance format of the Chainweb node`);
    const amount = balance.shiftedBy(precision.toNumber());
    if (!amount.isInteger() || amount.isNegative())
      throw new Error(`Unexpected balance [${balance.toFixed()}]`);
    this.tokenAmount = BigInt(amount.toFixed());
  };
}

/**
 * converts a number given as number or text to BigNumber, or undefined if
 * it is not a finite number
 * @param value
 */
const toBigNumber = (value: unknown): BigNumber | undefined => {
  if (BigNumber.isBigNumber(value))
    return value.isFinite() ? new BigNumber(value.toFixed()) : undefined;
  if (typeof value === 'string' && /^-?[0-9]+(\.[0-9]+)?$/.test(value))
    return new BigNumber(value);
  return undefined;
};
