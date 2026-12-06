# Fixtures

Real data from Kadena mainnet (`mainnet01`, chain 2), fetched read-only from `api.chainweb-community.org` on 1 Dec 2026. Used as test data for the scanner and extractors.

| File | Content |
|---|---|
| `mainnet/transfer-create-1.json` | Block header, transaction and result of a `coin.transfer-create` at height 7453509 |
| `mainnet/transfer-create-2-same-block.json`, `…-3-same-block.json` | Two transfers from the **same sender in the same block** (height 7453499) with the same `nonce` text and `creationTime` – shows that Kadena has no per-account sequence number |
| `explore-blocks.mjs` | Script that walks recent blocks and saves samples (`node explore-blocks.mjs 300`) |

Each file has `height`, `header` (block header as returned by `/chain/2/header`), `tx` (`hash`, `sigs`, `cmd`) and `res` (transaction output with `gas`, `result`, `events`).

## Lock samples

`lock-samples/*.json` are sample lock transactions **simulated** by a mainnet node (`gen-lock-samples.py`, `/local` with preflight on and signature verification off). The node ran each command against the live state and returned its real result and events, including the gas payment; nothing was submitted and no account was charged. Each file has `tx` (`hash`, `cmd`, `sigs`) and `outputRaw` (the node's exact result text).

| Sample | Purpose |
|---|---|
| `kda-lock` | valid KDA lock to Ergo |
| `kda-lock-16-digits`, `kda-lock-smallest-unit` | exact-precision cases |
| `token-lock` | valid kb-USDC lock |
| `no-rosen-data`, `other-receiver`, `two-transfers`, `failed` | must be rejected |
