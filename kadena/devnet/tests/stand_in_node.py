#!/usr/bin/env python3
"""A stand-in for a Chainweb devnet node, for testing the devnet run package
before it is taken to the real devnet.

It serves the endpoints the Kadena packages call (cut, headers, branches,
payloads, local, send, poll), checks hashes, signatures, time to live and
duplicates of submitted commands like a node does, and "mines" a block every
BLOCK_SECONDS. It does NOT run Pact: it recognises the few command shapes of
the devnet run (transfers, the token template, the attack commands) and answers
them with fixed rules. So a pass against this file shows that the package is
wired correctly, and nothing about how a real node behaves.

Usage: stand_in_node.py [port]
"""
import base64, hashlib, json, os, re, sys, threading, time
from decimal import Decimal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

NET = os.environ.get('STAND_IN_NETWORK', 'development')
BLOCK_SECONDS = 0.4
SENDER_PUB = '368820f80c324bbc7c2b0610688a7da43e39f91d118732671cd9c7500ff43cca'
MINER = 'k:' + 'f0' * 32
COIN_HASH = 'klFkrLfpyLW-M3xjVPSdqXEMgxPPJibRt_D6qiBws6s'

lock = threading.RLock()
balances = {'coin': {'sender00': Decimal('100000000')}}     # module -> account -> balance
keys = {'sender00': SENDER_PUB}                             # account -> key that owns it
modules = {'coin': {'hash': COIN_HASH, 'precision': 12, 'supply': None}}
def first_wins(pairs):
    out = {}
    for key, value in pairs:
        out.setdefault(key, value)
    return out


def parse_cmd(text):
    # as measured on a real node (7 Dec 2026): when a JSON object has the same
    # key twice, the node keeps the first value. Python and JavaScript keep
    # the last.
    return json.loads(text, object_pairs_hook=first_wins)


blocks, by_hash, by_payload = [], {}, {}
pending, mined, seen = [], {}, set()
tx_counter = [1000]


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip('=')


def digest(text: str) -> str:
    return b64(hashlib.blake2b(text.encode(), digest_size=32).digest())


def num(value: Decimal) -> str:
    text = format(value, 'f')
    return text.rstrip('0').rstrip('.') if '.' in text else text


class Raw(str):
    """Text placed into JSON output as it is (for exact decimal numbers)."""


def dumps(value) -> str:
    if isinstance(value, Raw):
        return value
    if isinstance(value, Decimal):
        return num(value)
    if isinstance(value, dict):
        return '{' + ','.join(json.dumps(k) + ':' + dumps(v) for k, v in value.items()) + '}'
    if isinstance(value, list):
        return '[' + ','.join(dumps(v) for v in value) + ']'
    return json.dumps(value)


class Failure(Exception):
    pass


def event(module, sender, receiver, amount, module_hash=None):
    namespace, _, name = module.rpartition('.')
    return {'name': 'TRANSFER', 'module': {'namespace': namespace or None, 'name': name},
            'moduleHash': module_hash or modules[module]['hash'], 'params': [sender, receiver, amount]}


def signed_for(cmd, account, capability):
    """Did the owner of the account sign, unrestricted or with this capability?"""
    owner = keys.get(account)
    for signer in cmd['signers']:
        if signer['pubKey'] != owner:
            continue
        clist = signer.get('clist')
        if clist is None:
            return True
        for cap in clist:
            if cap['name'] != capability[0]:
                continue
            args = [Decimal(str(a['decimal'])) if isinstance(a, dict) else a for a in cap['args']]
            if args[:2] == list(capability[1][:2]) and (len(args) < 3 or args[2] >= capability[1][2]):
                return True
    return False


def move(state, cmd, module, sender, receiver, amount, guard_key, events):
    if module not in state['modules']:
        raise Failure(f'Cannot resolve {module}.transfer')
    ledger = state['balances'][module]
    if sender not in ledger:
        raise Failure(f'No value found in table {module}_accounts for key: {sender}')
    if not signed_for(cmd, sender, (f'{module}.TRANSFER', (sender, receiver, amount))):
        raise Failure('Keyset failure (keys-all): [' + (keys.get(sender) or '')[:8] + '...]')
    if amount <= 0 or -amount.as_tuple().exponent > state['modules'][module]['precision']:
        raise Failure('Positive amount with valid precision required')
    if ledger[sender] < amount:
        raise Failure('Insufficient funds')
    if receiver not in ledger:
        if guard_key is None:
            raise Failure(f'No value found in table {module}_accounts for key: {receiver}')
        if receiver.startswith('k:') and receiver[2:] != guard_key:
            raise Failure('Single-key account protocol violation')
        ledger[receiver] = Decimal(0)
        keys.setdefault(receiver, guard_key)
    ledger[sender] -= amount
    ledger[receiver] += amount
    events.append(event(module, sender, receiver, amount))


