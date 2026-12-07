/**
 * Kadena on Rosen Bridge: the devnet run.
 *
 * It exercises the Kadena packages of this repository (scanner network,
 * Rosen extractor, guard-side chain and network, asset health check, wrapped
 * token template) against a real devnet node, with real mined transactions
 * and a real 2-of-3 threshold key in the role of the guards' key.
 *
 * Keys: only the devnet's public test account (sender00) and keys created for
 * this run. Nothing here touches mainnet or any real money.
 */
import { execFileSync } from 'node:child_process';
import {
  createPrivateKey,
  generateKeyPairSync,
  KeyObject,
  randomBytes,
  sign as ed25519Sign,
} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { chainDecoders, chainValidators } from '@rosen-bridge/address-codec';
import { AddressManager } from '@rosen-bridge/address-manager';
import { KadenaChainwebRosenExtractor } from '@rosen-bridge/rosen-extractor';
import { RosenTokens, TokenMap } from '@rosen-bridge/tokens';
import {
  ConfirmationStatus,
  PaymentOrder,
  PaymentTransaction,
  SigningStatus,
  TransactionType,
} from '@rosen-chains/abstract-chain';

import {
  KadenaChain,
  KadenaConfigs,
  KadenaUtils,
  Serializer,
} from '../../../upstream/guard-service/packages/chains/kadena/lib';
import { KadenaChainwebNetwork } from '../../../upstream/guard-service/packages/networks/kadena-chainweb/lib';
import { KadenaChainwebAssetHealthCheckParam } from '../../../upstream/health-check/packages/asset-check/lib/kadena/chainweb';
import { KadenaChainwebNetwork as ScannerNetwork } from '../../../upstream/scanner/packages/scanners/kadena-scanner/lib/network/kadenaChainwebNetwork';

const env = process.env;
const NODE = (env.ROSEN_DEVNET_NODE ?? 'http://localhost:8080').replace(
  /\/$/,
  '',
);
const NET = env.ROSEN_DEVNET_NETWORK ?? 'development';
let CHAIN = env.ROSEN_DEVNET_CHAIN ?? '2';
const BASE = `${NODE}/chainweb/0.0/${NET}`;
const HERE = env.ROSEN_DEVNET_FILES ?? path.dirname(process.argv[1]);
const WORK = env.ROSEN_DEVNET_WORK ?? '/root/rosen-devnet';
const RESULT_FILE =
  env.ROSEN_DEVNET_RESULT ?? '/root/rosen-devnet-result.json';
const SIGNER = env.ROSEN_DEVNET_SIGNER ?? path.join(HERE, 'signer');
const POLL_MS = Number(env.ROSEN_DEVNET_POLL ?? '3') * 1000;
const WAIT_MS = Number(env.ROSEN_DEVNET_WAIT ?? '900') * 1000;
const DEPTH = Number(env.ROSEN_DEVNET_DEPTH ?? '3');
const EXPIRY_TTL = Number(env.ROSEN_DEVNET_EXPIRY_TTL ?? '45');
const EXPIRY_MARGIN = Number(env.ROSEN_DEVNET_EXPIRY_MARGIN ?? '15');

const SENDER = 'sender00';
const SENDER_PUB =
  '368820f80c324bbc7c2b0610688a7da43e39f91d118732671cd9c7500ff43cca';
const SENDER_SEC =
  '251a920c403ae8c8f65f59142316af3c82b631fba46ddea92ee8c95035bd2898';
const ERGO_ADDRESS = '9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd';
const RS_KDA =
  'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const GAS_PRICE = 0.00000001;

// ---------------------------------------------------------------- results

const results: Array<{ name: string; pass: boolean }> = [];
const facts: Record<string, unknown> = {};

const check = (name: string, ok: boolean, detail: unknown = ''): boolean => {
  results.push({ name: name, pass: !!ok });
  const text = typeof detail === 'string' ? detail : JSON.stringify(detail);
  console.log(
    `[${ok ? 'PASS' : 'FAIL'}] ${name}${text ? ': ' + text.slice(0, 260) : ''}`,
  );
  return !!ok;
};

const section = (title: string) => console.log(`\n== ${title} ==`);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const finish = (aborted?: string): never => {
  const failed = results.filter((r) => !r.pass);
  console.log('');
  if (aborted) console.log(`STOPPED: ${aborted}`);
  if (!aborted && failed.length === 0)
    console.log(`ALL CHECKS PASSED (${results.length} checks)`);
  else if (failed.length > 0) {
    console.log(`${failed.length} of ${results.length} checks FAILED:`);
    failed.forEach((r) => console.log(`  - ${r.name}`));
  }
  try {
    fs.writeFileSync(
      RESULT_FILE,
      JSON.stringify(
        {
          passed: !aborted && failed.length === 0,
          aborted: aborted ?? null,
          checks: results,
          facts: facts,
        },
        null,
        1,
      ),
    );
    console.log(`Result file: ${RESULT_FILE}`);
  } catch (e) {
    console.log(`The result file could not be written: ${e}`);
  }
  process.exit(!aborted && failed.length === 0 ? 0 : 1);
};

// ------------------------------------------------- plain node access (setup)

interface Cap {
  name: string;
  args: Array<unknown>;
}
interface Key {
  pub: string;
  sec: KeyObject;
  account: string;
}
interface TxSigner {
  key: Key;
  clist?: Array<Cap>;
}
interface Mined {
  reqKey: string;
  status: 'success' | 'failure';
  data: unknown;
  error: string;
  gas: number;
  height: number;
  blockHash: string;
}

