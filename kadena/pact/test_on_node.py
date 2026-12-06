#!/usr/bin/env python3
"""Tests wrapped-token.pact with the Pact engine of a live Kadena node.

Each scenario is one command which deploys the module under a random name in
the `free` namespace and then runs some calls. The command is sent to the
node's /local endpoint with signature verification off, so the node compiles
and runs it against the live chain state and returns the result, but nothing
is submitted and nothing is deployed. Every scenario starts from a fresh
deployment.

A scenario states which accounts "sign" (with which capabilities) and whether
it must succeed (with which result) or fail (with which message).

An attempt to upgrade or write to the tables of this module from a later
transaction needs two separate transactions, so it cannot be simulated here.
The same governance pattern is checked on the chain's own `coin` module instead,
and the direct test belongs to the devnet tests.

Usage: test_on_node.py [node url]
"""
import base64, hashlib, json, secrets, subprocess, sys, time
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from render import render  # noqa: E402

NODE = sys.argv[1] if len(sys.argv) > 1 else 'https://api.chainweb-community.org/chainweb/0.0/mainnet01'
CHAIN = '2'
NETWORK = NODE.rstrip('/').split('/')[-1]

BRIDGE_KEY, USER_KEY, OTHER_KEY = 'b1' * 32, 'c2' * 32, 'd3' * 32
BRIDGE, USER, OTHER = 'k:' + BRIDGE_KEY, 'k:' + USER_KEY, 'k:' + OTHER_KEY
SUPPLY, DECIMALS = '1000000.0', '9'


def keyset(key):
    return {'keys': [key], 'pred': 'keys-all'}


def local(code, signers, data):
    cmd = json.dumps({
        'networkId': NETWORK,
        'payload': {'exec': {'code': code, 'data': data}},
        'signers': signers,
        'meta': {'chainId': CHAIN, 'sender': BRIDGE, 'gasLimit': 150000, 'gasPrice': 1e-8, 'ttl': 600,
                 'creationTime': int(time.time()) - 60},
        'nonce': 'rosen-wrapped-token-test',
    }, separators=(',', ':'))
    digest = hashlib.blake2b(cmd.encode(), digest_size=32).digest()
    body = {'cmd': cmd, 'hash': base64.urlsafe_b64encode(digest).decode().rstrip('='),
            'sigs': [{'sig': '00' * 64} for _ in signers]}
    out = subprocess.run(
        ['curl', '-sS', '-m', '60', '-X', 'POST', '-H', 'Content-Type: application/json', '--data-binary',
         json.dumps(body), f'{NODE}/chain/{CHAIN}/pact/api/v1/local?preflight=false&signatureVerification=false'],
        capture_output=True, text=True).stdout
    try:
        return json.loads(out, parse_float=Decimal)
    except json.JSONDecodeError:
        raise SystemExit(f'unexpected response of the node: {out[:300]}')


def plain(value):
    """Converts numbers of a result to text, so that they can be compared exactly."""
    if isinstance(value, bool) or value is None or isinstance(value, str):
        return value
    if isinstance(value, (int, Decimal)):
        text = format(Decimal(value), 'f')
        return text.rstrip('0').rstrip('.') if '.' in text else text
    if isinstance(value, list):
        return [plain(item) for item in value]
    if isinstance(value, dict):
        if set(value) in ({'decimal'}, {'int'}):
            return plain(Decimal(str(next(iter(value.values())))))
        return {key: plain(item) for key, item in value.items()}
    return value


def signer(key, *capabilities):
    return {'pubKey': key, 'clist': [{'name': name, 'args': list(args)} for name, args in capabilities]}


def transfer_cap(module, sender, receiver, amount):
    return (f'{module}.TRANSFER', (sender, receiver, {'decimal': amount}))