TRANSFER = re.compile(r'\(([\w.-]+)\.transfer(-create)? "([^"]*)" "([^"]*)" (?:\(read-keyset "([^"]+)"\) )?([0-9.]+)\)')


def run(cmd, state):
    """Runs the code of a command on a copy of the state. Returns (data, events)."""
    code, data = cmd['payload']['exec']['code'], cmd['payload']['exec'].get('data') or {}
    events = []
    if '(module ' in code:
        name = 'free.' + re.search(r'\(module ([\w-]+) GOVERNANCE', code).group(1)
        if name in state['modules']:
            raise Failure('This module cannot be upgraded')
        bridge = re.search(r'BRIDGE_ACCOUNT:string "([^"]+)"', code).group(1)
        supply = Decimal(re.search(r'SUPPLY:decimal ([0-9.]+)', code).group(1))
        precision = int(re.search(r'DECIMALS:integer ([0-9]+)', code).group(1))
        if data.get('bridge-guard', {}).get('keys') != [bridge[2:]]:
            raise Failure('The given guard does not belong to the bridge account')
        state['modules'][name] = {'hash': digest(code), 'precision': precision, 'supply': supply}
        state['balances'][name] = {bridge: supply}
        keys.setdefault(bridge, bridge[2:])
        events.append(event(name, '', bridge, supply, digest(code)))
        return 'Supply created in the bridge wallet', events
    if code.startswith('(write '):
        raise Failure('This module cannot be upgraded')
    if re.fullmatch(r'\([\w.-]+\.init\)', code):
        raise Failure('Database exception: Insert: row found for key')
    tried = re.fullmatch(r'\(try false (.+)\)', code)
    if tried and TRANSFER.fullmatch(tried.group(1)):
        # as on a real node: the failure is caught, and when the failure is a
        # lack of funds the transfer event has already been emitted
        module, create, sender, receiver, ks, amount = TRANSFER.fullmatch(tried.group(1)).groups()
        trial = {'modules': state['modules'], 'balances': {k: dict(v) for k, v in state['balances'].items()}}
        try:
            move(trial, cmd, module, sender, receiver, Decimal(amount), None, [])
        except Failure as failure:
            if str(failure) == 'Insufficient funds':
                events.append(event(module, sender, receiver, Decimal(amount)))
            return False, events
        raise Failure('the stand-in node only knows a try around a transfer that fails')
    transfers = TRANSFER.findall(code)
    if transfers and TRANSFER.sub('', code).strip() == '':
        for module, create, sender, receiver, ks, amount in transfers:
            guard_key = (data.get(ks) or {}).get('keys', [None])[0] if create else None
            move(state, cmd, module, sender, receiver, Decimal(amount), guard_key, events)
        return 'Write succeeded', events
    found = re.fullmatch(r'\{"balance": \(([\w.-]+)\.get-balance "([^"]+)"\), "precision": \(\1\.precision\)\}', code)
    if found:
        module, account = found.groups()
        if module not in state['modules']:
            raise Failure(f'Cannot resolve {module}.get-balance')
        if account not in state['balances'][module]:
            raise Failure(f'No value found in table {module}_accounts for key: {account}')
        return {'balance': state['balances'][module][account], 'precision': {'int': state['modules'][module]['precision']}}, events
    found = re.fullmatch(r'\(([\w.-]+)\.get-balance "([^"]+)"\)', code)
    if found:
        module, account = found.groups()
        if account not in state['balances'].get(module, {}):
            raise Failure(f'No value found in table {module}_accounts for key: {account}')
        return state['balances'][module][account], events
    found = re.fullmatch(r'\(at \'hash \(describe-module "([^"]+)"\)\)', code)
    if found:
        if found.group(1) not in state['modules']:
            raise Failure(f'Cannot find module: {found.group(1)}')
        return state['modules'][found.group(1)]['hash'], events
    found = re.fullmatch(r'\(([\w.-]+)\.precision\)', code)
    if found:
        if found.group(1) not in state['modules']:
            raise Failure(f'Cannot resolve {found.group(1)}.precision')
        return {'int': state['modules'][found.group(1)]['precision']}, events
    found = re.fullmatch(r'\(([\w.-]+)\.total-supply\)', code)
    if found:
        return state['modules'][found.group(1)]['supply'], events
    raise Failure(f'the stand-in node does not know this code: {code[:80]}')


