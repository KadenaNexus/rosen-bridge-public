#!/usr/bin/env python3
"""Checks a deployed wrapped token against the template, from on-chain data.

Usage:
  verify_deployment.py NODE NAMESPACE MODULE BRIDGE_ACCOUNT SUPPLY DECIMALS
                       [--network mainnet01] [--chain 2]

  NODE is the base of a Chainweb node up to the network, e.g.
  https://<host>/chainweb/0.0/mainnet01

Example:
  verify_deployment.py https://<host>/chainweb/0.0/mainnet01 \\
      free rosen-test-token k:<64 hex> 1000000.0 9

Inside the transaction that deploys a module the deployer has full rights
over it. So a token is trustworthy only if its deployment transaction holds
the rendered template and nothing else. This script does not take that
transaction from a link someone supplies: it asks the node which transaction
created the module, reads that transaction from its block, and compares.

It only reads and simulates. Nothing is signed or sent.

Exit code 0 means every check passed. On success it prints the module hash
to pin in the token map (extra.moduleHash).
"""
import argparse
import base64
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render import render  # noqa: E402

CHECKS = []


def check(name, passed, detail=''):
    CHECKS.append((name, bool(passed)))
    print(f"[{'PASS' if passed else 'FAIL'}] {name}" + (f': {detail}' if detail else ''))
    return bool(passed)


class DuplicateKey(ValueError):
    pass


