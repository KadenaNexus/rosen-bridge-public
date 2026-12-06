#!/usr/bin/env python3
"""Starts the devnet run from the packed file:

    python3 rosen_devnet.zip

It unpacks the files next to the result, picks the threshold signer for this
machine, finds Node.js 18 or newer (and downloads Node.js 22 from nodejs.org
into the run folder if the server has none), and runs the checks. Everything
printed is also written to a text file, so the whole output can be sent back.
"""
import json, os, platform, shutil, subprocess, sys, tarfile, urllib.request, zipfile

HOME = os.path.expanduser('~')
PACKED = os.path.dirname(os.path.abspath(__file__))
with zipfile.ZipFile(PACKED) as _packed:
    LAUNCH = json.loads(_packed.read('launch.json'))     # {"name": ..., "append": ...}
NAME = LAUNCH['name']
WORK = os.environ.get('ROSEN_DEVNET_WORK', os.path.join(HOME, NAME))
FILES = os.path.join(WORK, 'files')
OUTPUT = os.environ.get('ROSEN_DEVNET_OUTPUT', os.path.join(HOME, NAME + '-output.txt'))
RESULT = os.environ.get('ROSEN_DEVNET_RESULT', os.path.join(HOME, NAME + '-result.json'))
NODE_VERSION = 'v22.12.0'


def node_version(binary):
    try:
        text = subprocess.run([binary, '--version'], capture_output=True, text=True, timeout=20).stdout.strip()
        return int(text.lstrip('v').split('.')[0])
    except Exception:
        return 0


def find_node(arch):
    folder = os.path.join(f'node-{NODE_VERSION}-linux-{arch}', 'bin', 'node')
    local = os.path.join(WORK, folder)
    earlier = os.path.join(HOME, 'rosen-devnet', folder)      # downloaded by an earlier package
    for candidate in (os.environ.get('ROSEN_DEVNET_NODEJS'), shutil.which('node'), shutil.which('nodejs'), local, earlier):
        if candidate and node_version(candidate) >= 18:
            return candidate
    name = f'node-{NODE_VERSION}-linux-{arch}.tar.gz'
    url = f'https://nodejs.org/dist/{NODE_VERSION}/{name}'
    print(f'Node.js 18 or newer was not found on this server. Downloading {url} into {WORK} ...', flush=True)
    target = os.path.join(WORK, name)
    urllib.request.urlretrieve(url, target)
    with tarfile.open(target) as archive:
        archive.extractall(WORK)
    os.remove(target)
    if node_version(local) < 18:
        sys.exit('Node.js could not be started after the download.')
    return local


def main():
    machine = platform.machine().lower()
    arch = {'x86_64': 'amd64', 'amd64': 'amd64', 'aarch64': 'arm64', 'arm64': 'arm64'}.get(machine)
    if platform.system() != 'Linux' or not arch:
        sys.exit(f'This package runs on Linux (x86-64 or ARM64). This machine is {platform.system()} {machine}.')
    os.makedirs(WORK, exist_ok=True)
    shutil.rmtree(FILES, ignore_errors=True)
    with zipfile.ZipFile(PACKED) as packed:
        packed.extractall(FILES)
    signer = os.path.join(FILES, f'signer-linux-{arch}')
    os.chmod(signer, 0o755)
    node = find_node('x64' if arch == 'amd64' else 'arm64')
    env = dict(os.environ, ROSEN_DEVNET_WORK=WORK, ROSEN_DEVNET_FILES=FILES, ROSEN_DEVNET_SIGNER=signer,
               ROSEN_DEVNET_RESULT=RESULT, ROSEN_DEVNET_PYTHON=sys.executable)
    with open(OUTPUT, 'a' if LAUNCH.get('append') else 'w') as log:
        run = subprocess.Popen([node, os.path.join(FILES, 'run.cjs')] + sys.argv[1:], env=env, stdout=subprocess.PIPE,
                               stderr=subprocess.STDOUT, text=True)
        for line in run.stdout:
            sys.stdout.write(line)
            sys.stdout.flush()
            log.write(line)
        code = run.wait()
    print(f'Full output: {OUTPUT}')
    sys.exit(code)


if __name__ == '__main__':
    main()
