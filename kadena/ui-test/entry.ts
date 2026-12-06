// Signing test page for the Kadena wallet packages of the Rosen website.
// It runs the same code as the packages: the lock builder and the checker
// of the wallet's answer. Nothing is sent before the last button.
import {
  buildLockCommand,
  hashCommand,
  readWalletSignature,
  type SignedLockTx,
  type UnsignedLockTx,
} from '../../upstream/ui/networks/kadena/src/command';

const NETWORK_ID = 'mainnet01';
const CHAIN_ID = '2';
const API = 'https://api.chainweb-community.org/chainweb/0.0/mainnet01';
const PACT_API = `${API}/chain/${CHAIN_ID}/pact/api/v1`;
// the wallet of the 4 Dec demonstration; its key is on the devnet server,
// so what is sent here can be refunded with the demonstration package
const BRIDGE = 'k:a719ef6a5834728992b53b1d99af590c2f78e0ed15a4c40288c137987fbdcf18';
// placeholder Ergo address nobody holds the key of (same as on 4 Dec)
const ERGO_ADDRESS = '9gxSs3AzrDrcXPE9J1KzUEjrbtZYQsepG1v51hv1gG4fwcsH7t9';

type Provider = { isKadena?: boolean; request(args: Record<string, unknown>): Promise<unknown> };
const provider = (): Provider | undefined => (window as unknown as { kadena?: Provider }).kadena;

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const report: unknown[] = [];
const log = (title: string, detail?: unknown) => {
  report.push({ at: new Date().toISOString(), title, detail });
  const line = document.createElement('div');
  line.className = 'line';
  line.textContent = `${title}${detail === undefined ? '' : `\n${typeof detail === 'string' ? detail : JSON.stringify(detail, null, 1)}`}`;
  $('log').appendChild(line);
  ($('report') as HTMLTextAreaElement).value = JSON.stringify(
    { page: 'rosen-kadena-wallet-test', userAgent: navigator.userAgent, steps: report },
    null,
    1,
  );
};
const enable = (id: string, on = true) => (($(id) as HTMLButtonElement).disabled = !on);
const fail = (step: string, error: unknown) =>
  log(`FAILED: ${step}`, error instanceof Error ? error.message : error);

let account: { account: string; publicKey: string } | undefined;
let unsigned: UnsignedLockTx | undefined;
let signed: SignedLockTx | undefined;

const ask = (method: string, data?: Record<string, unknown>) =>
  provider()!.request({
    method,
    networkId: NETWORK_ID,
    ...(data ? { data: { networkId: NETWORK_ID, ...data } } : {}),
  });

const readAccount = (answer: unknown) => {
  const a = answer as Record<string, Record<string, unknown>> & { status?: string };
  if (!a || a.status !== 'success') return undefined;
  for (const holder of [a.wallet, a.account]) {
    if (holder && typeof holder.account === 'string' && typeof holder.publicKey === 'string')
      return {
        account: holder.account,
        publicKey: holder.publicKey.replace(/^k:/, '').toLowerCase(),
      };
  }
  return undefined;
};

const local = async (code: string) => {
  const cmd = JSON.stringify({
    networkId: NETWORK_ID,
    payload: { exec: { code, data: {} } },
    signers: [],
    meta: { chainId: CHAIN_ID, sender: '', gasLimit: 100000, gasPrice: 1e-8, ttl: 600, creationTime: Math.floor(Date.now() / 1000) - 60 },
    nonce: `rosen:read:${Date.now()}`,
  });
  const res = await fetch(`${PACT_API}/local?preflight=false&signatureVerification=false`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cmd, hash: hashCommand(cmd), sigs: [] }),
  });
  return (await res.json()).result;
};