def snapshot():
    return {'balances': {m: dict(a) for m, a in balances.items()}, 'modules': dict(modules)}


def execute(body, height, block_hash, block_time):
    """Mines one command: gas is always paid, the rest only on success."""
    cmd = parse_cmd(body['cmd'])
    meta = cmd['meta']
    gas = 9135 if '(module ' in cmd['payload']['exec']['code'] else 300
    cost = Decimal(str(meta['gasPrice'])) * gas
    state = snapshot()
    try:
        data, events = run(cmd, state)
        result = {'status': 'success', 'data': data}
        tx_counter[0] += 1
        tx_id = tx_counter[0]
    except Failure as failure:
        state, events, tx_id = snapshot(), [], None
        result = {'status': 'failure', 'error': {'message': str(failure), 'type': 'TxFailure', 'info': '', 'callStack': []}}
    state['balances']['coin'][meta['sender']] -= cost
    state['balances']['coin'][MINER] = state['balances']['coin'].get(MINER, Decimal(0)) + cost
    events.append(event('coin', meta['sender'], MINER, cost))
    balances.clear(); balances.update(state['balances'])
    modules.clear(); modules.update(state['modules'])
    return {'gas': gas, 'result': result, 'reqKey': body['hash'], 'logs': 'log', 'events': events,
            'metaData': {'blockTime': block_time, 'prevBlockHash': 'p', 'blockHash': block_hash, 'blockHeight': height},
            'continuation': None, 'txId': tx_id}


def mine():
    with lock:
        height = len(blocks)
        parent = blocks[-1]['header']['hash'] if blocks else b64(b'\0' * 32)
        block_time = int(time.time() * 1_000_000)
        block_hash = digest(f'block-{height}-{block_time}')
        now = block_time // 1_000_000
        chosen = [b for b in pending if parse_cmd(b['cmd'])['meta']['creationTime'] <= now]
        transactions = []
        for body in chosen:
            pending.remove(body)
            meta = parse_cmd(body['cmd'])['meta']
            if now >= meta['creationTime'] + meta['ttl']:
                continue        # expired while waiting: never mined
            output = execute(body, height, block_hash, block_time)
            mined[body['hash']] = output
            transactions.append([b64(json.dumps(body).encode()), b64(dumps(output).encode())])
        payload_hash = digest(f'payload-{height}-{block_time}')
        header = {'hash': block_hash, 'parent': parent, 'height': height, 'creationTime': block_time,
                  'payloadHash': payload_hash, 'chainId': 0, 'chainwebVersion': NET}
        block = {'header': header, 'payloadWithOutputs': {'transactions': transactions, 'payloadHash': payload_hash}}
        blocks.append(block)
        by_hash[block_hash] = block
        by_payload[payload_hash] = block


def miner():
    while True:
        mine()
        time.sleep(BLOCK_SECONDS)