def unique_pairs(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise DuplicateKey(key)
        out[key] = value
    return out


def b64url_decode(text):
    return base64.urlsafe_b64decode(text + '=' * (-len(text) % 4))


def hash_command(cmd):
    return base64.urlsafe_b64encode(hashlib.blake2b(cmd.encode(), digest_size=32).digest()).decode().rstrip('=')


class Node:
    def __init__(self, base, network, chain):
        self.base, self.network, self.chain = base.rstrip('/'), network, chain

    def request(self, path, body=None):
        request = urllib.request.Request(
            f'{self.base}{path}',
            data=None if body is None else json.dumps(body).encode(),
            headers={'Content-Type': 'application/json', 'Accept': 'application/json'},
            method='GET' if body is None else 'POST')
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read().decode()
        except urllib.error.HTTPError as error:
            raise RuntimeError(f'{path}: HTTP {error.code}: {error.read().decode()[:200]}') from None

    def local(self, code, data=None):
        """runs code on the node without sending it; returns the result object"""
        cmd = json.dumps({
            'networkId': self.network,
            'payload': {'exec': {'code': code, 'data': data or {}}},
            'signers': [],
            'meta': {'chainId': self.chain, 'sender': '', 'gasLimit': 150000, 'gasPrice': 1e-8, 'ttl': 600,
                     'creationTime': int(time.time()) - 60},
            'nonce': f'verify-deployment-{time.time_ns()}',
        })
        text = self.request(
            f'/chain/{self.chain}/pact/api/v1/local?preflight=false&signatureVerification=false',
            {'cmd': cmd, 'hash': hash_command(cmd), 'sigs': []})
        return json.loads(text)['result']

    def read(self, code):
        result = self.local(code)
        if result.get('status') != 'success':
            raise RuntimeError(f"the node failed to run {code}: {result.get('error', {}).get('message')}")
        return result['data']

    def poll(self, request_key):
        return json.loads(self.request(f'/chain/{self.chain}/pact/api/v1/poll', {'requestKeys': [request_key]})) \
            .get(request_key)

    def canonical_block(self, height):
        """the block of a height on the branch that ends at the current cut"""
        tip = json.loads(self.request('/cut'))['hashes'][self.chain]['hash']
        page = json.loads(self.request(
            f'/chain/{self.chain}/block/branch?minheight={height}&maxheight={height}', {'lower': [], 'upper': [tip]}))
        items = page.get('items', [])
        return items[0] if len(items) == 1 else None


def pact_number(value):
    if isinstance(value, dict):
        value = value.get('decimal', value.get('int'))
    return Decimal(str(value))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('node')
    parser.add_argument('namespace')
    parser.add_argument('module')
    parser.add_argument('bridge_account')
    parser.add_argument('supply')
    parser.add_argument('decimals')
    parser.add_argument('--network', default='mainnet01')
    parser.add_argument('--chain', default='2')
    args = parser.parse_args()

    expected_code = render(args.namespace, args.module, args.bridge_account, args.supply, args.decimals)
    name = f'{args.namespace}.{args.module}'
    bridge_key = args.bridge_account[2:]
    node = Node(args.node, args.network, args.chain)
    print(f'Token {name} on {args.network}, chain {args.chain}\n')

    # 1. the module, and the transaction that created it, as the node reports them
    described = node.read(f'(describe-module "{name}")')
    module_hash, tx_hash = described.get('hash'), described.get('tx_hash')
    check('the module exists and implements fungible-v2', 'fungible-v2' in described.get('interfaces', []))
    if not check('the node names the transaction that created the module', isinstance(tx_hash, str) and tx_hash,
                 str(tx_hash)):
        return finish(None)

    # 2. that transaction, read from its block on the canonical chain
    polled = node.poll(tx_hash)
    if not check('the deployment transaction was mined successfully',
                 bool(polled) and polled.get('result', {}).get('status') == 'success'):
        return finish(None)
    height, block_hash = polled['metaData']['blockHeight'], polled['metaData']['blockHash']
    block = node.canonical_block(height)
    on_chain = block is not None and block['header']['hash'] == block_hash
    if not check('its block is on the canonical chain', on_chain, f'block {height}'):
        return finish(None)
    found = None
    for transaction, output in block['payloadWithOutputs']['transactions']:
        raw = b64url_decode(transaction).decode()
        if json.loads(raw)['hash'] == tx_hash:
            found = (json.loads(raw), json.loads(b64url_decode(output).decode()))
    if not check('the deployment transaction is in that block', found is not None):
        return finish(None)
    transaction, output = found
    cmd_text = transaction['cmd']
    check('the hash of the transaction is the hash of its command', hash_command(cmd_text) == tx_hash)
    try:
        cmd = json.loads(cmd_text, object_pairs_hook=unique_pairs)
        unique = True
    except DuplicateKey as error:
        cmd, unique = json.loads(cmd_text), False
        print(f'       repeated key: {error}')
    check('the command has no repeated key (so it has one meaning)', unique)
    payload = cmd.get('payload', {})
    check('the command is a plain exec command', set(payload) == {'exec'} and set(payload['exec']) == {'code', 'data'})

    # 3. the one rule: the rendered template and nothing else
    code = payload.get('exec', {}).get('code')
    same = code == expected_code
    check('the code of the deployment is the rendered template, character for character', same,
          '' if same else first_difference(expected_code, code))
    expected_data = {'bridge-guard': {'keys': [bridge_key], 'pred': 'keys-all'}}
    check('the data of the deployment is the guard of the bridge wallet and nothing else',
          payload.get('exec', {}).get('data') == expected_data)

    # 4. what the deployment did
    events = output.get('events', [])
    token_events = [e for e in events if module_name(e) == name]
    other = [e for e in events if module_name(e) not in (name, 'coin')]
    supply = Decimal(args.supply)
    created = (len(token_events) == 1 and token_events[0]['name'] == 'TRANSFER'
               and token_events[0]['params'][0] == '' and token_events[0]['params'][1] == args.bridge_account
               and pact_number(token_events[0]['params'][2]) == supply)
    check('the deployment created the whole supply in the bridge wallet, once', created)
    check('the deployment emitted no event of another module (gas aside)', not other)
    deployed_hash = token_events[0]['moduleHash'] if token_events else None
    check('the module on chain is the one that transaction created', deployed_hash == module_hash, str(module_hash))

    # 5. the settings the bridge relies on
    precision = pact_number(node.read(f'({name}.precision)'))
    check('precision on chain equals the decimals given', precision == int(args.decimals), str(precision))
    total = Decimal(str(node.read(f'(format "{{}}" [({name}.total-supply)])')))
    check('total supply on chain equals the supply given', total == supply, str(total))

    # 6. later changes are refused (simulated, nothing is sent)
    keyset = {'bridge-guard': {'keys': [bridge_key], 'pred': 'keys-all'}}
    attempts = [
        ('deploying the same module again', expected_code, keyset, 'cannot be upgraded'),
        ('upgrading the module with a larger supply',
         render(args.namespace, args.module, args.bridge_account, str(supply * 2).rstrip('0') + '0'
                if '.' in str(supply * 2) else f'{supply * 2}.0', args.decimals), keyset, 'cannot be upgraded'),
        ('writing to the token table directly',
         f'(write {name}.accounts "{args.bridge_account}" {{ "balance": 1.0, "guard": (read-keyset "bridge-guard") }})',
         keyset, 'Module admin'),
        ('creating the supply a second time', f'({name}.init)', keyset, ''),
    ]
    for label, attempt_code, data, wanted in attempts:
        result = node.local(attempt_code, data)
        message = str(result.get('error', {}).get('message', ''))
        refused = result.get('status') == 'failure' and wanted in message
        check(f'{label} is refused', refused, message[:110] if result.get('status') == 'failure' else 'NOT refused')

    return finish(module_hash)


def module_name(event):
    module = event.get('module', {})
    return f"{module['namespace']}.{module['name']}" if module.get('namespace') else module.get('name')


def first_difference(expected, actual):
    if not isinstance(actual, str):
        return 'the deployment has no code'
    for index, (a, b) in enumerate(zip(expected, actual)):
        if a != b:
            line = expected.count('\n', 0, index) + 1
            return f'first difference at line {line}: template {expected[index:index + 40]!r}, chain {actual[index:index + 40]!r}'
    return f'lengths differ: template {len(expected)}, chain {len(actual)} characters'


def finish(module_hash):
    failed = [name for name, passed in CHECKS if not passed]
    print()
    if failed or module_hash is None:
        print(f'NOT VERIFIED: {len(failed)} of {len(CHECKS)} checks failed')
        return 1
    print(f'VERIFIED: {len(CHECKS)} checks passed')
    print(f'Pin in the token map: "extra": {{ "moduleHash": "{module_hash}" }}')
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (RuntimeError, urllib.error.URLError, KeyError, ValueError) as error:
        print(f'\nNOT VERIFIED: {error}')
        sys.exit(1)