$('connect').onclick = async () => {
  try {
    const p = provider();
    log('Browser', navigator.userAgent);
    if (!p?.isKadena || typeof p.request !== 'function')
      throw Error('No Kadena wallet was found on this page (window.kadena is missing).');
    log('Wallet object found', { isKadena: p.isKadena, linxBrowser: /linx/i.test(navigator.userAgent) });
    const connected = await ask('kda_connect');
    log('Answer to kda_connect', connected);
    let found = readAccount(connected);
    for (const method of ['kda_requestAccount', 'kda_checkStatus']) {
      try {
        const answer = await ask(method);
        log(`Answer to ${method}`, answer);
        found = found ?? readAccount(answer);
      } catch (error) {
        log(`${method} is not supported`, error instanceof Error ? error.message : String(error));
      }
    }
    if (!found) throw Error('The wallet shared no account and public key.');
    account = found;
    const balance = await local(
      `(format "{}" [(try -1.0 (coin.get-balance ${JSON.stringify(account.account)}))])`,
    );
    log('Connected', { ...account, balanceOnChain2: balance?.data });
    $('account').textContent = `${account.account}\nBalance on chain 2: ${balance?.data} KDA`;
    enable('build');
  } catch (error) {
    fail('connect', error);
  }
};

$('build').onclick = () => {
  try {
    const amount = ($('amount') as HTMLInputElement).value.trim();
    const now = Math.floor(Date.now() / 1000);
    const cmd = buildLockCommand({
      networkId: NETWORK_ID,
      chainId: CHAIN_ID,
      module: 'coin',
      fromAddress: account!.account,
      publicKey: account!.publicKey,
      lockAddress: BRIDGE,
      amount: /\./.test(amount) ? amount : `${amount}.0`,
      toChain: 'ergo',
      toAddress: ERGO_ADDRESS,
      networkFee: '1000000',
      bridgeFee: '3000000',
      creationTime: now - 60,
      nonce: `rosen:lock:${now}`,
    });
    unsigned = { cmd, hash: hashCommand(cmd), publicKey: account!.publicKey };
    signed = undefined;
    log('Lock built (valid for 15 minutes)', { code: JSON.parse(cmd).payload.exec.code, hash: unsigned.hash });
    enable('sign');
    enable('trial', false);
    enable('send', false);
  } catch (error) {
    fail('build', error);
  }
};

$('sign').onclick = async () => {
  try {
    const answer = await ask('kda_requestQuickSign', {
      commandSigDatas: [{ cmd: unsigned!.cmd, sigs: [{ pubKey: unsigned!.publicKey, sig: null }] }],
    });
    log('Answer to kda_requestQuickSign (raw)', answer);
    signed = readWalletSignature(unsigned!, answer);
    log('Signature accepted: it is a valid signature of your key over the lock', {
      hash: signed.hash,
      walletRewroteTheCommand: signed.cmd !== unsigned!.cmd,
    });
    enable('trial');
  } catch (error) {
    fail('sign', error);
  }
};

$('trial').onclick = async () => {
  try {
    const res = await fetch(`${PACT_API}/local?preflight=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(signed),
    });
    const text = await res.text();
    let data: any = text;
    try {
      data = JSON.parse(text);
    } catch {
      /* the node answered with plain text */
    }
    const result = data?.preflightResult?.result ?? data?.result;
    log('Trial run on the node (nothing sent)', { http: res.status, result: result ?? data, gas: data?.preflightResult?.gas });
    if (res.status === 200 && result?.status === 'success') enable('send');
  } catch (error) {
    fail('trial run', error);
  }
};

$('send').onclick = async () => {
  try {
    const amount = JSON.parse(signed!.cmd).signers[0].clist[1].args[2].decimal;
    if (!confirm(`Send ${amount} KDA for real on mainnet to the test bridge wallet?`)) return;
    enable('send', false);
    const res = await fetch(`${PACT_API}/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cmds: [signed] }),
    });
    const text = await res.text();
    log('Answer to send', { http: res.status, body: text.slice(0, 400) });
    if (res.status === 200) {
      const link = document.createElement('a');
      link.href = `https://kadenascan.com/transactions/${signed!.hash}`;
      link.textContent = link.href;
      link.target = '_blank';
      $('result').textContent = 'Sent. It is mined in about a minute: ';
      $('result').appendChild(link);
      log('SENT', { requestKey: signed!.hash });
    }
  } catch (error) {
    fail('send', error);
  }
};

$('copy').onclick = async () => {
  const area = $('report') as HTMLTextAreaElement;
  area.select();
  try {
    await navigator.clipboard.writeText(area.value);
  } catch {
    document.execCommand('copy');
  }
  $('copy').textContent = 'Copied';
};
