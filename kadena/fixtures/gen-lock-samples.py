#!/usr/bin/env python3
"""Builds sample lock transactions and asks a Kadena node to simulate them.

Each command is sent to the node's /local endpoint (preflight on, signature
verification off), so the node runs it against the live chain state, including
the gas payment, and returns the real result and events without anything being
submitted. The accounts used are
existing mainnet accounts; they are only read, never charged.

Output: lock-samples/<name>.json = { name, tx: {hash, cmd, sigs}, output }
"""
import base64, hashlib, json, subprocess, sys, time

NODE = 'https://api.chainweb-community.org/chainweb/0.0/mainnet01'
A = 'k:5fd26d2399244e1c476984d4db059f0c46558b7d8677243dbd8fd35722fa3c15'  # KDA holder (sender)
B = 'k:f775d85c9a7c6f9884d523afc16195db4df35c399309d70c489eaa72bf8f8aaf'  # stands in for the bridge wallet
C = 'k:1a5d8784761449de9fb74613832ec172e1ac7e1abad3683c6911bf05375fe0b6'  # unrelated receiver
H = 'k:01b69700f91e697b4df407796e8a87ecb743e634eb9bca5a93fa24e93e8b9725'  # kb-USDC holder
USDC = 'n_e595727b657fbbb3b8e362a05a7bb8d12865c1ff.kb-USDC'
ROSEN = {'to': 'ergo', 'toAddress': '9iMjQx8PzwBKXRvsFUJFJAPoy31znfEeBUGz8DRkcnJX4rJYjVd', 'networkFee': '1000000', 'bridgeFee': '3000000'}
CREATED = 1796150000

def dec(x): return {'decimal': x}
def local(sender, code, data, caps, nonce):
    cmd = json.dumps({'networkId': 'mainnet01', 'payload': {'exec': {'code': code, 'data': data}},
                      'signers': [{'pubKey': sender[2:], 'clist': caps}],
                      'meta': {'chainId': '2', 'sender': sender, 'gasLimit': 2500, 'gasPrice': 1e-7, 'ttl': 28800, 'creationTime': int(time.time()) - 60},
                      'nonce': nonce}, separators=(',', ':'))
    h = base64.urlsafe_b64encode(hashlib.blake2b(cmd.encode(), digest_size=32).digest()).decode().rstrip('=')
    body = {'cmd': cmd, 'hash': h, 'sigs': [{'sig': '00' * 64}]}
    r = subprocess.run(['curl', '-sS', '-m', '40', '-X', 'POST', '-H', 'Content-Type: application/json', '--data-binary', json.dumps(body),
                        NODE + '/chain/2/pact/api/v1/local?preflight=true&signatureVerification=false'], capture_output=True, text=True)
    return {'hash': h, 'cmd': cmd, 'sigs': body['sigs']}, r.stdout

gas = {'name': 'coin.GAS', 'args': []}
def t(mod, s, r, amt): return {'name': mod + '.TRANSFER', 'args': [s, r, dec(amt)]}
ks = lambda acct: {'keys': [acct[2:]], 'pred': 'keys-all'}
cases = {
 'kda-lock': (A, f'(coin.transfer "{A}" "{B}" 125.5)', {'rosen': ROSEN}, [gas, t('coin', A, B, '125.5')]),
 'kda-lock-16-digits': (A, f'(coin.transfer "{A}" "{B}" 6000.123456789012)', {'rosen': ROSEN}, [gas, t('coin', A, B, '6000.123456789012')]),
 'kda-lock-smallest-unit': (A, f'(coin.transfer "{A}" "{B}" 0.000000000001)', {'rosen': ROSEN}, [gas, t('coin', A, B, '0.000000000001')]),
 'token-lock': (H, f'({USDC}.transfer-create "{H}" "{B}" (read-keyset "ks") 1.5)', {'rosen': ROSEN, 'ks': ks(B)}, [gas, t(USDC, H, B, '1.5')]),
 'no-rosen-data': (A, f'(coin.transfer "{A}" "{B}" 125.5)', {}, [gas, t('coin', A, B, '125.5')]),
 'other-receiver': (A, f'(coin.transfer "{A}" "{C}" 125.5)', {'rosen': ROSEN}, [gas, t('coin', A, C, '125.5')]),
 'two-transfers': (A, f'(coin.transfer "{A}" "{B}" 1.0)(coin.transfer "{A}" "{B}" 2.0)', {'rosen': ROSEN}, [gas, t('coin', A, B, '3.0')]),
 'failed': (A, f'(coin.transfer "{A}" "{B}" 99999999.0)', {'rosen': ROSEN}, [gas, t('coin', A, B, '99999999.0')]),
}
for name, (sender, code, data, caps) in cases.items():
    tx, out = local(sender, code, data, caps, 'rosen-sample-' + name)
    # keep the node's exact text for the result, so that numbers are not re-encoded
    prefix = '{"preflightResult":'
    if not out.startswith(prefix): print(name, 'BAD RESPONSE', out[:200]); sys.exit(1)
    body, depth, end = out[len(prefix):], 0, None
    in_str = esc = False
    for i, ch in enumerate(body):
        if in_str:
            if esc: esc = False
            elif ch == '\\': esc = True
            elif ch == '"': in_str = False
        elif ch == '"': in_str = True
        elif ch == '{': depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0: end = i + 1; break
    out = body[:end]; res = json.loads(out)
    json.dump({'name': name, 'tx': tx, 'outputRaw': out}, open(f'lock-samples/{name}.json', 'w'), indent=1)
    print(f"{name:26s} {res['result']['status']:8s} gas {res['gas']:5d} events {len(res.get('events') or [])}", (res['result'].get('error') or {}).get('message', '')[:70])
