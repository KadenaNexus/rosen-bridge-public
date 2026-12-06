#!/usr/bin/env python3
"""Writes rosen-kadena-wallet-test.html: one file, no outside scripts.
Needs node_modules in upstream/ui (for the two crypto libraries) and esbuild
from upstream/guard-service."""
import os, subprocess
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.abspath(os.path.join(here, '..', '..'))
esbuild = os.path.join(root, 'upstream', 'guard-service', 'node_modules', '.bin', 'esbuild')
js = subprocess.run([esbuild, os.path.join(here, 'entry.ts'), '--bundle', '--format=iife', '--target=es2020', '--minify',
                     '--log-level=warning'], check=True, capture_output=True, text=True,
                    env=dict(os.environ, NODE_PATH=os.path.join(root, 'upstream', 'ui', 'node_modules'))).stdout
assert '</script' not in js.lower()
html = open(os.path.join(here, 'page.html')).read().replace('/*SCRIPT*/', js)
out = os.path.join(here, 'rosen-kadena-wallet-test.html')
open(out, 'w').write(html)
print(out, round(len(html) / 1024), 'kB')
