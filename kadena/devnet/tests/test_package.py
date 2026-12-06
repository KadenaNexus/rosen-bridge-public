#!/usr/bin/env python3
"""Runs the packed devnet run (rosen_devnet.zip) against the stand-in node.

A pass shows that the package starts from the single file and that every step
is wired to the Kadena packages correctly. It says nothing about a real node:
the stand-in does not run Pact (see stand_in_node.py).

Usage: make_bundle.py first, then test_package.py
"""
import json, os, subprocess, sys, tempfile, time

here = os.path.dirname(os.path.abspath(__file__))
package = os.path.join(here, '..', 'rosen_devnet.zip')
port = '18081'
node = subprocess.Popen([sys.executable, os.path.join(here, 'stand_in_node.py'), port], stdout=subprocess.DEVNULL)
try:
    time.sleep(1.5)
    with tempfile.TemporaryDirectory() as work:
        env = dict(os.environ, ROSEN_DEVNET_NODE=f'http://127.0.0.1:{port}', ROSEN_DEVNET_WORK=work,
                   ROSEN_DEVNET_RESULT=os.path.join(work, 'result.json'), ROSEN_DEVNET_OUTPUT=os.path.join(work, 'output.txt'),
                   ROSEN_DEVNET_POLL='0.3', ROSEN_DEVNET_WAIT='60', ROSEN_DEVNET_EXPIRY_TTL='6', ROSEN_DEVNET_EXPIRY_MARGIN='2',
                   NO_PROXY='127.0.0.1,localhost', no_proxy='127.0.0.1,localhost')
        run = subprocess.run([sys.executable, package], env=env, capture_output=True, text=True, timeout=900)
        result = json.load(open(os.path.join(work, 'result.json')))
        failed = [c['name'] for c in result['checks'] if not c['pass']]
        ok = run.returncode == 0 and result['passed'] and 'ALL CHECKS PASSED' in run.stdout and len(result['checks']) >= 60
        print(run.stdout[-600:])
        print(f"{'PASS' if ok else 'FAIL'}: {len(result['checks'])} checks, failed: {failed}")
        sys.exit(0 if ok else 1)
finally:
    node.terminate()