def run(name, calls, signers=None, expect=None, fail=None, bridge_guard_key=BRIDGE_KEY, events=None, deploy_first=True):
    module_name = 'rosen-wt-' + secrets.token_hex(4)
    module = f'free.{module_name}'
    deploy = render('free', module_name, BRIDGE, SUPPLY, DECIMALS)
    if not deploy_first:
        code = calls(module, deploy)
    else:
        code = deploy + '\n' + calls(module, deploy) if calls else deploy
    result = local(code, [s(module) if callable(s) else s for s in (signers or [])],
                   {'bridge-guard': keyset(bridge_guard_key), 'user-guard': keyset(USER_KEY),
                    'other-guard': keyset(OTHER_KEY)})
    status = result['result']['status']
    if fail is not None:
        message = (result['result'].get('error') or {}).get('message', '')
        ok = status == 'failure' and fail.lower() in message.lower()
        detail = message[:110] if status == 'failure' else f'unexpectedly succeeded: {plain(result["result"].get("data"))}'
    else:
        data = plain(result['result'].get('data'))
        ok = status == 'success' and (expect is None or data == expect)
        if ok and events is not None:
            got = [(e['name'], plain(e['params'])) for e in result.get('events') or []]
            ok = got == events
            detail = f'events {got}' if not ok else f'{data}'
        else:
            detail = f'{data}' if status == 'success' else (result['result'].get('error') or {}).get('message', '')[:140]
    print(f"{'PASS' if ok else 'FAIL'}  {name}\n      {detail}")
    return ok


