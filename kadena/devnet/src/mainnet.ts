/**
 * Kadena on Rosen Bridge: a small demonstration on mainnet.
 *
 * Three transactions on the bridge chain, between two accounts created for
 * the demonstration:
 *   1. setup   the user account creates the "bridge wallet" (the account of a
 *              2-of-3 threshold key) with 0.2 KDA for gas
 *   2. lock    the user account sends 1 KDA to the bridge wallet with Rosen data
 *   3. payout  the bridge wallet pays 1 KDA back, built and verified by the
 *              guard-side code and signed by two shares of the threshold key
 *
 * Nothing is bridged: there is no Ergo side and no Rosen service involved.
 * The keys are created for the demonstration and hold only what is sent to
 * the address printed by `prepare`.
 *
 *   prepare            create the keys, show the address to fund and the state
 *   run                send the transactions (asks for YES first)
 *   token              after run: deploy a test wrapped token, pay it out, lock it back
 *   refund <k:account> send what is left in the user account to this account
 */
import { execFileSync } from 'node:child_process';
import {
  createPrivateKey,
  createPublicKey,
  KeyObject,
  randomBytes,
  sign as ed25519Sign,
} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

import { blake2b } from '@noble/hashes/blake2b';
import { chainDecoders, chainValidators } from '@rosen-bridge/address-codec';
import { AddressManager } from '@rosen-bridge/address-manager';
import { KadenaChainwebRosenExtractor } from '@rosen-bridge/rosen-extractor';
import { RosenTokens, TokenMap } from '@rosen-bridge/tokens';
import {
  ConfirmationStatus,
  PaymentOrder,
  SigningStatus,
  TransactionType,
} from '@rosen-chains/abstract-chain';
import * as ergo from 'ergo-lib-wasm-nodejs';

import {
  KadenaChain,
  KadenaConfigs,
  KadenaUtils,
  Serializer,
} from '../../../upstream/guard-service/packages/chains/kadena/lib';
import { KadenaChainwebNetwork } from '../../../upstream/guard-service/packages/networks/kadena-chainweb/lib';
import { KadenaChainwebNetwork as ScannerNetwork } from '../../../upstream/scanner/packages/scanners/kadena-scanner/lib/network/kadenaChainwebNetwork';

const env = process.env;
const NODE = (
  env.ROSEN_DEMO_NODE ?? 'https://api.chainweb-community.org'
).replace(/\/$/, '');
const NET = env.ROSEN_DEMO_NETWORK ?? 'mainnet01';
const CHAIN = env.ROSEN_DEMO_CHAIN ?? '2';
const BASE = `${NODE}/chainweb/0.0/${NET}`;
const HERE = env.ROSEN_DEVNET_FILES ?? path.dirname(process.argv[1]);
const WORK = env.ROSEN_DEVNET_WORK ?? '/root/rosen-mainnet-demo';
const SIGNER = env.ROSEN_DEVNET_SIGNER ?? path.join(HERE, 'signer');
const POLL_MS = Number(env.ROSEN_DEMO_POLL ?? '10') * 1000;
const WAIT_MS = Number(env.ROSEN_DEMO_WAIT ?? '1800') * 1000;
const DEPTH = Number(env.ROSEN_DEMO_DEPTH ?? '5');
const SHARES = path.join(WORK, 'shares');
const STATE_FILE = path.join(WORK, 'state.json');
const RS_KDA =
  'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const GAS_PRICE = 0.00000001;
const UNIT = 1000000000000n; // smallest units in 1 KDA
const NEEDED = (13n * UNIT) / 10n; // 0.2 setup + 1 lock + room for gas
const TOKEN_NAME = env.ROSEN_DEMO_TOKEN_NAME ?? 'rosen-test-token';
const TOKEN_SUPPLY = '1000000.0';
const TOKEN_DECIMALS = 9;
const TOKEN_ERGO_ID =
  'b1c2d3e4f5a60718293a4b5c6d7e8f90b1c2d3e4f5a60718293a4b5c6d7e8f90';

