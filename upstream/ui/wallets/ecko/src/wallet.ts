import type { RosenChainToken } from '@rosen-bridge/tokens';
import { KadenaNetwork } from '@rosen-network/kadena/dist/client';
import {
  getTokenModule,
  readWalletSignature,
  toPactDecimal,
  type UnsignedLockTx,
  verifyLockCommand,
} from '@rosen-network/kadena/dist/command';
import { DEFAULT_CHAIN_ID, DEFAULT_NETWORK_ID } from '@rosen-network/kadena/dist/constants';
import { NETWORKS } from '@rosen-ui/constants';
import type { Network } from '@rosen-ui/types';
import {
  SubmitTransactionError,
  UnsupportedChainError,
  UserDeniedTransactionSignatureError,
  Wallet,
  type WalletTransferParams,
} from '@rosen-ui/wallet-api';

import { ICON } from './icon';
import type { EckoAccount, EckoProvider, EckoWalletConfig } from './types';

const REJECTED_REGEX = /reject|denied|cancel|closed/i;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export class EckoWallet extends Wallet<EckoWalletConfig> {
  icon: string = ICON;

  name: string = 'eckoWALLET';

  label: string = 'eckoWALLET';

  link: string = 'https://eckowallet.com/';

  currentChain: Network = NETWORKS.kadena.key;

  supportedChains: Network[] = [NETWORKS.kadena.key];

  private get api(): EckoProvider {
    return window.kadena!;
  }

  private get networkId(): string {
    return this.config.networkId ?? DEFAULT_NETWORK_ID;
  }

  private get chainId(): string {
    return this.config.chainId ?? DEFAULT_CHAIN_ID;
  }

  private request = async (method: string, data?: Record<string, unknown>): Promise<unknown> => {
    return this.api.request({
      method: method,
      networkId: this.networkId,
      ...(data ? { data: { networkId: this.networkId, ...data } } : {}),
    });
  };

  /**
   * reads an account and its public key from an answer of the wallet
   * Wallets put it under `wallet` (account request) or under `account`
   * (connect and status).
   */
  private readAccount = (answer: unknown): EckoAccount | undefined => {
    if (!isRecord(answer) || answer.status !== 'success') return;
    for (const holder of [answer.wallet, answer.account]) {
      if (!isRecord(holder)) continue;
      const { account, publicKey } = holder;
      if (typeof account !== 'string' || typeof publicKey !== 'string') continue;
      const key = publicKey.replace(/^k:/, '').toLowerCase();
      if (account && key) return { account: account, publicKey: key };
    }
  };

  /**
   * asks the wallet for the selected account and its public key
   */
  private requestAccount = async (): Promise<EckoAccount | undefined> => {
    for (const method of ['kda_requestAccount', 'kda_checkStatus']) {
      try {
        const account = this.readAccount(await this.request(method));
        if (account) return account;
      } catch {
        // a wallet that does not know the method: try the next one
      }
    }
  };

  performConnect = async (): Promise<void> => {
    const answer = await this.request('kda_connect');
    if (!isRecord(answer) || answer.status !== 'success')
      throw Error(
        isRecord(answer) && typeof answer.message === 'string'
          ? answer.message
          : 'the wallet did not connect',
      );
  };

  performDisconnect = async (): Promise<void> => {
    await this.request('kda_disconnect');
  };

  fetchAddress = async (): Promise<string | undefined> => {
    return (await this.requestAccount())?.account;
  };

  fetchBalance = async (token: RosenChainToken): Promise<bigint | undefined> => {
    if (!(this.currentNetwork instanceof KadenaNetwork)) return;
    const address = await this.fetchAddress();
    if (!address) return;
    return this.currentNetwork.getBalance(address, token);
  };

  /**
   * tells whether the page runs inside the browser of the Linx app
   * Linx adds the same object to the page as eckoWALLET does, so the two
   * are told apart by the browser.
   */
  protected isLinxBrowser = (): boolean => {
    return typeof window !== 'undefined' && /linx/i.test(window.navigator?.userAgent ?? '');
  };

  protected hasProvider = (): boolean => {
    return (
      typeof window !== 'undefined' &&
      !!window.kadena?.isKadena &&
      typeof window.kadena.request === 'function'
    );
  };

  isAvailable = (): boolean => {
    return this.hasProvider() && !this.isLinxBrowser();
  };

  hasConnection = async (): Promise<boolean> => {
    const answer = await this.request('kda_checkStatus');
    return isRecord(answer) && answer.status === 'success';
  };

  /**
   * checks that the lock built by the server is exactly the transfer the
   * user asked for, before the wallet is asked to sign it
   * The lock is built again here and compared character for character.
   */
  private checkLockTx = async (
    lockTx: UnsignedLockTx,
    params: WalletTransferParams,
    account: EckoAccount,
  ): Promise<void> => {
    if (lockTx.publicKey !== account.publicKey)
      throw Error('the lock is for another key than the connected account');
    const tokenMap = await this.config.getTokenMap();
    const amount = tokenMap.unwrapAmount(
      params.token.tokenId,
      params.amount,
      NETWORKS.kadena.key,
    ).amount;
    verifyLockCommand(
      lockTx.cmd,
      {
        networkId: this.networkId,
        chainId: this.chainId,
        module: getTokenModule(params.token.tokenId),
        fromAddress: account.account,
        publicKey: account.publicKey,
        lockAddress: params.lockAddress,
        amount: toPactDecimal(amount, params.token.decimals),
        toChain: params.toChain,
        toAddress: params.toAddress,
        networkFee: params.networkFee.toString(),
        bridgeFee: params.bridgeFee.toString(),
      },
      Math.floor(Date.now() / 1000),
    );
  };

  performTransfer = async (params: WalletTransferParams): Promise<string> => {
    const network = this.currentNetwork;
    if (!(network instanceof KadenaNetwork)) {
      throw new UnsupportedChainError(this.name, this.currentChain);
    }

    const account = await this.requestAccount();
    if (!account) throw new SubmitTransactionError(this.name, 'the wallet shared no account');

    let lockTx: UnsignedLockTx;
    try {
      lockTx = await network.generateLockTx({
        ...params,
        fromAddress: account.account,
        publicKey: account.publicKey,
      });
      await this.checkLockTx(lockTx, params, account);
    } catch (error) {
      throw new SubmitTransactionError(this.name, error);
    }

    let answer: unknown;
    try {
      answer = await this.request('kda_requestQuickSign', {
        commandSigDatas: [{ cmd: lockTx.cmd, sigs: [{ pubKey: account.publicKey, sig: null }] }],
      });
    } catch (error) {
      if (error instanceof Error && REJECTED_REGEX.test(error.message))
        throw new UserDeniedTransactionSignatureError(this.name, error);
      throw new SubmitTransactionError(this.name, error);
    }

    if (isRecord(answer) && answer.status === 'fail') {
      const message = typeof answer.message === 'string' ? answer.message : '';
      if (REJECTED_REGEX.test(message))
        throw new UserDeniedTransactionSignatureError(this.name, answer);
      throw new SubmitTransactionError(this.name, answer);
    }

    try {
      const signed = readWalletSignature(lockTx, answer);
      return await network.submitTransaction(signed);
    } catch (error) {
      throw new SubmitTransactionError(this.name, error);
    }
  };
}
