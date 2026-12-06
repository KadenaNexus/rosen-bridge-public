import Axios from 'axios';

import type { RosenChainToken, TokenMap } from '@rosen-bridge/tokens';
import {
  type CalculateFee,
  calculateFeeCreator,
  getMinTransferCreator as getMinTransferCreatorBase,
} from '@rosen-network/base';
import { NETWORKS } from '@rosen-ui/constants';
import type { Network, RosenAmountValue } from '@rosen-ui/types';

import {
  buildLockCommand,
  fromPactDecimal,
  getTokenModule,
  hashCommand,
  type SignedLockTx,
  toPactDecimal,
  type UnsignedLockTx,
  verifySignature,
} from './command';
import {
  CREATION_TIME_MARGIN,
  DEFAULT_CHAIN_ID,
  DEFAULT_NETWORK_ID,
  GAS_PRICE,
  MAX_GAS_COST,
} from './constants';

export type GenerateLockTxParams = {
  amount: RosenAmountValue;
  bridgeFee: RosenAmountValue;
  /**
   * the account that sends the funds, as the wallet reports it
   */
  fromAddress: string;
  lockAddress: string;
  networkFee: RosenAmountValue;
  /**
   * the public key of the wallet, which signs the lock
   */
  publicKey: string;
  toAddress: string;
  toChain: Network;
  token: RosenChainToken;
};

interface PactResult {
  status?: string;
  data?: unknown;
  error?: { message?: string };
}

interface LocalResult {
  result?: PactResult;
}

/**
 * the answer of a trial run. A node wraps the result of a trial run that
 * includes all checks of a real transaction in `preflightResult`
 */
interface PreflightResult {
  preflightResult?: { result?: PactResult };
  result?: PactResult;
}

const getApi = (): string => {
  const api = process.env.KADENA_CHAINWEB_API;
  if (!api) throw Error('KADENA_CHAINWEB_API is not configured');
  return api.replace(/\/+$/, '');
};

const getChainId = (): string => process.env.KADENA_CHAIN_ID || DEFAULT_CHAIN_ID;

const getNetworkId = (): string => process.env.KADENA_NETWORK_ID || DEFAULT_NETWORK_ID;

const getPactApi = (): string => `${getApi()}/chain/${getChainId()}/pact/api/v1`;

/**
 * runs read-only Pact code on the node and returns its result
 * @param code
 */
const readFromNode = async (code: string): Promise<unknown> => {
  const cmd = JSON.stringify({
    networkId: getNetworkId(),
    payload: { exec: { code: code, data: {} } },
    signers: [],
    meta: {
      chainId: getChainId(),
      sender: '',
      gasLimit: 100000,
      gasPrice: GAS_PRICE,
      ttl: 600,
      creationTime: Math.floor(Date.now() / 1000) - CREATION_TIME_MARGIN,
    },
    nonce: `rosen:read:${Date.now()}`,
  });
  const res = await Axios.post<LocalResult>(
    `${getPactApi()}/local?preflight=false&signatureVerification=false`,
    { cmd: cmd, hash: hashCommand(cmd), sigs: [] },
  );
  if (res.data.result?.status !== 'success')
    throw Error(res.data.result?.error?.message ?? 'the node could not run the read');
  return res.data.result.data;
};

/**
 * gets the height of the bridge chain from the current cut of the node
 */
export const getHeight = async (): Promise<number> => {
  const res = await Axios.get<{ hashes: Record<string, { height: number }> }>(`${getApi()}/cut`);
  const height = res.data.hashes?.[getChainId()]?.height;
  if (!Number.isInteger(height)) throw Error('the node returned no height for the bridge chain');
  return height;
};

/**
 * gets the balance of an account in the smallest unit of the token
 * (an UNWRAPPED value). An account that does not exist on the bridge chain
 * has a balance of zero.
 * @param address
 * @param token
 */
export const getBalance = async (address: string, token: RosenChainToken): Promise<bigint> => {
  const module = getTokenModule(token.tokenId);
  // the balance is asked for as text, so no digit is lost in a JSON number
  const account = JSON.stringify(address);
  const code = `(format "{}" [(try -1.0 (${module}.get-balance ${account}))])`;
  const text = await readFromNode(code);
  if (typeof text !== 'string') throw Error('the node returned an unexpected balance');
  if (text.startsWith('-')) return 0n;
  return fromPactDecimal(text, token.decimals);
};

