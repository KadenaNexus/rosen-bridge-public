#!/usr/bin/env bash
# Runs the signing test, then asks a Kadena node to check each signed command.
# The node's /local endpoint verifies signatures and simulates the command;
# nothing is submitted to the chain.
set -euo pipefail
NODE="${NODE:-https://api.chainweb-community.org}"
OUT="${1:-out}"
go run . "$OUT"
URL="$NODE/chainweb/0.0/mainnet01/chain/2/pact/api/v1/local?preflight=false&signatureVerification=true"
for f in "$OUT"/[0-9]-*.json; do
  printf '\n== %s\n' "$(basename "$f" .json)"
  curl -sS -m 30 -X POST -H 'Content-Type: application/json' --data-binary @"$f" "$URL" | tee "$OUT/$(basename "$f" .json).response.txt" | cut -c1-600
  echo
done