interface Sent {
  reqKey: string;
  body?: { cmd: string; hash: string; sigs: Array<{ sig: string }> };
  height?: number;
  blockHash?: string;
  gas?: number;
}
interface State {
  userSeed: string;
  ergoAddress: string;
  bridgePub?: string;
  setup?: Sent;
  lock?: Sent;
  payoutBytes?: string;
  payout?: Sent;
  tokenName?: string;
  tokenGasBytes?: string;
  tokenGas?: Sent;
  tokenDeploy?: Sent;
  tokenPayoutBytes?: string;
  tokenPayout?: Sent;
  tokenLock?: Sent;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const say = (text = '') => console.log(text);
const stop = (text: string): never => {
  say(`\nSTOPPED: ${text}`);
  process.exit(1);
};
const kda = (amount: bigint) => {
  const text = amount.toString().padStart(13, '0');
  return `${text.slice(0, -12)}.${text.slice(-12).replace(/0+$/, '') || '0'}`;
};

const loadState = (): State | undefined =>
  fs.existsSync(STATE_FILE)
    ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'))
    : undefined;
const saveState = (state: State) => {
  fs.mkdirSync(WORK, { recursive: true, mode: 0o700 });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 1), { mode: 0o600 });
};

const secretFromSeed = (seedHex: string): KeyObject =>
  createPrivateKey({
    key: Buffer.concat([
      Buffer.from('302e020100300506032b657004220420', 'hex'),
      Buffer.from(seedHex, 'hex'),
    ]),
    format: 'der',
    type: 'pkcs8',
  });
const publicOf = (secret: KeyObject): string =>
  createPublicKey(secret)
    .export({ format: 'der', type: 'spki' })
    .subarray(12)
    .toString('hex');

const pactApi = `${BASE}/chain/${CHAIN}/pact/api/v1`;
const post = async (url: string, body: unknown) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  return { status: response.status, text: await response.text() };
};
const poll = async (reqKey: string): Promise<Sent & { ok: boolean; error: string } | undefined> => {
  const res = await post(`${pactApi}/poll`, { requestKeys: [reqKey] });
  if (res.status !== 200) return undefined;
  const found = JSON.parse(res.text)[reqKey];
  if (!found) return undefined;
  return {
    reqKey: reqKey,
    ok: found.result.status === 'success',
    error: found.result.error?.message ?? '',
    gas: found.gas,
    height: found.metaData?.blockHeight,
    blockHash: found.metaData?.blockHash,
  };
};
const waitMined = async (reqKey: string) => {
  const end = Date.now() + WAIT_MS;
  while (Date.now() < end) {
    const mined = await poll(reqKey).catch(() => undefined);
    if (mined) return mined;
    await sleep(POLL_MS);
  }
  return stop(
    `transaction ${reqKey} was not mined in ${WAIT_MS / 1000} s. Run the same command again later: it continues from here and sends nothing twice.`,
  );
};

const confirm = async (question: string): Promise<void> => {
  if (env.ROSEN_DEMO_CONFIRM === 'YES') return;
  say(question);
  say('Type YES and press Enter to continue, anything else to stop:');
  const rl = readline.createInterface({ input: process.stdin });
  const answer: string = await new Promise((resolve) => {
    rl.once('line', (line) => resolve(line));
    rl.once('close', () => resolve(''));
  });
  rl.close();
  if (answer.trim() !== 'YES') stop('nothing was sent');
};

