# Kadena measurements for the Rosen design

Taken on 1 Dec 2026 from Kadena mainnet (`mainnet01`), chain 2, through `api.chainweb-community.org`. All calls were read-only (`/cut`, `/header`, `/payload/.../outputs`, `/pact/api/v1/local`, `/poll`).

| Id | Item | Result |
|---|---|---|
| T1 | Threshold signature accepted | **Yes** – see `signing-test/README.md` |
| T3 | Maximum transaction time to live | **172,800 seconds (48 hours).** `ttl = 172800` accepted, `172801` rejected with "Tx time outside of valid range" |
| T6 | Gas | `coin.transfer` carrying Rosen data: **about 260 gas** as a full transaction (158 for the code alone). `coin.transfer-create` as mined: **245 gas**. Gas prices seen in live transactions: 0.00000001 and 0.0000001 KDA per unit, so a payment costs about 0.0000025–0.000025 KDA |
| T8 | Mempool visibility | **Not available** on the community endpoint (`/mempool/getPending` returns 404). `getMempoolTransactions` must return an empty list unless the guard runs its own node |
| – | Block time | 30.2 seconds average over 300 consecutive blocks on chain 2 |
| – | Activity | 153 of 300 blocks contained transactions; 1,240 transactions in total (about 4 per block) |

| T7 (partial) | Orphaned blocks | They happen: 2 of 358 consecutive heights on chain 2 had two competing blocks. How deep a reorganization can go is still to be measured |

Still open: T5 (node resources). T4 and T7 are reported in the two sections at the end of this file; T2 was closed by the devnet and mainnet runs of 4 Dec 2026.

## Findings that change the implementation

1. **Amounts come back as JSON numbers.** Transfer events and balances are returned like `0.4114` or `6534.979913212371`, not as strings. KDA has 12 decimals, so a standard JSON parser can lose precision on large amounts. The scanner and network packages must parse node responses with a lossless JSON parser (the Rosen `utils` repo already has a `json-bigint` package) and convert to integer base units as text, never through floating point. Pact also uses the forms `{"decimal": "…"}` and `{"int": …}` for some values; all three must be handled.
2. **The gas payment is also a `TRANSFER` event** (sender to miner) in the same transaction. The lock rule "exactly one `TRANSFER` event whose receiver is the bridge wallet" already ignores it.
3. **No sequence numbers, confirmed with live data.** Two transfers from one sender were mined in the same block with identical `nonce` text and `creationTime` (see `fixtures/`). They differ only in their code, so the hashes differ. For bridge payments the event id in `nonce` is what makes two otherwise identical payments distinct.
4. **`/poll` returns the full result with events** for a mined transaction, so `getTransaction` and `getTxConfirmation` can use it directly.
5. **Field order in `cmd` is not fixed.** Wallets write the command JSON in different key orders. The extractor must parse `cmd` as JSON and never rely on text position; the transaction hash is always computed over the exact original string.
6. **The plain header endpoint returns orphaned blocks too.** `GET /chain/2/header?minheight=h&maxheight=h` returned two headers for some heights. The scanner therefore reads blocks only through the *branch* endpoints (`POST /chain/2/block/branch` with the current cut hash as the upper bound), which return the canonical chain only.
7. **A failed transaction still carries one event**, the gas payment. Lock detection must require `status = success`; it cannot rely on "has a transfer event".
8. **Integers can exceed the safe range.** A live event carried the 21-digit integer `611366061696387035754`, another reason for exact number parsing.
9. **The shared Rosen token map rounds up when it drops decimals.** KDA has 12 decimals and a wrapped KDA on Ergo could have 9. The Kadena extractor requires the source amount to be exactly representable at the shared precision before conversion. The bridge app builds locks in multiples of the shared unit.
10. **Payout gas, from commands built by the guard-side code and simulated by a mainnet node (3 Dec 2026):** 236 gas for KDA to a new account, 246 to an existing account, 263 for a token to a new account, 428 for KDA plus a token in one command. A fixed gas limit of 2,500 leaves a wide margin; unused gas is refunded.
11. **Balances come back in two forms.** `get-balance` returned `{"decimal":"69035.583992430000"}` for one account and the plain number `265.581961` for another. Both are read exactly.
12. **The time of the latest block trails the wall clock by under a minute** (45 seconds in one reading), so using it as a command's creation time is safe and keeps guards independent of their local clocks.
13. **A module can be tested on the live node without deploying it.** A single simulated command can define a module in the `free` namespace and call it; the node compiles and runs it with the chain's own Pact version and interfaces. The wrapped-token template is tested this way (deployment: 9,135 gas).
14. **Inside its deployment transaction a module's deployer has full rights over it** (a direct table write succeeded in simulation); from a later transaction a module with `enforce false` governance can be neither upgraded nor written to (confirmed on `coin`). For comparison, the Kinesis-bridged `kb-USDC` module is governed by a keyset, so its key holder can upgrade it.
15. **A transfer event does not prove a transfer (6 Dec 2026, found in independent review).** `coin.transfer` emits `TRANSFER` before the balances change. Simulated on a mainnet node: `(try false (coin.transfer "<account without funds>" "<bridge>" 99999999.0))` returns `status = success`, result `false`, and a `coin.TRANSFER` event of 99,999,999 to the bridge, while no balance changes. The same was seen with the `fungible-v2` test token. The plain call without `try` fails with "Insufficient funds". Lock detection therefore also requires the code to be exactly one bare transfer call that matches the event (design 4.1, rule 2). The devnet run mines this case and checks that the extractor refuses it.
16. **A repeated JSON key is read differently by the node and by `JSON.parse` (7 Dec 2026, found in the second independent review).** Simulated on a mainnet node: a command whose exec payload has `"code"` twice, first `(try "x" (coin.transfer "<account without funds>" "<bridge>" 99999999.0))` and then the plain transfer, returns `status = success`, result `"x"` and a `coin.TRANSFER` event of 99,999,999 to the bridge: the node ran the first. `JSON.parse` on the same text returns the second. With the two in the other order the node fails with "Insufficient funds". Writing the second key as `"\u0063ode"` gives the same result. The lock reader therefore refuses any command with a repeated key or an unknown field before it reads anything from it (design 4.1). The devnet run mines this case and checks that `JSON.parse` sees the plain transfer and that the extractor refuses the transaction.
17. **The try case of finding 15 on a real node (6 Dec 2026).** The devnet run with 68 checks passed on the Nexus devnet: the transfer of 99,999,999 KDA inside a `try` was mined as a success with result `false` (gas 146), its transfer event to the bridge was present, and the extractor refused it.
18. **The repeated-key case of finding 16 on a real node (7 Dec 2026).** The devnet run with 76 checks passed on the Nexus devnet. A command with the `code` field twice (a transfer inside `try` first, the plain transfer second) was mined as a success with result `false` (block 184643, gas 148). The node ran the first field and left a transfer event to the bridge although nothing moved; `JSON.parse` read the second field. The extractor refused the command. In the same run the guard-side chain refused a token map whose decimals differed from the precision on chain, and the extractor refused a token lock without the pinned module hash and with another hash.