def main():
    results = []
    add = lambda *args, **kwargs: results.append(run(*args, **kwargs))  # noqa: E731

    add('deployment creates the whole supply in the bridge wallet',
        lambda m, _: f'[({m}.get-balance "{BRIDGE}") ({m}.total-supply) ({m}.precision) (at \'guard ({m}.details "{BRIDGE}"))]',
        expect=['1000000', '1000000', '9', keyset(BRIDGE_KEY)],
        events=[('TRANSFER', ['', BRIDGE, '1000000'])])

    add('the bridge pays a user, creating the account',
        lambda m, _: f'({m}.transfer-create "{BRIDGE}" "{USER}" (read-keyset "user-guard") 12.5)'
                     f'[({m}.get-balance "{BRIDGE}") ({m}.get-balance "{USER}")]',
        signers=[lambda m: signer(BRIDGE_KEY, transfer_cap(m, BRIDGE, USER, '12.5'))],
        expect=['999987.5', '12.5'],
        events=[('TRANSFER', ['', BRIDGE, '1000000']), ('TRANSFER', [BRIDGE, USER, '12.5'])])

    add('a user sends tokens back to the bridge and to another user; the supply is unchanged',
        lambda m, _: f'({m}.transfer-create "{BRIDGE}" "{USER}" (read-keyset "user-guard") 12.5)'
                     f'({m}.transfer "{USER}" "{BRIDGE}" 2.5)'
                     f'({m}.transfer-create "{USER}" "{OTHER}" (read-keyset "other-guard") 0.000000001)'
                     f'(let ((b ({m}.get-balance "{BRIDGE}")) (u ({m}.get-balance "{USER}")) (o ({m}.get-balance "{OTHER}")))'
                     f' [b u o (+ b (+ u o))])',
        signers=[lambda m: signer(BRIDGE_KEY, transfer_cap(m, BRIDGE, USER, '12.5')),
                 lambda m: signer(USER_KEY, transfer_cap(m, USER, BRIDGE, '2.5'),
                                  transfer_cap(m, USER, OTHER, '0.000000001'))],
        expect=['999990', '9.999999999', '0.000000001', '1000000'])

    add('the supply cannot be created a second time',
        lambda m, _: f'({m}.init)',
        fail='')

    # Inside the transaction that deploys a module, the deployer has full rights
    # over it. This is how Pact works and it cannot be switched off, so the
    # deployment transaction must contain the rendered template and nothing
    # else. The scenario records the fact; README.md explains how to check a
    # deployment.
    add('caution: inside the deployment transaction the deployer can still write to the table',
        lambda m, _: f'(write {m}.accounts "{USER}" {{"balance": 999.0, "guard": (read-keyset "user-guard")}})',
        expect='Write succeeded')

    # From a later transaction nobody has those rights. This cannot be shown on
    # a module that only exists inside a simulation, so it is shown on the
    # chain's own `coin` module, which uses the same governance (enforce false).
    add('a module with this governance cannot be upgraded from a later transaction (shown on coin)',
        lambda m, _: '(module coin GOVERNANCE (defcap GOVERNANCE () true) (defun f () 1))',
        deploy_first=False, fail='non-upgradeab')

    add('its table cannot be written from a later transaction (shown on coin)',
        lambda m, _: f'(write coin.coin-table "{USER}" {{"balance": 999.0, "guard": (read-keyset "user-guard")}})',
        deploy_first=False, fail='Module admin is necessary')

    add('deployment fails when the guard is not the one of the bridge account',
        None, bridge_guard_key=OTHER_KEY,
        fail='does not belong to the bridge account')

    add('nobody but the owner can move tokens out of an account',
        lambda m, _: f'({m}.transfer-create "{BRIDGE}" "{OTHER}" (read-keyset "other-guard") 1.0)',
        signers=[lambda m: signer(OTHER_KEY, transfer_cap(m, BRIDGE, OTHER, '1.0'))],
        fail='keyset failure')

    add('a transfer needs its capability: a signature limited to another amount is not enough',
        lambda m, _: f'({m}.transfer-create "{BRIDGE}" "{USER}" (read-keyset "user-guard") 50.0)',
        signers=[lambda m: signer(BRIDGE_KEY, transfer_cap(m, BRIDGE, USER, '12.5'))],
        fail='')

    add('a user cannot send more than the balance',
        lambda m, _: f'({m}.transfer-create "{BRIDGE}" "{USER}" (read-keyset "user-guard") 12.5)'
                     f'({m}.transfer "{USER}" "{BRIDGE}" 12.500000001)',
        signers=[lambda m: signer(BRIDGE_KEY, transfer_cap(m, BRIDGE, USER, '12.5')),
                 lambda m: signer(USER_KEY, transfer_cap(m, USER, BRIDGE, '12.500000001'))],
        fail='Insufficient funds')

    add('an amount with more decimal places than the token has is rejected',
        lambda m, _: f'({m}.transfer-create "{BRIDGE}" "{USER}" (read-keyset "user-guard") 0.0000000001)',
        signers=[lambda m: signer(BRIDGE_KEY, transfer_cap(m, BRIDGE, USER, '0.0000000001'))],
        fail='precision')

    add('a zero amount is rejected',
        lambda m, _: f'({m}.transfer-create "{BRIDGE}" "{USER}" (read-keyset "user-guard") 0.0)',
        signers=[lambda m: signer(BRIDGE_KEY, transfer_cap(m, BRIDGE, USER, '0.0'))],
        fail='positive')

    add('a k: account cannot be created with the guard of another key',
        lambda m, _: f'({m}.transfer-create "{BRIDGE}" "{USER}" (read-keyset "other-guard") 1.0)',
        signers=[lambda m: signer(BRIDGE_KEY, transfer_cap(m, BRIDGE, USER, '1.0'))],
        fail='Reserved protocol guard violation')

    add('a payment to an existing account must name its guard',
        lambda m, _: f'({m}.transfer-create "{BRIDGE}" "{USER}" (read-keyset "user-guard") 1.0)'
                     f'({m}.transfer-create "{BRIDGE}" "{USER}" (read-keyset "other-guard") 1.0)',
        signers=[lambda m: signer(BRIDGE_KEY, transfer_cap(m, BRIDGE, USER, '2.0'))],
        fail='account guards do not match')

    add('the guard of a k: account cannot be rotated',
        lambda m, _: f'({m}.rotate "{BRIDGE}" (read-keyset "other-guard"))',
        signers=[lambda m: signer(BRIDGE_KEY, (f'{m}.ROTATE', (BRIDGE,)))],
        fail='unsafe for principal accounts')

    add('cross-chain transfers are not supported',
        lambda m, _: f'({m}.transfer-crosschain "{BRIDGE}" "{USER}" (read-keyset "user-guard") "0" 1.0)',
        signers=[lambda m: signer(BRIDGE_KEY)],
        fail='not supported')

    add('an empty account can be created and read',
        lambda m, _: f'({m}.create-account "{USER}" (read-keyset "user-guard")) ({m}.get-balance "{USER}")',
        expect='0')

    add('the balance of an unknown account cannot be read',
        lambda m, _: f'({m}.get-balance "{USER}")',
        fail='No value found in table')

    passed = sum(results)
    print(f'\n{passed} of {len(results)} scenarios passed')
    sys.exit(0 if passed == len(results) else 1)


if __name__ == '__main__':
    main()