/**
 * generates the lock of a Kadena transfer, ready to be signed by the wallet
 * @param getTokenMap
 */
export const generateLockTx =
  (getTokenMap: () => Promise<TokenMap>) =>
  async (params: GenerateLockTxParams): Promise<UnsignedLockTx> => {
    const tokenMap = await getTokenMap();

    const unwrappedAmount = tokenMap.unwrapAmount(
      params.token.tokenId,
      params.amount,
      NETWORKS.kadena.key,
    ).amount;

    const now = Math.floor(Date.now() / 1000);

    const cmd = buildLockCommand({
      networkId: getNetworkId(),
      chainId: getChainId(),
      module: getTokenModule(params.token.tokenId),
      fromAddress: params.fromAddress,
      publicKey: params.publicKey,
      lockAddress: params.lockAddress,
      amount: toPactDecimal(unwrappedAmount, params.token.decimals),
      toChain: params.toChain,
      toAddress: params.toAddress,
      networkFee: params.networkFee.toString(),
      bridgeFee: params.bridgeFee.toString(),
      creationTime: now - CREATION_TIME_MARGIN,
      nonce: `rosen:lock:${now}`,
    });

    return { cmd: cmd, hash: hashCommand(cmd), publicKey: params.publicKey };
  };

/**
 * submits a signed lock to the node and returns its request key
 * The lock is first run by the node without being sent, so that a lock
 * which would fail (not enough funds, wrong chain, expired) is reported
 * to the user and never costs gas.
 * @param signed
 */
export const submitTransaction = async (signed: SignedLockTx): Promise<string> => {
  if (hashCommand(signed.cmd) !== signed.hash)
    throw Error('the hash of the lock does not belong to its command');

  let publicKey: unknown;
  try {
    const command = JSON.parse(signed.cmd);
    if (command?.signers?.length !== 1) throw Error();
    publicKey = command.signers[0].pubKey;
  } catch {
    throw Error('the lock is not a command with one signer');
  }
  const sig = signed.sigs?.[0]?.sig;
  if (
    signed.sigs?.length !== 1 ||
    typeof publicKey !== 'string' ||
    typeof sig !== 'string' ||
    !verifySignature(signed.cmd, publicKey, sig)
  )
    throw Error('the signature of the lock is not valid');

  const body = { cmd: signed.cmd, hash: signed.hash, sigs: [{ sig: sig }] };

  const check = await Axios.post<PreflightResult>(`${getPactApi()}/local?preflight=true`, body, {
    validateStatus: () => true,
  });
  const trial = check.data?.preflightResult?.result ?? check.data?.result;
  if (check.status !== 200 || trial?.status !== 'success') {
    const reason =
      trial?.error?.message ??
      (typeof check.data === 'string' ? check.data : 'the node refused the lock');
    throw Error(`the lock would fail: ${String(reason).slice(0, 300)}`);
  }

  const sent = await Axios.post<{ requestKeys?: string[] }>(
    `${getPactApi()}/send`,
    { cmds: [body] },
    { validateStatus: () => true },
  );
  if (sent.status !== 200 || sent.data?.requestKeys?.[0] !== signed.hash) {
    const reason = typeof sent.data === 'string' ? sent.data : 'the node did not accept the lock';
    throw Error(String(reason).slice(0, 300));
  }
  return signed.hash;
};

export const calculateFee: CalculateFee = calculateFeeCreator(NETWORKS.kadena.key, getHeight);

export const getMinTransferCreator = getMinTransferCreatorBase(NETWORKS.kadena.key, calculateFee);

/**
 * the most that can be transferred: the whole balance of a token, and the
 * balance less the highest possible gas cost for KDA
 * @param getTokenMap
 */
export const getMaxTransferCreator =
  (getTokenMap: () => Promise<TokenMap>) =>
  async ({
    balance,
    isNative,
  }: {
    balance: RosenAmountValue;
    isNative: boolean;
  }): Promise<RosenAmountValue> => {
    if (!isNative) return balance;
    const tokenMap = await getTokenMap();
    const wrappedGas = tokenMap.wrapAmount(
      NETWORKS.kadena.nativeToken,
      MAX_GAS_COST,
      NETWORKS.kadena.key,
    ).amount;
    const amount = balance - wrappedGas;
    return amount < 0n ? 0n : amount;
  };
