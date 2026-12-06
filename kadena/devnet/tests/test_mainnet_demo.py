#!/usr/bin/env python3
"""Runs the packed mainnet demonstration (rosen_mainnet_demo.zip) against the
stand-in node playing mainnet01: prepare, funding from outside, run, a second
run (which must send nothing new), and refund.

A pass shows the package is wired correctly and safe to run twice. It says
nothing about the real network (see stand_in_node.py).
"""
import json, os, re, subprocess, sys, tempfile, time, urllib.request

here = os.path.dirname(os.path.abspath(__file__))
package = os.path.join(here, '..', 'rosen_mainnet_demo.zip')
port = '18082'
node = subprocess.Popen([sys.executable, os.path.join(here, 'stand_in_node.py'), port], stdout=subprocess.DEVNULL,
                        env=dict(os.environ, STAND_IN_NETWORK='mainnet01'))
problems = []
try:
    time.sleep(1.5)
    with tempfile.TemporaryDirectory() as work:
        env = dict(os.environ, ROSEN_DEMO_NODE=f'http://127.0.0.1:{port}', ROSEN_DEVNET_WORK=work,
                   ROSEN_DEVNET_OUTPUT=os.path.join(work, 'output.txt'), ROSEN_DEMO_POLL='0.3', ROSEN_DEMO_WAIT='60',
                   ROSEN_DEMO_DEPTH='3', NO_PROXY='127.0.0.1,localhost', no_proxy='127.0.0.1,localhost')

        def call(*args, confirm=None, text=''):
            e = dict(env, ROSEN_DEMO_CONFIRM=confirm) if confirm else env
            return subprocess.run([sys.executable, package, *args], env=e, capture_output=True, text=True, timeout=600, input=text)

        first = call('prepare')
        user = re.search(r'User account\s+: (k:[0-9a-f]{64})', first.stdout).group(1)
        if 'NEXT: send 1.5 KDA' not in first.stdout: problems.append('prepare does not ask for funding')
        unfunded = call('run', confirm='YES')
        if unfunded.returncode == 0 or 'it needs at least' not in unfunded.stdout: problems.append('run without funds is not stopped')
        urllib.request.build_opener(urllib.request.ProxyHandler({})).open(
            f'http://127.0.0.1:{port}/test/fund?account={user}&amount=1.5').read()
        refused = call('run', text='no\n')
        if refused.returncode == 0 or 'nothing was sent' not in refused.stdout: problems.append('run without YES is not stopped')
        run = call('run', text='YES\n')
        print(run.stdout[-1500:])
        if run.returncode != 0 or 'MAINNET DEMONSTRATION COMPLETE' not in run.stdout: problems.append('run did not complete')
        keys = re.findall(r'^(?:Setup|Lock|Payout)\s+: (\S+)', run.stdout, re.M)
        again = call('run', confirm='YES')
        if again.returncode != 0 or re.findall(r'^(?:Setup|Lock|Payout)\s+: (\S+)', again.stdout, re.M) != keys or len(keys) != 3:
            problems.append('a second run did not reuse the same three transactions')
        token = call('token', text='YES\n')
        print(token.stdout[-1300:])
        if token.returncode != 0 or 'MAINNET TOKEN DEMONSTRATION COMPLETE' not in token.stdout: problems.append('token step did not complete')
        tkeys = re.findall(r'^(?:Deploy|Token payout|Token lock|Gas payout)\s+: (\S+)', token.stdout, re.M)
        token2 = call('token', confirm='YES')
        if token2.returncode != 0 or re.findall(r'^(?:Deploy|Token payout|Token lock|Gas payout)\s+: (\S+)', token2.stdout, re.M) != tkeys or len(tkeys) != 4:
            problems.append('a second token run did not reuse the same four transactions')
        back = call('refund', 'k:' + 'ab' * 32, text='YES\n')
        if back.returncode != 0 or '[PASS] refund' not in back.stdout: problems.append('refund failed')
        last = call('prepare')
        balance = re.search(r'User account.*\n\s+balance ([0-9.]+) KDA', last.stdout).group(1)
        if float(balance) > 0.0001: problems.append(f'user account still holds {balance}')
        state = json.load(open(os.path.join(work, 'state.json')))
        if oct(os.stat(os.path.join(work, 'state.json')).st_mode)[-3:] != '600': problems.append('state file is readable by others')
    print('PASS' if not problems else f'FAIL: {problems}')
    sys.exit(1 if problems else 0)
finally:
    node.terminate()