const secretFromSeed = (seedHex: string): KeyObject =>
  createPrivateKey({
    key: Buffer.concat([
      Buffer.from('302e020100300506032b657004220420', 'hex'),
      Buffer.from(seedHex, 'hex'),
    ]),
    format: 'der',
    type: 'pkcs8',
  });

const newKey = (): Key => {
  const pair = generateKeyPairSync('ed25519');
  const pub = pair.publicKey
    .export({ format: 'der', type: 'spki' })
    .subarray(12)
    .toString('hex');
  return { pub: pub, sec: pair.privateKey, account: `k:${pub}` };
};

const sender00: Key = {
  pub: SENDER_PUB,
  sec: secretFromSeed(SENDER_SEC),
  account: SENDER,
};

const keyset = (pub: string) => ({ keys: [pub], pred: 'keys-all' });
const GAS: Cap = { name: 'coin.GAS', args: [] };
const transferCap = (
  module: string,
  from: string,
  to: string,
  amount: string,
): Cap => ({ name: `${module}.TRANSFER`, args: [from, to, { decimal: amount }] });

const pactApi = () => `${BASE}/chain/${CHAIN}/pact/api/v1`;

const post = async (
  url: string,
  body: unknown,
): Promise<{ status: number; text: string }> => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  return { status: response.status, text: await response.text() };
};

let nonceCounter = 0;
const buildCommand = (
  code: string,
  data: Record<string, unknown>,
  signers: Array<TxSigner>,
  sender: string,
  gasLimit: number,
  rewrite: (cmd: string) => string = (text) => text,
) => {
  const written = JSON.stringify({
    networkId: NET,
    payload: { exec: { code: code, data: data } },
    signers: signers.map((s) =>
      s.clist ? { pubKey: s.key.pub, clist: s.clist } : { pubKey: s.key.pub },
    ),
    meta: {
      chainId: CHAIN,
      sender: sender,
      gasLimit: gasLimit,
      gasPrice: GAS_PRICE,
      ttl: 600,
      creationTime: Math.floor(Date.now() / 1000) - 30,
    },
    nonce: `rosen-devnet-${Date.now()}-${nonceCounter++}`,
  });
  // the text is what gets hashed, signed and sent, so a test can change it
  const cmd = rewrite(written);
  const hashBytes = KadenaUtils.hashCommandBytes(cmd);
  return {
    cmd: cmd,
    hash: KadenaUtils.hashCommand(cmd),
    sigs: signers.map((s) => ({
      sig: ed25519Sign(null, hashBytes, s.key.sec).toString('hex'),
    })),
  };
};

/** reads from the node without sending a transaction */
const read = async (code: string): Promise<unknown> => {
  const body = buildCommand(code, {}, [], SENDER, 100000);
  const res = await post(
    `${pactApi()}/local?preflight=false&signatureVerification=false`,
    body,
  );
  const parsed = JSON.parse(res.text);
  if (parsed?.result?.status !== 'success')
    throw new Error(
      `read failed: ${JSON.stringify(parsed?.result?.error ?? parsed).slice(0, 200)}`,
    );
  return parsed.result.data;
};

const poll = async (reqKey: string): Promise<Mined | undefined> => {
  const res = await post(`${pactApi()}/poll`, { requestKeys: [reqKey] });
  if (res.status !== 200) return undefined;
  const found = JSON.parse(res.text)[reqKey];
  if (!found) return undefined;
  return {
    reqKey: reqKey,
    status: found.result.status,
    data: found.result.data,
    error: found.result.error?.message ?? '',
    gas: found.gas,
    height: found.metaData?.blockHeight,
    blockHash: found.metaData?.blockHash,
  };
};

const waitMined = async (reqKey: string): Promise<Mined | undefined> => {
  const end = Date.now() + WAIT_MS;
  while (Date.now() < end) {
    const mined = await poll(reqKey);
    if (mined) return mined;
    await sleep(POLL_MS);
  }
  return undefined;
};

/**
 * sends a setup transaction and waits until it is mined
 * @returns the mined result; undefined when the node refused the transaction
 *  or it was not mined in time
 */
const send = async (
  name: string,
  code: string,
  data: Record<string, unknown>,
  signers: Array<TxSigner>,
  options: {
    sender?: string;
    gasLimit?: number;
    wantFailure?: string;
    rewrite?: (cmd: string) => string;
  } = {},
): Promise<Mined | undefined> => {
  const body = buildCommand(
    code,
    data,
    signers,
    options.sender ?? SENDER,
    options.gasLimit ?? 2500,
    options.rewrite,
  );
  const wantFailure = options.wantFailure !== undefined;
  const sent = await post(`${pactApi()}/send`, { cmds: [body] });
  if (sent.status !== 200) {
    check(
      name,
      wantFailure,
      `refused by the node before mining: ${sent.text.slice(0, 180)}`,
    );
    return undefined;
  }
  const mined = await waitMined(body.hash);
  if (!mined) {
    check(name, false, `not mined in ${WAIT_MS / 1000} s (${body.hash})`);
    return undefined;
  }
  const failed = mined.status === 'failure';
  const out = failed ? mined.error : JSON.stringify(mined.data);
  check(
    name,
    failed === wantFailure,
    `${failed ? 'failed' : 'ok'}: ${String(out).slice(0, 150)} (block ${mined.height}, gas ${mined.gas})`,
  );
  return mined;
};

