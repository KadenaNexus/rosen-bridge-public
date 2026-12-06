#!/usr/bin/env python3
"""Writes rosen_devnet.zip and rosen_mainnet_demo.zip: each with everything it needs in one
file, for copying to the devnet server without cloning this repository.
Run it there with: python3 rosen_devnet.zip

Needs the workspace set up as for the package tests (npm install in
upstream/guard-service, upstream/scanner and upstream/health-check, then
kadena/dev/link-local-utils.sh) and Go 1.22 or newer.
"""
import os, shutil, subprocess, tempfile, zipfile

import json

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.abspath(os.path.join(here, '..', '..'))
guard = os.path.join(root, 'upstream', 'guard-service')
modules = os.path.join(guard, 'node_modules')

# packed file, its source, its launch settings, extra files
PACKAGES = [
    ('rosen_devnet.zip', 'run.ts', {'name': 'rosen-devnet'}, [('pact', 'render.py'), ('pact', 'wrapped-token.pact')]),
    ('rosen_mainnet_demo.zip', 'mainnet.ts', {'name': 'rosen-mainnet-demo', 'append': True},
     [('pact', 'render.py'), ('pact', 'wrapped-token.pact')]),
]

with tempfile.TemporaryDirectory() as build:
    # the threshold signer, without any system library
    for arch in ('amd64', 'arm64'):
        subprocess.run(['go', 'build', '-trimpath', '-ldflags', '-s -w', '-o', os.path.join(build, f'signer-linux-{arch}'), '.'],
                       check=True, cwd=os.path.join(here, 'signer'),
                       env=dict(os.environ, CGO_ENABLED='0', GOOS='linux', GOARCH=arch))
    # two libraries of other chains are loaded by the address checks and read these files at start
    shutil.copy(os.path.join(modules, '@emurgo', 'cardano-serialization-lib-nodejs', 'cardano_serialization_lib_bg.wasm'), build)
    shutil.copy(os.path.join(modules, 'ergo-lib-wasm-nodejs', 'ergo_lib_wasm_bg.wasm'), build)
    shared = sorted(os.listdir(build))
    for name, source, launch, extra in PACKAGES:
        # the script with the Kadena packages of this repository, as one file
        script = os.path.join(build, name + '.cjs')
        subprocess.run([os.path.join(modules, '.bin', 'esbuild'), os.path.join(here, 'src', source), '--bundle',
                        '--platform=node', '--format=cjs', '--target=node18', '--log-level=warning', '--outfile=' + script],
                       check=True, cwd=root, env=dict(os.environ, NODE_PATH=modules))
        path = os.path.join(here, name)
        with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            z.write(os.path.join(here, 'launcher.py'), '__main__.py')
            z.writestr('launch.json', json.dumps(launch))
            z.write(script, 'run.cjs')
            for one in shared:
                z.write(os.path.join(build, one), one)
            for folder, one in extra:
                z.write(os.path.join(root, 'kadena', folder, one), one)
        print(path, f'{os.path.getsize(path) / 1e6:.1f} MB')