const main = async () => {
  const command = process.argv[2] ?? 'prepare';
  if (!['prepare', 'run', 'token', 'refund'].includes(command))
    stop('use: prepare | run | token | refund <k:account>');
  say('Kadena on Rosen Bridge - mainnet demonstration');
  say(`node ${NODE}, network ${NET}, chain ${CHAIN}`);
  AddressManager.init(chainValidators, chainDecoders);

  // ---------------------------------------------------------------- keys
  let state = loadState();
  if (!state) {
    state = {
      userSeed: randomBytes(32).toString('hex'),
      ergoAddress:
        env.ROSEN_DEMO_ERGO_ADDRESS ??
        // an address nobody holds the key of: nothing is ever sent to it
        ergo.SecretKey.dlog_from_bytes(randomBytes(32))
          .get_address()
          .to_base58(ergo.NetworkPrefix.Mainnet),
    };
    saveState(state);
  }
  if (!state.bridgePub) {
    fs.rmSync(SHARES, { recursive: true, force: true });
    state.bridgePub = execFileSync(SIGNER, ['keygen', SHARES], {
      encoding: 'utf-8',
      timeout: 180000,
    }).trim();
    saveState(state);
  }
  const userSecret = secretFromSeed(state.userSeed);
  const userPub = publicOf(userSecret);
  const user = `k:${userPub}`;
  const bridge = `k:${state.bridgePub}`;

  const tokens: RosenTokens = [
    {
      kadena: { tokenId: 'kda', name: 'KDA', decimals: 12, type: 'native', residency: 'native', extra: {} },
      ergo: { tokenId: RS_KDA, name: 'rsKDA', decimals: 9, type: 'EIP-004', residency: 'wrapped', extra: {} },
    },
    {
      // the test token: an asset that would live on Ergo, wrapped on Kadena
      ergo: { tokenId: TOKEN_ERGO_ID, name: 'TEST', decimals: TOKEN_DECIMALS, type: 'EIP-004', residency: 'native', extra: {} },
      kadena: { tokenId: `free.${state.tokenName ?? TOKEN_NAME}`, name: 'rsTEST', decimals: TOKEN_DECIMALS, type: 'fungible-v2', residency: 'wrapped', extra: {} },
    },
  ];
  // the token is part of the token map only once it is deployed: the
  // guard-side chain refuses to work with a token map that names a module
  // the chain does not have
  const tokenMap = new TokenMap();
  await tokenMap.updateConfigByJson(state.tokenDeploy?.status === 'success' ? tokens : [tokens[0]]);
  const configs: KadenaConfigs = {
    fee: 0n,
    addresses: { lock: bridge, cold: bridge, permit: 'permit', fraud: 'fraud' },
    rwtId: '00'.repeat(32),
    confirmations: { observation: DEPTH, payment: DEPTH, cold: DEPTH, manual: DEPTH, arbitrary: DEPTH },
    networkId: NET,
    chainId: CHAIN,
    gasLimit: 2500n,
    gasPrice: 10000n,
    ttl: 28800,
    creationTimeTolerance: 600,
    expiryMargin: 300,
  };
  let signingParties = '0,2';
  const signMediator = {
    sign: async (message: Uint8Array) =>
      execFileSync(
        SIGNER,
        ['sign', SHARES, Buffer.from(message).toString('hex'), signingParties],
        { encoding: 'utf-8', timeout: 180000, stdio: ['ignore', 'pipe', 'pipe'] },
      ).trim(),
    isInSign: async () => false,
  };
  const network = new KadenaChainwebNetwork(BASE, NET, CHAIN);
  const chain = new KadenaChain(network, configs, tokenMap, signMediator);

  let height: number;
  try {
    height = await network.getHeight();
  } catch (e) {
    return stop(`the node cannot be reached: ${e}`);
  }
  const userBalance = await network.getAddressBalanceForNativeToken(user);
  const bridgeBalance = await network.getAddressBalanceForNativeToken(bridge);

  say('');
  say(`User account   : ${user}`);
  say(`                 balance ${kda(userBalance)} KDA`);
  say(`Bridge wallet  : ${bridge}`);
  say(`                 (2-of-3 threshold key) balance ${kda(bridgeBalance)} KDA`);
  say(`Ergo address in the lock: ${state.ergoAddress}`);
  say(`Chain ${CHAIN} height: ${height}`);
  say(`Done so far    : setup ${state.setup?.height ? 'yes' : 'no'}, lock ${state.lock?.height ? 'yes' : 'no'}, payout ${state.payout?.height ? 'yes' : 'no'}`);

  /** signs with the user key and sends, or picks up a transaction sent before */
  const userSend = async (
    name: string,
    previous: Sent | undefined,
    remember: (sent: Sent | undefined) => void,
    code: string,
    data: Record<string, unknown>,
    caps: Array<{ name: string; args: Array<unknown> }>,
    gasLimit = 1500,
  ): Promise<Sent> => {
    if (previous?.height) return previous;
    let body = previous?.body;
    if (!body) {
      const cmd = JSON.stringify({
        networkId: NET,
        payload: { exec: { code: code, data: data } },
        signers: [{ pubKey: userPub, clist: [{ name: 'coin.GAS', args: [] }, ...caps] }],
        meta: {
          chainId: CHAIN,
          sender: user,
          gasLimit: gasLimit,
          gasPrice: GAS_PRICE,
          ttl: 3600,
          creationTime: await network.getChainTime(),
        },
        nonce: `rosen-demo-${name}-${Date.now()}`,
      });
      body = {
        cmd: cmd,
        hash: KadenaUtils.hashCommand(cmd),
        sigs: [{ sig: ed25519Sign(null, KadenaUtils.hashCommandBytes(cmd), userSecret).toString('hex') }],
      };
      // remembered before sending, so that a second run never sends another one
      remember({ reqKey: body.hash, body: body });
    }
    const reqKey = body.hash;
    if (!(await poll(reqKey).catch(() => undefined))) {
      const sent = await post(`${pactApi}/send`, { cmds: [body] });
      if (sent.status !== 200 && !/already exists|duplicate/i.test(sent.text)) {
        remember(undefined);
        return stop(`the node refused the ${name} transaction (nothing was sent; run again): ${sent.text.slice(0, 200)}`);
      }
    }
    say(`${name}: sent, request key ${reqKey}. Waiting to be mined ...`);
    const mined = await waitMined(reqKey);
    if (!mined.ok) {
      remember(undefined);
      return stop(`the ${name} transaction failed on chain: ${mined.error}`);
    }
    const done = { reqKey: reqKey, height: mined.height, blockHash: mined.blockHash, gas: mined.gas };
    remember(done);
    say(`[PASS] ${name}: mined in block ${done.height}, gas ${done.gas}`);
    return done;
  };

  const checks: Array<boolean> = [];
  const check = (name: string, ok: boolean, detail = '') => {
    checks.push(ok);
    say(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ': ' + detail.slice(0, 240) : ''}`);
  };
  const waitDepth = async (txId: string) => {
    const end = Date.now() + WAIT_MS;
    while (Date.now() < end) {
      if ((await network.getTxConfirmation(txId).catch(() => -1)) >= DEPTH) return true;
      await sleep(POLL_MS);
    }
    return false;
  };

  /**
   * one payout through the guard-side code, signed by the threshold key;
   * remembered before sending, so a second run never sends another one
   */
  const guardPayout = async (
    name: string,
    eventId: string,
    order: PaymentOrder,
    parties: string,
    get: () => { bytes?: string; sent?: Sent },
    set: (bytes: string, sent: Sent) => void,
  ): Promise<Sent> => {
    const before = get();
    if (before.sent?.height) return before.sent;
    let bytes = before.bytes;
    let reqKey = before.sent?.reqKey;
    if (!bytes || !reqKey) {
      const generated = await chain.generateMultipleTransactions(eventId, TransactionType.payment, order, [], []);
      const unsigned = generated[0];
      check(`${name}: guard-side chain builds and verifies the command`,
        generated.length === 1 && (await chain.verifyPaymentTransaction(unsigned)) &&
          chain.verifyTransactionExtraConditions(unsigned, SigningStatus.UnSigned) && (await chain.verifyTransactionFee(unsigned)),
        JSON.parse(Serializer.deserialize(unsigned.txBytes).cmd).payload.exec.code);
      signingParties = parties;
      const signed = await chain.signTransaction(unsigned, 2);
      check(`${name}: signed by shares ${parties} of the threshold key`, Serializer.deserialize(signed.txBytes).sigs.length === 1);
      bytes = Buffer.from(signed.txBytes).toString('hex');
      reqKey = signed.txId;
      set(bytes, { reqKey: reqKey });
    }
    if (!(await poll(reqKey).catch(() => undefined)))
      await network.submitTransaction(Serializer.deserialize(Buffer.from(bytes, 'hex'))).catch((e) => {
        if (!/already exists|duplicate/i.test(`${e?.response?.data ?? e}`)) say(`${name}: note from the node: ${`${e?.response?.data ?? e}`.slice(0, 160)}`);
      });
    say(`${name}: sent, request key ${reqKey}. Waiting to be mined ...`);
    const mined = await waitMined(reqKey);
    if (!mined.ok) stop(`${name} failed on chain: ${mined.error}`);
    const done = { reqKey: reqKey, height: mined.height, blockHash: mined.blockHash, gas: mined.gas };
    set(bytes, done);
    check(`${name}: the threshold-signed command is mined`, true, `block ${done.height}, gas ${done.gas}`);
    return done;
  };

  // -------------------------------------------------------------- prepare
  if (command === 'prepare') {
    say('');
    if (state.payout?.height) say('The demonstration is complete. Use "refund <k:account>" to take back what is left in the user account.');
    else if (userBalance < NEEDED && !state.lock?.height) {
      say(`NEXT: send 1.5 KDA on chain ${CHAIN} to the user account above (it must hold at least ${kda(NEEDED)} KDA).`);
      say('Then run this file again with: run');
    } else say('The user account is funded. Run this file again with: run');
    return;
  }

  // --------------------------------------------------------------- refund
  if (command === 'refund') {
    const target = process.argv[3] ?? '';
    if (!KadenaUtils.isValidAddress(target)) stop('give the receiving account as k: followed by 64 hex characters');
    const amount = userBalance - 20000000n; // keep 0.00002 KDA for gas
    if (amount <= 0n) stop('the user account holds nothing to send back');
    const text = KadenaUtils.formatDecimal(amount, 12);
    await confirm(`\nThis sends ${text} KDA from the user account to ${target} on chain ${CHAIN} of ${NET}.`);
    await userSend('refund', undefined, () => undefined,
      `(coin.transfer-create "${user}" "${target}" (read-keyset "ks") ${text})`,
      { ks: { keys: [target.slice(2)], pred: 'keys-all' } },
      [{ name: 'coin.TRANSFER', args: [user, target, { decimal: text }] }]);
    return;
  }

  // ---------------------------------------------------------------- token
  if (command === 'token') {
    if (!state.payout?.height) stop('run the demonstration first (command: run)');
    const tokenName = state.tokenName ?? TOKEN_NAME;
    const tokenModule = `free.${tokenName}`;
    const exists = async () => {
      try {
        const body = { cmd: '', hash: '', sigs: [] as Array<unknown> };
        body.cmd = JSON.stringify({
          networkId: NET,
          payload: { exec: { code: `(at 'hash (describe-module "${tokenModule}"))`, data: {} } },
          signers: [],
          meta: { chainId: CHAIN, sender: '', gasLimit: 100000, gasPrice: GAS_PRICE, ttl: 600, creationTime: await network.getChainTime() },
          nonce: 'rosen-demo-read',
        });
        body.hash = KadenaUtils.hashCommand(body.cmd);
        const res = await post(`${pactApi}/local?preflight=false&signatureVerification=false`, body);
        const parsed = JSON.parse(res.text);
        return parsed?.result?.status === 'success' ? String(parsed.result.data) : undefined;
      } catch {
        return undefined;
      }
    };
    if (!state.tokenDeploy?.reqKey && (await exists()))
      stop(`a module named ${tokenModule} already exists on this network; set ROSEN_DEMO_TOKEN_NAME to another name`);
    if (!state.tokenLock?.height)
      await confirm(
        `\nThis sends REAL transactions on ${NET}, chain ${CHAIN}:\n` +
          `  1. gas   : 0.05 KDA from the bridge wallet to the user account (threshold-signed), to pay for the next steps\n` +
          `  2. deploy: the test token ${tokenModule} - PERMANENT, it can never be changed or removed.\n` +
          `             Fixed supply of ${TOKEN_SUPPLY}, all of it in the bridge wallet. It has no value and wraps nothing.\n` +
          `  3. payout: 25.5 of the token from the bridge wallet to the user account (threshold-signed)\n` +
          `  4. lock  : 10 of the token from the user account back to the bridge wallet, with Rosen data\n` +
          `Steps already done are not repeated.`,
      );
    state.tokenName = tokenName;
    saveState(state);

    say('\n== T1. Gas for the user account, paid out by the bridge wallet ==');
    await guardPayout('gas payout', 'a1'.repeat(32),
      [{ address: user, assets: { nativeToken: 50000000n, tokens: [] } }], '0,1',
      () => ({ bytes: state!.tokenGasBytes, sent: state!.tokenGas }),
      (bytes, sent) => { state!.tokenGasBytes = bytes; state!.tokenGas = sent; saveState(state!); });

    say(`\n== T2. Deploy the test wrapped token ${tokenModule} ==`);
    const tokenCode = execFileSync(env.ROSEN_DEVNET_PYTHON ?? 'python3',
      [path.join(HERE, 'render.py'), 'free', tokenName, bridge, TOKEN_SUPPLY, String(TOKEN_DECIMALS)], { encoding: 'utf-8' });
    const deployed = await userSend('deploy', state.tokenDeploy, (sent) => { state!.tokenDeploy = sent; saveState(state!); },
      tokenCode, { 'bridge-guard': { keys: [state.bridgePub], pred: 'keys-all' } }, [], 15000);
    const deployTx = await network.getTransaction(deployed.reqKey, deployed.blockHash!);
    const payload = JSON.parse(deployTx.cmd).payload.exec;
    check('deployment check 1: the deployment transaction holds the rendered template and nothing else',
      payload.code === tokenCode && JSON.stringify(payload.data) === JSON.stringify({ 'bridge-guard': { keys: [state.bridgePub], pred: 'keys-all' } }));
    const moduleHash = await exists();
    const deployEvent = deployTx.events.find((e) => `${e.module.namespace}.${e.module.name}` === tokenModule);
    check('deployment check 2: the module on chain is the one this transaction created', !!moduleHash && deployEvent?.moduleHash === moduleHash, moduleHash ?? '');
    const bridgeTokens = await network.getAddressBalanceForToken(bridge, tokenModule);
    const userTokens = await network.getAddressBalanceForToken(user, tokenModule);
    check('deployment check 3: the whole supply is accounted for', bridgeTokens + userTokens === 1000000000000000n, `bridge wallet ${bridgeTokens}, user ${userTokens} (smallest units)`);

    await tokenMap.updateConfigByJson(tokens);
    check('guard-side chain: the decimals of the token map equal the precision on chain',
      await chain.verifyTokenDecimals().then(() => true, () => false));

    say('\n== T3. Token payout: the bridge wallet pays 25.5 of the token ==');
    const tokenPayout = await guardPayout('token payout', 'a2'.repeat(32),
      [{ address: user, assets: { nativeToken: 0n, tokens: [{ id: tokenModule, value: 25500000000n }] } }], '1,2',
      () => ({ bytes: state!.tokenPayoutBytes, sent: state!.tokenPayout }),
      (bytes, sent) => { state!.tokenPayoutBytes = bytes; state!.tokenPayout = sent; saveState(state!); });

    say('\n== T4. Token lock: 10 of the token back to the bridge, with Rosen data ==');
    const tokenLock = await userSend('token lock', state.tokenLock, (sent) => { state!.tokenLock = sent; saveState(state!); },
      `(${tokenModule}.transfer "${user}" "${bridge}" 10.0)`,
      { rosen: { to: 'ergo', toAddress: state.ergoAddress, networkFee: '1000000', bridgeFee: '3000000' } },
      [{ name: `${tokenModule}.TRANSFER`, args: [user, bridge, { decimal: '10.0' }] }]);
    say(`Waiting until the token lock is ${DEPTH} blocks deep ...`);
    check(`the token lock is ${DEPTH} blocks deep`, await waitDepth(tokenLock.reqKey));
    try {
      const scannerNetwork = new ScannerNetwork(BASE, Number(CHAIN), 30000);
      const block = await scannerNetwork.getBlockAtHeight(tokenLock.height!);
      const tx = (await scannerNetwork.getBlockTxs(block.hash)).find((one) => one.hash === tokenLock.reqKey);
      // a token is read only when the token map pins the hash of its module
      check('Rosen extractor refuses the token lock while the token map pins no module hash',
        !!tx && new KadenaChainwebRosenExtractor(bridge, tokenMap).get(tx) === undefined);
      tokens[1].kadena.extra = { moduleHash: moduleHash ?? '' };
      await tokenMap.updateConfigByJson(tokens);
      const extracted = tx ? new KadenaChainwebRosenExtractor(bridge, tokenMap).get(tx) : undefined;
      check('Rosen extractor reads the token lock: token, amount and sender',
        !!extracted && extracted.sourceChainTokenId === tokenModule && extracted.targetChainTokenId === TOKEN_ERGO_ID &&
          extracted.amount === '10000000000' && extracted.fromAddress === user, JSON.stringify(extracted ?? 'nothing extracted'));
    } catch (e) {
      check('scanner network reads the token lock back', false, `${e}`);
    }
    check('guard-side chain accepts the event of the token lock', (await chain.verifyEvent({
      height: 1, fromChain: 'kadena', toChain: 'ergo', fromAddress: user, toAddress: state.ergoAddress,
      amount: '10000000000', bridgeFee: '3000000', networkFee: '1000000', sourceChainTokenId: tokenModule,
      targetChainTokenId: TOKEN_ERGO_ID, sourceTxId: tokenLock.reqKey, sourceChainHeight: tokenLock.height!,
      sourceBlockId: tokenLock.blockHash!, WIDsHash: 'hash', WIDsCount: 1,
    }, { bridgeFee: 0n, networkFee: 0n, feeRatio: 0n, rsnRatio: 0n, rsnRatioDivisor: 1n, feeRatioDivisor: 10000n })) === true);
    const bridgeAfter = await network.getAddressBalanceForToken(bridge, tokenModule);
    const userAfter = await network.getAddressBalanceForToken(user, tokenModule);
    check('balances: user holds 15.5, bridge wallet holds the rest', userAfter === 15500000000n && bridgeAfter === 999984500000000n, `user ${userAfter}, bridge wallet ${bridgeAfter} (smallest units)`);

    say('');
    say(`Token        : ${tokenModule} (module hash ${moduleHash})`);
    say(`Deploy       : ${deployed.reqKey} (block ${deployed.height}, gas ${deployed.gas})`);
    say(`Token payout : ${tokenPayout.reqKey} (block ${tokenPayout.height})`);
    say(`Token lock   : ${tokenLock.reqKey} (block ${tokenLock.height})`);
    say(`Gas payout   : ${state.tokenGas!.reqKey} (block ${state.tokenGas!.height})`);
    say('');
    if (checks.every((ok) => ok)) say(`MAINNET TOKEN DEMONSTRATION COMPLETE (${checks.length} checks passed)`);
    else {
      say(`${checks.filter((ok) => !ok).length} of ${checks.length} checks FAILED`);
      process.exit(1);
    }
    return;
  }

  // ------------------------------------------------------------------ run
  if (!state.lock?.height && userBalance < NEEDED && !state.setup?.reqKey && !state.lock?.reqKey)
    stop(`the user account holds ${kda(userBalance)} KDA; it needs at least ${kda(NEEDED)} KDA on chain ${CHAIN}`);
  if (!state.payout?.height)
    await confirm(
      `\nThis sends REAL transactions on ${NET}, chain ${CHAIN}:\n` +
        `  1. setup : 0.2 KDA from the user account to the bridge wallet\n` +
        `  2. lock  : 1 KDA from the user account to the bridge wallet, with Rosen data (public, permanent)\n` +
        `  3. payout: 1 KDA from the bridge wallet back to the user account, signed by the threshold key\n` +
        `Steps already done are not repeated.`,
    );

  say('\n== 1. Setup: the bridge wallet is created ==');
  await userSend('setup', state.setup, (sent) => { state!.setup = sent; saveState(state!); },
    `(coin.transfer-create "${user}" "${bridge}" (read-keyset "ks") 0.2)`,
    { ks: { keys: [state.bridgePub], pred: 'keys-all' } },
    [{ name: 'coin.TRANSFER', args: [user, bridge, { decimal: '0.2' }] }]);

  say('\n== 2. Lock: 1 KDA with Rosen data ==');
  const rosenData = { to: 'ergo', toAddress: state.ergoAddress, networkFee: '1000000', bridgeFee: '3000000' };
  const lock = await userSend('lock', state.lock, (sent) => { state!.lock = sent; saveState(state!); },
    `(coin.transfer "${user}" "${bridge}" 1.0)`,
    { rosen: rosenData },
    [{ name: 'coin.TRANSFER', args: [user, bridge, { decimal: '1.0' }] }]);

  say(`Waiting until the lock is ${DEPTH} blocks deep (about ${Math.ceil((DEPTH * 30) / 60)} min on mainnet) ...`);
  check(`the lock is ${DEPTH} blocks deep`, await waitDepth(lock.reqKey));

  try {
    const scannerNetwork = new ScannerNetwork(BASE, Number(CHAIN), 30000);
    const block = await scannerNetwork.getBlockAtHeight(lock.height!);
    const txs = await scannerNetwork.getBlockTxs(block.hash);
    const tx = txs.find((one) => one.hash === lock.reqKey);
    check('scanner network finds the lock in its block', block.hash === lock.blockHash && !!tx, `block ${lock.height} with ${txs.length} transaction(s)`);
    const extracted = tx ? new KadenaChainwebRosenExtractor(bridge, tokenMap).get(tx) : undefined;
    check('Rosen extractor reads the lock', !!extracted && extracted.amount === '1000000000' && extracted.fromAddress === user && extracted.toAddress === state.ergoAddress && extracted.sourceChainTokenId === 'kda', JSON.stringify(extracted ?? 'nothing extracted'));
  } catch (e) {
    check('scanner network reads the lock back', false, `${e}`);
  }
  const event = {
    height: 1, fromChain: 'kadena', toChain: 'ergo', fromAddress: user, toAddress: state.ergoAddress,
    amount: '1000000000', bridgeFee: '3000000', networkFee: '1000000', sourceChainTokenId: 'kda',
    targetChainTokenId: RS_KDA, sourceTxId: lock.reqKey, sourceChainHeight: lock.height!,
    sourceBlockId: lock.blockHash!, WIDsHash: 'hash', WIDsCount: 1,
  };
  const feeConfig = { bridgeFee: 0n, networkFee: 0n, feeRatio: 0n, rsnRatio: 0n, rsnRatioDivisor: 1n, feeRatioDivisor: 10000n };
  check('guard-side chain accepts the event of this lock', (await chain.verifyEvent(event, feeConfig)) === true);
  check('guard-side chain refuses the same event with a larger amount', (await chain.verifyEvent({ ...event, amount: '1000000001' }, feeConfig)) === false);

  say('\n== 3. Payout: the bridge wallet pays 1 KDA, signed by two of three shares ==');
  const eventId = Buffer.from(blake2b(Buffer.from(lock.reqKey, 'utf-8'), { dkLen: 32 })).toString('hex');
  const order = [{ address: user, assets: { nativeToken: 1000000000n, tokens: [] } }];
  if (!state.payout?.height) {
    if (!state.payoutBytes) {
      const generated = await chain.generateMultipleTransactions(eventId, TransactionType.payment, order, [], []);
      const unsigned = generated[0];
      check('guard-side chain builds and verifies the payout command',
        generated.length === 1 && (await chain.verifyPaymentTransaction(unsigned)) &&
          chain.verifyTransactionExtraConditions(unsigned, SigningStatus.UnSigned) && (await chain.verifyTransactionFee(unsigned)),
        JSON.parse(Serializer.deserialize(unsigned.txBytes).cmd).payload.exec.code);
      const signed = await chain.signTransaction(unsigned, 2);
      check('signed by shares 0 and 2 of the threshold key', Serializer.deserialize(signed.txBytes).sigs.length === 1);
      state.payoutBytes = Buffer.from(signed.txBytes).toString('hex');
      state.payout = { reqKey: signed.txId };
      saveState(state);
      await network.submitTransaction(Serializer.deserialize(signed.txBytes));
      say(`payout: sent, request key ${signed.txId}. Waiting to be mined ...`);
    } else {
      if (!(await poll(state.payout!.reqKey).catch(() => undefined)))
        await network
          .submitTransaction(Serializer.deserialize(Buffer.from(state.payoutBytes, 'hex')))
          .catch(() => undefined);
      say(`payout: sent before, request key ${state.payout!.reqKey}. Waiting to be mined ...`);
    }
    const mined = await waitMined(state.payout!.reqKey);
    if (!mined.ok) stop(`the payout failed on chain: ${mined.error}`);
    state.payout = { reqKey: mined.reqKey, height: mined.height, blockHash: mined.blockHash, gas: mined.gas };
    saveState(state);
  }
  const payout = state.payout!;
  check('the threshold-signed payout is mined', true, `block ${payout.height}, gas ${payout.gas}`);
  say(`Waiting until the payout is ${DEPTH} blocks deep ...`);
  const end = Date.now() + WAIT_MS;
  let confirmed = false;
  while (Date.now() < end && !confirmed) {
    confirmed = (await chain.getTxConfirmationStatus(payout.reqKey, TransactionType.payment)) === ConfirmationStatus.ConfirmedEnough;
    if (!confirmed) await sleep(POLL_MS);
  }
  check(`the payout is confirmed at depth ${DEPTH} by the guard-side chain`, confirmed);
  const mined = await network.getTransaction(payout.reqKey, payout.blockHash!);
  check('guard-side network reads the payout back from its block', mined.hash === payout.reqKey && mined.status === 'success');
  let replayRefused = false;
  try {
    await network.submitTransaction(Serializer.deserialize(Buffer.from(state.payoutBytes!, 'hex')));
  } catch {
    replayRefused = true;
  }
  check('the node refuses the same payout a second time', replayRefused);

  say('');
  say(`Setup  : ${state.setup!.reqKey} (block ${state.setup!.height})`);
  say(`Lock   : ${lock.reqKey} (block ${lock.height})`);
  say(`Payout : ${payout.reqKey} (block ${payout.height})`);
  say(`User account ${user}`);
  say(`Bridge wallet ${bridge}`);
  say(`Balances now: user ${kda(await network.getAddressBalanceForNativeToken(user))} KDA, bridge wallet ${kda(await network.getAddressBalanceForNativeToken(bridge))} KDA`);
  say('');
  if (checks.every((ok) => ok)) say(`MAINNET DEMONSTRATION COMPLETE (${checks.length} checks passed)`);
  else {
    say(`${checks.filter((ok) => !ok).length} of ${checks.length} checks FAILED`);
    process.exit(1);
  }
};

main().catch((e) => stop(`unexpected error: ${e?.stack ?? e}`));