const pactNumber = (value: unknown): string => {
  if (typeof value === 'number') return String(value);
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if ('decimal' in v) return String(v.decimal);
    if ('int' in v) return String(v.int);
  }
  return String(value);
};

// ----------------------------------------------------------- threshold key

const SHARES = path.join(WORK, 'shares');

const thresholdSign = (hash: Uint8Array, parties: string): string =>
  execFileSync(
    SIGNER,
    ['sign', SHARES, Buffer.from(hash).toString('hex'), parties],
    { encoding: 'utf-8', timeout: 180000, stdio: ['ignore', 'pipe', 'pipe'] },
  ).trim();

// ------------------------------------------------------------------ main

const main = async () => {
  console.log('Kadena on Rosen Bridge - devnet run');
  console.log(`node ${NODE}, network ${NET}`);
  fs.mkdirSync(WORK, { recursive: true });
  AddressManager.init(chainValidators, chainDecoders);

  // ------------------------------------------------------------ 0. node
  section('0. Node');
  let cut: { hashes: Record<string, { height: number }> };
  try {
    cut = (await (
      await fetch(`${BASE}/cut`, { signal: AbortSignal.timeout(30000) })
    ).json()) as typeof cut;
  } catch (e) {
    check('the devnet node answers', false, `${e}`);
    return finish(`the node at ${NODE} cannot be reached`);
  }
  const chains = Object.keys(cut.hashes);
  check('the devnet node answers', true, `${chains.length} chains`);
  const senderBalance = async (): Promise<number> => {
    try {
      return Number(pactNumber(await read(`(coin.get-balance "${SENDER}")`)));
    } catch {
      return 0;
    }
  };
  let funds = chains.includes(CHAIN) ? await senderBalance() : 0;
  if (funds < 200 && !env.ROSEN_DEVNET_CHAIN) {
    for (const candidate of ['0', '1']) {
      if (!chains.includes(candidate)) continue;
      CHAIN = candidate;
      funds = await senderBalance();
      if (funds >= 200) break;
    }
  }
  if (
    !check(
      `the funded test account has KDA on chain ${CHAIN}`,
      funds >= 200,
      `${funds} KDA`,
    )
  )
    return finish('the devnet test account sender00 has no funds');
  facts.chain = CHAIN;
  facts.network = NET;

  const runId = randomBytes(3).toString('hex');
  const tokenName = `rsTEST-${runId}`;
  const tokenModule = `free.${tokenName}`;
  const TOKEN_DECIMALS = 9;
  const TOKEN_SUPPLY = '1000000.0';
  facts.tokenModule = tokenModule;

  // ---------------------------------------------------- 1. threshold key
  section('1. Threshold key (2 of 3) and bridge wallet');
  let lockPub: string;
  try {
    fs.rmSync(SHARES, { recursive: true, force: true });
    lockPub = execFileSync(SIGNER, ['keygen', SHARES], {
      encoding: 'utf-8',
      timeout: 180000,
    }).trim();
  } catch (e) {
    check('a 2-of-3 threshold key is created', false, `${e}`);
    return finish('the threshold signer did not run on this server');
  }
  const lock = `k:${lockPub}`;
  check(
    'a 2-of-3 threshold key is created',
    /^[0-9a-f]{64}$/.test(lockPub),
    lock,
  );
  facts.bridgeWallet = lock;
  let oneShareRefused = false;
  try {
    thresholdSign(new Uint8Array(32).fill(7), '0');
  } catch {
    oneShareRefused = true;
  }
  check('one share alone cannot sign', oneShareRefused);

  const tokens: RosenTokens = [
    {
      kadena: {
        tokenId: 'kda',
        name: 'KDA',
        decimals: 12,
        type: 'native',
        residency: 'native',
        extra: {},
      },
      ergo: {
        tokenId: RS_KDA,
        name: 'rsKDA',
        decimals: 9,
        type: 'EIP-004',
        residency: 'wrapped',
        extra: {},
      },
    },
    {
      ergo: {
        tokenId: 'erg',
        name: 'ERG',
        decimals: 9,
        type: 'native',
        residency: 'native',
        extra: {},
      },
      kadena: {
        tokenId: tokenModule,
        name: 'rsTEST',
        decimals: TOKEN_DECIMALS,
        type: 'fungible-v2',
        residency: 'wrapped',
        extra: {},
      },
    },
  ];
  // the token joins the token map after its deployment: the guard-side
  // chain refuses to work with a token map that names a module the chain
  // does not have
  const tokenMap = new TokenMap();
  await tokenMap.updateConfigByJson([tokens[0]]);

  const configs: KadenaConfigs = {
    fee: 0n,
    addresses: { lock: lock, cold: lock, permit: 'permit', fraud: 'fraud' },
    rwtId: '00'.repeat(32),
    confirmations: {
      observation: DEPTH,
      payment: DEPTH,
      cold: DEPTH,
      manual: DEPTH,
      arbitrary: DEPTH,
    },
    networkId: NET,
    chainId: CHAIN,
    gasLimit: 2500n,
    gasPrice: 10000n,
    ttl: 28800,
    creationTimeTolerance: 600,
    expiryMargin: 300,
  };
  let signingParties = '0,1';
  const signMediator = {
    sign: async (message: Uint8Array) =>
      thresholdSign(message, signingParties),
    isInSign: async () => false,
  };
  const network = new KadenaChainwebNetwork(BASE, NET, CHAIN);
  const chain = new KadenaChain(network, configs, tokenMap, signMediator);

  const funded = await send(
    'the bridge wallet is funded with 50 KDA',
    `(coin.transfer-create "${SENDER}" "${lock}" (read-keyset "ks") 50.0)`,
    { ks: keyset(lockPub) },
    [
      {
        key: sender00,
        clist: [GAS, transferCap('coin', SENDER, lock, '50.0')],
      },
    ],
  );
  if (funded?.status !== 'success')
    return finish('the bridge wallet could not be funded');
  const lockKda = await network.getAddressBalanceForNativeToken(lock);
  check(
    'guard-side network reads the bridge wallet balance exactly',
    lockKda === 50000000000000n,
    `${lockKda} (smallest units)`,
  );

  // ------------------------------------------------------------ 2. lock
  section('2. Lock: a user sends KDA to the bridge');
  const user = newKey();
  const userFunded = await send(
    'a user account is funded',
    `(coin.transfer-create "${SENDER}" "${user.account}" (read-keyset "ks") 10.0)`,
    { ks: keyset(user.pub) },
    [
      {
        key: sender00,
        clist: [GAS, transferCap('coin', SENDER, user.account, '10.0')],
      },
    ],
  );
  if (userFunded?.status !== 'success')
    return finish('the user account could not be funded');

  const rosenData = {
    to: 'ergo',
    toAddress: ERGO_ADDRESS,
    networkFee: '1000000',
    bridgeFee: '3000000',
  };
  const lockMined = await send(
    'the lock transaction (2.5 KDA with Rosen data) is mined',
    `(coin.transfer "${user.account}" "${lock}" 2.5)`,
    { rosen: rosenData },
    [
      {
        key: user,
        clist: [GAS, transferCap('coin', user.account, lock, '2.5')],
      },
    ],
    { sender: user.account },
  );
  if (lockMined?.status !== 'success')
    return finish('the lock transaction was not mined');
  facts.lockTx = lockMined.reqKey;
  facts.lockGas = lockMined.gas;

  const scannerNetwork = new ScannerNetwork(BASE, Number(CHAIN), 30000);
  const extractor = new KadenaChainwebRosenExtractor(lock, tokenMap);
  const readLock = async (mined: Mined) => {
    const block = await scannerNetwork.getBlockAtHeight(mined.height);
    const txs = await scannerNetwork.getBlockTxs(block.hash);
    return {
      block: block,
      tx: txs.find((tx) => tx.hash === mined.reqKey),
      count: txs.length,
    };
  };
  try {
    const seen = await readLock(lockMined);
    check(
      'scanner network finds the block of the lock by height',
      seen.block.hash === lockMined.blockHash,
      `block ${lockMined.height} with ${seen.count} transaction(s)`,
    );
    check('scanner network returns the lock transaction', !!seen.tx);
    const extracted = seen.tx ? extractor.get(seen.tx) : undefined;
    const expected = {
      toChain: 'ergo',
      toAddress: ERGO_ADDRESS,
      bridgeFee: '3000000',
      networkFee: '1000000',
      fromAddress: user.account,
      sourceChainTokenId: 'kda',
      amount: '2500000000',
      targetChainTokenId: RS_KDA,
      sourceTxId: lockMined.reqKey,
    };
    check(
      'Rosen extractor reads the lock: sender, amount, token, target and fees',
      !!extracted &&
        Object.entries(expected).every(
          ([key, value]) =>
            String((extracted as Record<string, unknown>)[key]) === value,
        ),
      extracted ?? 'nothing extracted',
    );
  } catch (e) {
    check('scanner network reads the lock back', false, `${e}`);
  }

  const event = {
    height: 1,
    fromChain: 'kadena',
    toChain: 'ergo',
    fromAddress: user.account,
    toAddress: ERGO_ADDRESS,
    amount: '2500000000',
    bridgeFee: '3000000',
    networkFee: '1000000',
    sourceChainTokenId: 'kda',
    targetChainTokenId: RS_KDA,
    sourceTxId: lockMined.reqKey,
    sourceChainHeight: lockMined.height,
    sourceBlockId: lockMined.blockHash,
    WIDsHash: 'hash',
    WIDsCount: 1,
  };
  const feeConfig = {
    bridgeFee: 0n,
    networkFee: 0n,
    feeRatio: 0n,
    rsnRatio: 0n,
    rsnRatioDivisor: 1n,
    feeRatioDivisor: 10000n,
  };
  check(
    'guard-side chain accepts the event of this lock',
    (await chain.verifyEvent(event, feeConfig)) === true,
  );
  check(
    'guard-side chain refuses the same event with a larger amount',
    (await chain.verifyEvent(
      { ...event, amount: '2500000001' },
      feeConfig,
    )) === false,
  );
  check(
    'guard-side chain refuses the same event with another sender',
    (await chain.verifyEvent(
      { ...event, fromAddress: `k:${'ee'.repeat(32)}` },
      feeConfig,
    )) === false,
  );

  const plainMined = await send(
    'a transfer to the bridge without Rosen data is mined',
    `(coin.transfer "${user.account}" "${lock}" 0.1)`,
    {},
    [
      {
        key: user,
        clist: [GAS, transferCap('coin', user.account, lock, '0.1')],
      },
    ],
    { sender: user.account },
  );
  if (plainMined?.status === 'success') {
    try {
      const plainSeen = await readLock(plainMined);
      check(
        'Rosen extractor ignores a transfer without Rosen data',
        !!plainSeen.tx && extractor.get(plainSeen.tx) === undefined,
      );
    } catch (e) {
      check('scanner network reads the plain transfer back', false, `${e}`);
    }
  }

  // A transfer inside (try ...) that fails for lack of funds leaves its
  // TRANSFER event in a successful transaction although nothing moved. The
  // extractor must not read that as a deposit (found in review, 6 Dec 2026).
  const emptyMined = await send(
    'a transfer of 99,999,999 KDA inside a try, with Rosen data, is mined',
    `(try false (coin.transfer "${user.account}" "${lock}" 99999999.0))`,
    { rosen: rosenData },
    [
      {
        key: user,
        clist: [GAS, transferCap('coin', user.account, lock, '99999999.0')],
      },
    ],
    { sender: user.account },
  );
  if (emptyMined?.status === 'success') {
    try {
      const emptySeen = await readLock(emptyMined);
      const eventLeft = !!emptySeen.tx?.events.some(
        (event) =>
          event.name === 'TRANSFER' && event.params[1] === lock,
      );
      check(
        'the node leaves a transfer event to the bridge although nothing moved',
        eventLeft,
        'this is why the event alone cannot be trusted',
      );
      check(
        'Rosen extractor refuses the transfer inside a try',
        !!emptySeen.tx && extractor.get(emptySeen.tx) === undefined,
      );
    } catch (e) {
      check('scanner network reads the try transfer back', false, `${e}`);
    }
  } else check('the try transfer was mined as a success', false);

  // The same transfer inside a try, hidden from a reader that uses
  // JSON.parse: the command has the code field twice. A node runs the first
  // (the try), JSON.parse returns the last (a plain transfer that matches the
  // event). The extractor must refuse a command with a repeated key (found
  // in review, 7 Dec 2026).
  const plainCode = `(coin.transfer "${user.account}" "${lock}" 99999999.0)`;
  const triedCode = `(try false ${plainCode})`;
  const twiceMined = await send(
    'a command with the code field twice (try first, plain transfer second) is mined',
    triedCode,
    { rosen: rosenData },
    [
      {
        key: user,
        clist: [GAS, transferCap('coin', user.account, lock, '99999999.0')],
      },
    ],
    {
      sender: user.account,
      rewrite: (cmd) => {
        const first = `"code":${JSON.stringify(triedCode)}`;
        if (!cmd.includes(first)) throw new Error('code field not found');
        return cmd.replace(
          first,
          `${first},"code":${JSON.stringify(plainCode)}`,
        );
      },
    },
  );
  if (twiceMined?.status === 'success') {
    try {
      const twiceSeen = await readLock(twiceMined);
      const cmd = twiceSeen.tx?.cmd ?? '';
      check(
        'the node ran the first code field: a transfer event to the bridge is left although nothing moved',
        twiceMined.data === false &&
          !!twiceSeen.tx?.events.some(
            (event) => event.name === 'TRANSFER' && event.params[1] === lock,
          ),
      );
      check(
        'JSON.parse reads the other code field, the plain transfer',
        JSON.parse(cmd)?.payload?.exec?.code === plainCode,
        'so a reader that trusts JSON.parse sees a clean deposit',
      );
      check(
        'Rosen extractor refuses the command with a repeated key',
        !!twiceSeen.tx && extractor.get(twiceSeen.tx) === undefined,
      );
    } catch (e) {
      check('scanner network reads the repeated-key transfer back', false, `${e}`);
    }
  } else check('the repeated-key transfer was mined as a success', false);

  // ---------------------------------------------------------- 3. payout
  section('3. Payout: the guards pay KDA out of the bridge wallet');
  const receiver = newKey();
  const waitConfirmed = async (txId: string): Promise<boolean> => {
    const end = Date.now() + WAIT_MS;
    while (Date.now() < end) {
      const status = await chain.getTxConfirmationStatus(
        txId,
        TransactionType.payment,
      );
      if (status === ConfirmationStatus.ConfirmedEnough) return true;
      await sleep(POLL_MS);
    }
    return false;
  };

  /**
   * one payout through the guard-side code: generate, verify, sign with
   * the threshold key, submit, wait for confirmation
   */
  const payout = async (
    name: string,
    eventId: string,
    order: PaymentOrder,
    parties: string,
    options: { tryBadSignature?: boolean } = {},
  ): Promise<{ tx: PaymentTransaction; mined: Mined } | undefined> => {
    let unsigned: PaymentTransaction;
    try {
      const generated = await chain.generateMultipleTransactions(
        eventId,
        TransactionType.payment,
        order,
        [],
        [],
      );
      unsigned = generated[0];
      check(
        `${name}: guard-side chain builds one command per receiver`,
        generated.length === order.length,
        JSON.parse(Serializer.deserialize(unsigned.txBytes).cmd).payload.exec
          .code,
      );
    } catch (e) {
      check(`${name}: guard-side chain builds the command`, false, `${e}`);
      return undefined;
    }
    check(
      `${name}: the command passes the guards' own verification`,
      (await chain.verifyPaymentTransaction(unsigned)) &&
        chain.verifyTransactionExtraConditions(
          unsigned,
          SigningStatus.UnSigned,
        ) &&
        (await chain.verifyTransactionFee(unsigned)),
    );
    const extractedOrder = chain.extractTransactionOrder(unsigned);
    check(
      `${name}: the order read back from the command equals the order given`,
      JSON.stringify(extractedOrder, (_k, v) =>
        typeof v === 'bigint' ? v.toString() : v,
      ) ===
        JSON.stringify(order, (_k, v) =>
          typeof v === 'bigint' ? v.toString() : v,
        ),
    );

    signingParties = parties;
    let signed: PaymentTransaction;
    try {
      signed = await chain.signTransaction(unsigned, 2);
      check(
        `${name}: signed by shares ${parties} of the threshold key`,
        Serializer.deserialize(signed.txBytes).sigs.length === 1,
      );
    } catch (e) {
      check(`${name}: signed by the threshold key`, false, `${e}`);
      return undefined;
    }
    const command = Serializer.deserialize(signed.txBytes);

    if (options.tryBadSignature) {
      const sig = command.sigs[0].sig!;
      const bad = (sig[0] === '0' ? '1' : '0') + sig.slice(1);
      let refused = false;
      try {
        await network.submitTransaction({ ...command, sigs: [{ sig: bad }] });
      } catch {
        refused = true;
      }
      check(`${name}: the node refuses a corrupted signature`, refused);
    }

    await chain.submitTransaction(signed);
    const mined = await waitMined(signed.txId);
    if (
      !check(
        `${name}: the threshold-signed command is mined`,
        mined?.status === 'success',
        mined
          ? `${mined.status} ${mined.error} (block ${mined.height}, gas ${mined.gas})`
          : 'not mined in time',
      ) ||
      !mined
    )
      return undefined;
    check(
      `${name}: confirmed at depth ${DEPTH} by the guard-side chain`,
      await waitConfirmed(signed.txId),
    );
    check(
      `${name}: the guard-side chain reports it valid`,
      (await chain.isTxValid(signed, SigningStatus.Signed)).isValid,
    );
    return { tx: signed, mined: mined };
  };

  const kdaBefore = await network.getAddressBalanceForNativeToken(lock);
  const first = await payout(
    'KDA payout',
    'e1'.repeat(32),
    [
      {
        address: receiver.account,
        assets: { nativeToken: 1234567890n, tokens: [] },
      },
    ],
    '0,1',
    { tryBadSignature: true },
  );
  if (!first) return finish('the KDA payout did not complete');
  facts.payoutTx = first.tx.txId;
  facts.payoutGas = first.mined.gas;
  const receiverKda = await network.getAddressBalanceForNativeToken(
    receiver.account,
  );
  check(
    'the receiver holds exactly 1.23456789 KDA',
    receiverKda === 1234567890000n,
    `${receiverKda} (smallest units)`,
  );
  const kdaAfter = await network.getAddressBalanceForNativeToken(lock);
  const spent = kdaBefore - kdaAfter - 1234567890000n;
  check(
    'the bridge wallet paid the amount plus the gas used, nothing else',
    spent === BigInt(first.mined.gas) * 10000n,
    `gas cost ${spent} (smallest units) for ${first.mined.gas} gas`,
  );
  let replayRefused = false;
  try {
    await network.submitTransaction(Serializer.deserialize(first.tx.txBytes));
  } catch {
    replayRefused = true;
  }
  check('the node refuses the same payout a second time', replayRefused);
  const payoutTx = await network.getTransaction(
    first.tx.txId,
    first.mined.blockHash,
  );
  check(
    'guard-side network reads the mined payout back from its block',
    payoutTx.hash === first.tx.txId && payoutTx.status === 'success',
  );

  // --------------------------------------------------- 4. wrapped token
  section('4. Wrapped token: deploy, pay out, bridge back, attack');
  let tokenCode: string;
  try {
    tokenCode = execFileSync(
      env.ROSEN_DEVNET_PYTHON ?? 'python3',
      [
        path.join(HERE, 'render.py'),
        'free',
        tokenName,
        lock,
        TOKEN_SUPPLY,
        String(TOKEN_DECIMALS),
      ],
      { encoding: 'utf-8' },
    );
  } catch (e) {
    check('the token template is rendered', false, `${e}`);
    return finish('the token template could not be rendered');
  }
  const deployed = await send(
    `the wrapped token ${tokenModule} is deployed`,
    tokenCode,
    { 'bridge-guard': keyset(lockPub) },
    [{ key: sender00, clist: [GAS] }],
    { gasLimit: 30000 },
  );
  if (deployed?.status !== 'success')
    return finish('the wrapped token could not be deployed');
  facts.tokenDeployTx = deployed.reqKey;
  facts.tokenDeployGas = deployed.gas;

  // the three checks of a deployment (kadena/pact/README.md)
  const deployTx = await network.getTransaction(
    deployed.reqKey,
    deployed.blockHash,
  );
  const deployPayload = JSON.parse(deployTx.cmd).payload.exec;
  check(
    'deployment check 1: the deployment transaction holds the rendered template and nothing else',
    deployPayload.code === tokenCode &&
      JSON.stringify(deployPayload.data) ===
        JSON.stringify({ 'bridge-guard': keyset(lockPub) }),
  );
  const moduleHash = String(
    await read(`(at 'hash (describe-module "${tokenModule}"))`),
  );
  const deployEvent = deployTx.events.find(
    (e) => `${e.module.namespace}.${e.module.name}` === tokenModule,
  );
  check(
    'deployment check 2: the module on chain is the one this transaction created',
    !!deployEvent && deployEvent.moduleHash === moduleHash,
    moduleHash,
  );
  facts.tokenModuleHash = moduleHash;
  const supply = pactNumber(await read(`(${tokenModule}.total-supply)`));
  const lockToken = await network.getAddressBalanceForToken(lock, tokenModule);
  check(
    'deployment check 3: the whole supply is in the bridge wallet',
    Number(supply) === 1000000 && lockToken === 1000000000000000n,
    `supply ${supply}, bridge wallet ${lockToken} (smallest units)`,
  );

  // the guard-side chain compares the decimals of the token map with the
  // precision the module reports, before it builds or signs any payment
  const decimalsRefused = async (): Promise<boolean> =>
    chain.verifyTokenDecimals().then(
      () => false,
      () => true,
    );
  tokens[1].kadena.decimals = TOKEN_DECIMALS + 3;
  await tokenMap.updateConfigByJson(tokens);
  check(
    'guard-side chain refuses a token map that gives the token other decimals than the chain',
    await decimalsRefused(),
  );
  tokens[1].kadena.decimals = TOKEN_DECIMALS;
  await tokenMap.updateConfigByJson(tokens);
  check(
    'guard-side chain accepts the token map once its decimals equal the precision on chain',
    !(await decimalsRefused()),
  );

  const second = await payout(
    'token payout',
    'e2'.repeat(32),
    [
      {
        address: receiver.account,
        assets: {
          nativeToken: 0n,
          tokens: [{ id: tokenModule, value: 123456789n }],
        },
      },
    ],
    '1,2',
  );
  if (second) {
    facts.tokenPayoutTx = second.tx.txId;
    facts.tokenPayoutGas = second.mined.gas;
    const got = await network.getAddressBalanceForToken(
      receiver.account,
      tokenModule,
    );
    check(
      'the receiver holds exactly 0.123456789 of the token',
      got === 123456789n,
      `${got} (smallest units)`,
    );
  }
  const other = newKey();
  const third = await payout(
    'KDA and token payout in one command',
    'e3'.repeat(32),
    [
      {
        address: other.account,
        assets: {
          nativeToken: 500000000n,
          tokens: [{ id: tokenModule, value: 2000000000n }],
        },
      },
    ],
    '0,2',
  );
  if (third) {
    facts.doublePayoutGas = third.mined.gas;
    const kda = await network.getAddressBalanceForNativeToken(other.account);
    const tok = await network.getAddressBalanceForToken(
      other.account,
      tokenModule,
    );
    check(
      'the second receiver holds exactly 0.5 KDA and 2 of the token',
      kda === 500000000000n && tok === 2000000000n,
      `${kda} and ${tok} (smallest units)`,
    );
  }

  if (second) {
    const tokenLock = await send(
      'the receiver bridges 0.1 of the token back (lock with Rosen data)',
      `(${tokenModule}.transfer "${receiver.account}" "${lock}" 0.1)`,
      { rosen: { ...rosenData, networkFee: '1000', bridgeFee: '3000' } },
      [
        {
          key: receiver,
          clist: [
            GAS,
            transferCap(tokenModule, receiver.account, lock, '0.1'),
          ],
        },
      ],
      { sender: receiver.account },
    );
    if (tokenLock?.status === 'success') {
      const tokenSeen = await readLock(tokenLock).catch(() => undefined);
      // a token is read only when the token map pins the hash of the
      // reviewed version of its module
      check(
        'Rosen extractor refuses the token lock while the token map pins no module hash',
        !!tokenSeen?.tx && extractor.get(tokenSeen.tx) === undefined,
      );
      tokens[1].kadena.extra = { moduleHash: 'not-the-hash-of-the-module' };
      await tokenMap.updateConfigByJson(tokens);
      check(
        'Rosen extractor refuses the token lock when the pinned hash is another one',
        !!tokenSeen?.tx && extractor.get(tokenSeen.tx) === undefined,
      );
      tokens[1].kadena.extra = { moduleHash: moduleHash };
      await tokenMap.updateConfigByJson(tokens);
      const data = tokenSeen?.tx ? extractor.get(tokenSeen.tx) : undefined;
      check(
        'Rosen extractor reads the token lock: token, amount and sender',
        !!data &&
          data.sourceChainTokenId === tokenModule &&
          data.targetChainTokenId === 'erg' &&
          String(data.amount) === '100000000' &&
          data.fromAddress === receiver.account,
        data ?? 'nothing extracted',
      );
      check(
        'guard-side chain accepts the event of the token lock',
        (await chain.verifyEvent(
          {
            ...event,
            fromAddress: receiver.account,
            amount: '100000000',
            bridgeFee: '3000',
            networkFee: '1000',
            sourceChainTokenId: tokenModule,
            targetChainTokenId: 'erg',
            sourceTxId: tokenLock.reqKey,
            sourceChainHeight: tokenLock.height,
            sourceBlockId: tokenLock.blockHash,
          },
          feeConfig,
        )) === true,
      );
    }
  }

  // attacks on the deployed token, each in its own later transaction
  const unrestricted = [{ key: sender00 }];
  await send(
    'attack: deploying the same module again is refused',
    tokenCode,
    { 'bridge-guard': keyset(lockPub) },
    unrestricted,
    { gasLimit: 30000, wantFailure: '' },
  );
  await send(
    'attack: upgrading the module with a larger supply is refused',
    tokenCode.replace(TOKEN_SUPPLY, '2000000.0'),
    { 'bridge-guard': keyset(SENDER_PUB) },
    unrestricted,
    { gasLimit: 30000, wantFailure: '' },
  );
  await send(
    'attack: writing to the token table directly is refused',
    `(write ${tokenModule}.accounts "${SENDER}" { "balance": 1000.0, "guard": (read-keyset "ks") })`,
    { ks: keyset(SENDER_PUB) },
    unrestricted,
    { wantFailure: '' },
  );
  await send(
    'attack: creating the supply a second time with the real bridge guard is refused',
    `(${tokenModule}.init)`,
    { 'bridge-guard': keyset(lockPub) },
    unrestricted,
    { wantFailure: '' },
  );
  await send(
    'attack: creating the supply a second time with another guard is refused',
    `(${tokenModule}.init)`,
    { 'bridge-guard': keyset(SENDER_PUB) },
    unrestricted,
    { wantFailure: '' },
  );
  await send(
    'attack: moving tokens out of the bridge wallet without its key is refused',
    `(${tokenModule}.transfer-create "${lock}" "${SENDER}" (read-keyset "ks") 1000.0)`,
    { ks: keyset(SENDER_PUB) },
    [
      {
        key: sender00,
        clist: [GAS, transferCap(tokenModule, lock, SENDER, '1000.0')],
      },
    ],
    { wantFailure: '' },
  );
  await send(
    'attack: moving KDA out of the bridge wallet without its key is refused',
    `(coin.transfer "${lock}" "${SENDER}" 1.0)`,
    {},
    [{ key: sender00, clist: [GAS, transferCap('coin', lock, SENDER, '1.0')] }],
    { wantFailure: '' },
  );
  const hashAfter = String(
    await read(`(at 'hash (describe-module "${tokenModule}"))`),
  );
  const supplyAfter = pactNumber(await read(`(${tokenModule}.total-supply)`));
  const balances = await Promise.all(
    [lock, receiver.account, other.account].map((account) =>
      network.getAddressBalanceForToken(account, tokenModule),
    ),
  );
  check(
    'after the attacks: module unchanged, supply unchanged, all tokens accounted for',
    hashAfter === moduleHash &&
      Number(supplyAfter) === 1000000 &&
      balances.reduce((a, b) => a + b, 0n) === 1000000000000000n,
    `bridge ${balances[0]}, receivers ${balances[1]} and ${balances[2]}`,
  );

  // -------------------------------------------------------- 5. health
  section('5. Asset health check');
  try {
    const kdaHealth = new KadenaChainwebAssetHealthCheckParam(
      'kda',
      'kda',
      lock,
      1000000000000n,
      100000000000n,
      BASE,
      NET,
      CHAIN,
      12,
    );
    await kdaHealth.updateStatus();
    check(
      'health check reports the KDA of the bridge wallet as healthy',
      kdaHealth.getHealthStatus() === 'Healthy',
      `${kdaHealth.getHealthStatus()}`,
    );
    const tokenHealth = new KadenaChainwebAssetHealthCheckParam(
      tokenModule,
      'rsTEST',
      lock,
      // more than the whole supply: must be reported as broken
      2000000000000000n,
      1500000000000000n,
      BASE,
      NET,
      CHAIN,
      TOKEN_DECIMALS,
    );
    await tokenHealth.updateStatus();
    check(
      'health check reports a token balance under its critical level as broken',
      tokenHealth.getHealthStatus() === 'Broken',
      `${tokenHealth.getHealthStatus()}`,
    );
  } catch (e) {
    check('health check runs against the node', false, `${e}`);
  }

  // -------------------------------------------------------- 6. expiry
  section('6. Expiry: a payout that is never mined');
  const shortChain = new KadenaChain(
    network,
    { ...configs, ttl: EXPIRY_TTL, expiryMargin: EXPIRY_MARGIN },
    tokenMap,
    signMediator,
  );
  try {
    signingParties = '0,1';
    const generated = await shortChain.generateMultipleTransactions(
      'e4'.repeat(32),
      TransactionType.payment,
      [
        {
          address: receiver.account,
          assets: { nativeToken: 1000000000n, tokens: [] },
        },
      ],
      [],
      [],
    );
    const held = await shortChain.signTransaction(generated[0], 2);
    const params = JSON.parse(Serializer.deserialize(held.txBytes).cmd).meta;
    check(
      `a signed payout with a time to live of ${EXPIRY_TTL} s is held back and counts as valid`,
      (await shortChain.isTxValid(held, SigningStatus.Signed)).isValid,
    );
    const deadline = params.creationTime + EXPIRY_TTL + EXPIRY_MARGIN;
    const end = Date.now() + WAIT_MS;
    while (Date.now() < end && (await network.getChainTime()) <= deadline)
      await sleep(POLL_MS);
    const validity = await shortChain.isTxValid(held, SigningStatus.Signed);
    check(
      'after its time to live the guard-side chain reports it invalid',
      !validity.isValid &&
        validity.details?.reason === 'time to live has ended',
      validity.details ?? 'still valid',
    );
    let lateRefused = false;
    try {
      await network.submitTransaction(Serializer.deserialize(held.txBytes));
    } catch {
      lateRefused = true;
    }
    if (!lateRefused) {
      // accepted into the queue: it must still never be mined
      await sleep(POLL_MS * 5);
      lateRefused = (await poll(held.txId)) === undefined;
    }
    check('the node no longer mines the expired payout', lateRefused);
    check(
      'the receiver balance is unchanged by the expired payout',
      (await network.getAddressBalanceForNativeToken(receiver.account)) <
        receiverKda + 1n,
    );
  } catch (e) {
    check('expiry check runs', false, `${e}`);
  }

  facts.heightAtEnd = await network.getHeight();
  return finish();
};

main().catch((e) => {
  console.log(`\nUnexpected error: ${e?.stack ?? e}`);
  finish(`unexpected error: ${e}`);
});