def validate(body):
    """The checks of a node on a submitted command. Returns an error text or None."""
    if digest(body['cmd']) != body['hash']:
        return 'Invalid transaction hash'
    cmd = parse_cmd(body['cmd'])
    if len(body['sigs']) != len(cmd['signers']):
        return 'Invalid transaction sigs'
    raw = base64.urlsafe_b64decode(body['hash'] + '=')
    for sig, signer in zip(body['sigs'], cmd['signers']):
        try:
            Ed25519PublicKey.from_public_bytes(bytes.fromhex(signer['pubKey'])).verify(bytes.fromhex(sig['sig']), raw)
        except Exception:
            return 'Invalid transaction sigs'
    meta = cmd['meta']
    now = blocks[-1]['header']['creationTime'] // 1_000_000
    if cmd['networkId'] != NET:
        return 'Transaction metadata (chain id, chainweb version) conflicts with this endpoint'
    if now >= meta['creationTime'] + meta['ttl']:
        return 'Transaction time-to-live is expired'
    if meta['creationTime'] > now + 95:
        return 'Transaction time is invalid or TTL is expired'
    if body['hash'] in seen:
        return 'Transaction already exists on chain'
    if not signed_for(cmd, meta['sender'], ('coin.GAS', ())) and \
            not any(s['pubKey'] == keys.get(meta['sender']) for s in cmd['signers']):
        return 'Attempt to buy gas failed'
    if balances['coin'].get(meta['sender'], 0) < Decimal(str(meta['gasPrice'])) * meta['gasLimit']:
        return 'Attempt to buy gas failed: Insufficient funds'
    return None


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass

    def reply(self, status, text, kind='application/json'):
        data = text.encode()
        self.send_response(status)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def route(self, body):
        url = urlparse(self.path)
        query = parse_qs(url.query)
        if url.path == '/test/fund':
            # test help only: gives an account KDA, as an outside wallet would
            with lock:
                account = query['account'][0]
                balances['coin'][account] = balances['coin'].get(account, Decimal(0)) + Decimal(query['amount'][0])
                keys.setdefault(account, account[2:])
            return self.reply(200, '{}')
        prefix = f'/chainweb/0.0/{NET}'
        if not url.path.startswith(prefix):
            return self.reply(404, 'not found', 'text/plain')
        path = url.path[len(prefix):]
        with lock:
            tip = blocks[-1]['header']
            if path == '/cut':
                return self.reply(200, json.dumps({
                    'hashes': {str(c): {'height': tip['height'], 'hash': tip['hash']} for c in range(20)},
                    'height': tip['height'] * 20, 'instance': NET, 'weight': 'w', 'origin': None, 'id': 'cut'}))
            found = re.fullmatch(r'/chain/\d+/header/branch', path) or re.fullmatch(r'/chain/\d+/block/branch', path)
            if found and body is not None:
                low, high = int(query['minheight'][0]), int(query['maxheight'][0])
                if body.get('upper') != [tip['hash']] and body.get('upper', [None])[0] not in by_hash:
                    return self.reply(404, 'unknown upper bound', 'text/plain')
                items = [b for b in blocks if low <= b['header']['height'] <= high]
                items = [b['header'] for b in items] if 'header/branch' in path else items
                return self.reply(200, json.dumps({'limit': len(items), 'items': items, 'next': None}))
            found = re.fullmatch(r'/chain/\d+/header/([\w-]+)', path)
            if found:
                block = by_hash.get(found.group(1))
                if not block:
                    return self.reply(404, 'not found', 'text/plain')
                return self.reply(200, json.dumps(block['header']))
            found = re.fullmatch(r'/chain/\d+/payload/([\w-]+)/outputs', path)
            if found:
                block = by_payload.get(found.group(1))
                if not block:
                    return self.reply(404, 'not found', 'text/plain')
                return self.reply(200, json.dumps({**block['payloadWithOutputs'], 'minerData': 'm', 'coinbase': 'c',
                                                   'transactionsHash': 't', 'outputsHash': 'o'}))
            if re.fullmatch(r'/chain/\d+/pact/api/v1/local', path) and body is not None:
                cmd = parse_cmd(body['cmd'])
                try:
                    data, _ = run(cmd, snapshot())
                    result = {'status': 'success', 'data': data}
                except Failure as failure:
                    result = {'status': 'failure', 'error': {'message': str(failure), 'type': 'TxFailure'}}
                return self.reply(200, dumps({'gas': 20, 'result': result, 'reqKey': body['hash'], 'logs': 'wsATyGqckuIvlm89hhd2j4t6RMkCrcwJe_oeCYr7Th8',
                                              'metaData': {'blockHeight': tip['height']}, 'continuation': None, 'txId': None}))
            if re.fullmatch(r'/chain/\d+/pact/api/v1/send', path) and body is not None:
                for one in body['cmds']:
                    error = validate(one)
                    if error:
                        return self.reply(400, f'Validation failed for hash "{one["hash"]}": {error}', 'text/plain')
                for one in body['cmds']:
                    seen.add(one['hash'])
                    pending.append(one)
                return self.reply(200, json.dumps({'requestKeys': [one['hash'] for one in body['cmds']]}))
            if re.fullmatch(r'/chain/\d+/pact/api/v1/poll', path) and body is not None:
                return self.reply(200, dumps({k: mined[k] for k in body['requestKeys'] if k in mined}))
        return self.reply(404, 'not found', 'text/plain')

    def do_GET(self):
        self.route(None)

    def do_POST(self):
        length = int(self.headers.get('Content-Length') or 0)
        self.route(json.loads(self.rfile.read(length) or b'{}'))


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    mine()
    threading.Thread(target=miner, daemon=True).start()
    print(f'stand-in node on http://127.0.0.1:{port}', flush=True)
    ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
