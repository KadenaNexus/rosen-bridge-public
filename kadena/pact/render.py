#!/usr/bin/env python3
"""Fills in the template values of wrapped-token.pact.

Usage:
  render.py NAMESPACE MODULE BRIDGE_ACCOUNT SUPPLY DECIMALS > token.pact

Example:
  render.py n_abc... rsERG k:<64 hex> 97739924.0 9
"""
import re, sys
from decimal import Decimal
from pathlib import Path


def render(namespace: str, module: str, bridge_account: str, supply: str, decimals: str) -> str:
    if not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_-]*', namespace):
        raise ValueError(f'invalid namespace: {namespace}')
    if not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_-]*', module):
        raise ValueError(f'invalid module name: {module}')
    if not re.fullmatch(r'k:[0-9a-f]{64}', bridge_account):
        raise ValueError('the bridge account must be a single-key account (k: + 64 hex characters)')
    if not re.fullmatch(r'[0-9]+', decimals) or int(decimals) > 12:
        raise ValueError('decimals must be an integer between 0 and 12')
    if not re.fullmatch(r'[0-9]+\.[0-9]+', supply):
        raise ValueError('supply must be a decimal with a fraction part, e.g. 1000000.0')
    value = Decimal(supply)
    if value <= 0 or value != round(value, int(decimals)):
        raise ValueError('supply must be positive and have at most DECIMALS decimal places')
    text = (Path(__file__).parent / 'wrapped-token.pact').read_text()
    # the comment header documents the template values by name and is kept as it is
    header, body = text.split('(namespace', 1)
    body = '(namespace' + body
    for key, replacement in (('NAMESPACE', namespace), ('MODULE', module), ('BRIDGE_ACCOUNT', bridge_account),
                             ('SUPPLY', supply), ('DECIMALS', decimals)):
        body = body.replace('{{' + key + '}}', replacement)
    if '{{' in body:
        raise ValueError('a template value was not replaced')
    text = header + body
    return text


if __name__ == '__main__':
    if len(sys.argv) != 6:
        sys.exit(__doc__)
    sys.stdout.write(render(*sys.argv[1:]))