## T7 – Orphaned blocks and confirmation depth (4 Dec 2026)

Script: `dev/orphan-study.py 60000`. It reads every header the node holds for a range of heights on chain 2 (the plain header endpoint, which includes orphans) and the canonical headers for the same range (the branch endpoint), from `api.chainweb-community.org`.

| Item | Value |
|---|---|
| Heights | 7,402,150 – 7,462,149 (60,000 heights, 20.85 days) |
| Mean block time | 30.02 s |
| Headers held by the node | 60,299 |
| Orphaned blocks | 299 (0.50% of heights) |
| Orphan branches of length 1 | 297 |
| Orphan branches of length 2 | 1 |
| Orphan branches of length 3 or more | 0 |

Limits: one node's view (a node keeps only the orphans it received), one chain, three weeks. It measures ordinary mining races, not a deliberate attack.

**Proposal: 20 confirmations (about 10 minutes) for observation and payment.** That is ten times the deepest reorganization seen. For comparison, Rosen's default guard configuration gives other chains roughly 10 to 28 minutes: Ethereum 50 blocks (about 10 min), Cardano 40 (about 13 min), Bitcoin 2, Dogecoin 20, Firo 8 and Handshake 2 (about 20 min each), Ergo 14 (about 28 min). If Rosen prefers its 20-minute norm, 40 blocks on Kadena gives that. A reorganization on one Kadena chain also has to be consistent with its neighbor chains, which makes deep single-chain reorganizations harder than on a single-chain network; this is an argument, not a measurement.

## T4 – Public endpoints (4 Dec 2026)

Script: `dev/endpoint-probe.py`. Twenty-one host names were tried; five answered `/cut` for `mainnet01`, all at the same height.

| Host | Address | Node version | Pact `local` and `poll` | Headers, branches, payloads |
|---|---|---|---|---|
| `api.chainweb-community.org` | 57.129.67.21 | 3.2 | yes | yes, including object-encoded headers |
| `chainweb.ecko.finance`, `chainweb.eckowallet.com`, `kadena.dapp.runonflux.io` | 5.39.57.30 (one address for all three) | 3.2.1 | yes | yes with the default encoding; a request for object-encoded headers is refused (406, and 400 on the branch endpoint) |
| `node.kadena.ws` (Kadena Nexus) | 193.122.85.1 | 3.2 | no (404) | no (404); only `/cut` and `/info` are served publicly |

What this means:

1. **There are two usable public service endpoints run from different addresses today**, the community one and the ecko/Flux one. The Kadena Nexus node would be a third if its proxy served the service API paths. RCS-003 asks for more than a single public node; three independent operators is still not met.
2. **Our guard-side network and scanner ask for object-encoded headers** (`Accept: application/json;blockheader-encoding=object`), which the ecko/Flux endpoint refuses. As first written, they worked with the community endpoint and not with that one. Whether the refusal comes from node version 3.2.1 or from the proxy in front of it is not known. **Fixed on 5 Dec 2026:** both packages now read the default (binary, base64) header encoding, which every node serves, and still accept an object. The layout was checked against real mainnet headers. After the change the guard-side network and the scanner network returned the same results from the community endpoint and from `chainweb.ecko.finance` (height, chain time, block info, transactions of the block of the mainnet lock, confirmation, balance), read-only.
3. `/send` was not probed on any host (it would submit a transaction). The community endpoint accepted submissions in the mainnet demonstration.
