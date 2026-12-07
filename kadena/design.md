# Kadena – Rosen Bridge integration design

- **Status:** Draft 0.9 – for discussion with the Rosen Bridge team (0.7–0.9: devnet and mainnet results, confirmation depth, endpoints, lock code rule after independent review; 0.2: signing test passed, mainnet measurements added; 0.3: lock data format fixed by the extractor; 0.4: decisions Q1, Q2, Q3, Q5 made; 0.5: payment command and guard-side rules as implemented; 0.6: wrapped-token template)
- **Prepared by:** Kadena Nexus (Saudi.KDA)
- **Date:** December 2026
- **Reference:** [RCS-003: Bridge Expansion Kit](https://github.com/rosen-bridge/rcs/tree/master/rcs-003) (snapshot of 30 Nov 2026)

This document maps Kadena to each RCS-003 requirement and describes the proposed lock and payment transactions. Items marked **To confirm** are assumptions that still need a test or a measurement; they are collected in section 7.

---

## 1. Summary

Kadena (Community Edition, network id `mainnet01`) is a proof-of-work network of 20 parallel chains with the Pact smart-contract language. It uses an account model, ed25519 signatures and a JSON transaction format.

Proposed integration in one paragraph: the bridge wallet is a single Kadena account controlled by the guards' **EdDSA threshold key** (the same signing path Rosen already uses for Cardano). A user locks KDA or a supported token with a plain `transfer` to that account and writes the Rosen request data in the transaction's data field. Watchers read lock transactions from Chainweb nodes; guards pay out with a `transfer-create` signed by the threshold key. Wrapped assets arriving on Kadena are ordinary Kadena tokens (`fungible-v2`) with a fixed supply held by the bridge wallet. All bridge activity happens on **one** Kadena chain (proposal: chain 2).

No new cryptography and no bridge-specific smart contract are needed for KDA itself.

| RCS-003 requirement | Kadena | Section |
|---|---|---|
| 1. Multi-signer addresses (base) | Satisfied – EdDSA TSS key as account guard. Tested 1 Dec 2026 | 2.1 |
| 2. Data writing (base) | Satisfied – transaction data field | 2.2 |
| 3. Sufficient endpoints (base) | Partly – several independent nodes exist, list to be agreed | 2.3 |
| Token support | Satisfied – `fungible-v2` tokens | 3.1 |
| dApp connector | Satisfied – eckoWALLET, Linx, WalletConnect | 3.2 |
| Transaction chaining | Not needed – no sequence numbers | 3.3 |
| Event distinguishability | Satisfied – event id in the transaction nonce | 3.4 |
| Transaction fee handling | Satisfied – low and stable gas price | 3.5 |

---

## 2. Base requirements

### 2.1 Multi-signer addresses

**Proposal: Threshold Signature Scheme, EdDSA (ed25519).**

- Kadena account ownership is defined by a *guard*. The common form is a keyset: a list of ed25519 public keys plus a predicate (`keys-all`, `keys-any`, `keys-2`, or a custom function).
- The bridge wallet is the account `k:<aggregated guard public key>` with the keyset `{ keys: [<aggregated key>], pred: keys-all }`. On chain it looks like any single-key account; the threshold is enforced off chain by the TSS protocol, as on Rosen's other TSS chains.
- A Kadena transaction is signed by signing its 32-byte hash (blake2b-256 of the command string) with ed25519. This is the same shape as Cardano, where `CardanoChain` passes the transaction hash to `EddsaSignMediator`. `KadenaChain.signTransaction` would do the same and attach the returned 64-byte signature to the command.
- Reused Rosen code: `sign-protocols/packages/tss` (`EddsaSigner`) and the guard service's `tss-eddsa-signing` handler. No change expected there.

**Tested (T1, 1 Dec 2026): passed.** Signatures from a 2-of-3 key made with the same library and calls as Rosen's `tss-api` were accepted by a Kadena mainnet node's signature check, for every pair of guards, including a command whose hash starts with a zero byte; a corrupted signature was rejected. Details and limits in [`signing-test/README.md`](signing-test/README.md).

**Fallback, not needed after T1: native multi-signature.** A keyset with every guard's own ed25519 key and a threshold predicate. Kadena verifies several signatures on one transaction natively. This would need a new signing flow in the guard service (collecting individual signatures, as Ergo multi-sig does), so it is the fallback only.

**Key rotation.** If the guard set changes and a new aggregated key is produced, the account's keyset can be rotated with `coin.rotate` (and the token equivalent) signed by the old key. The account name keeps the old `k:` prefix, which is cosmetically confusing. Alternative: move the funds to a new account. **Open question Q4.**

**The bridge wallet is the account of the guards' existing EdDSA key (found 4 Dec 2026 while wiring the guard service).** In Rosen's signer the EdDSA key has no derivation: `EddsaSigner.signPromised` refuses a derivation path, and the Go service derives child keys for ECDSA only. Cardano is the one EdDSA chain today, and the guard service gives every EdDSA chain the same signer (`TssHandler.wrapEdwardSignMediator`). So on Rosen's network the Kadena bridge wallet would be `k:` followed by the guards' existing EdDSA public key, the key behind the Cardano lock address. Consequences: no new key ceremony is needed for Kadena; the Kadena lock address is known as soon as that public key is known; and a change of the guard set changes the Kadena bridge account at the same time as the Cardano address (the open question on key rotation is therefore the same question Rosen already has for Cardano).

### 2.2 Data writing

A Kadena transaction (`cmd`) has this structure:

```json
{
  "networkId": "mainnet01",
  "payload": { "exec": { "code": "<Pact code>", "data": { } } },
  "signers": [ { "pubKey": "<hex>", "clist": [ ] } ],
  "meta": { "chainId": "2", "sender": "k:…", "gasLimit": 2500, "gasPrice": 1e-7, "ttl": 28800, "creationTime": 1764600000 },
  "nonce": "<free text>"
}
```

`payload.exec.data` is a free JSON object that is part of the signed command and is stored on chain with the transaction. The Rosen request is written there under the key `rosen`:

```json
"data": {
  "rosen": {
    "to": "ergo",
    "toAddress": "9f…",
    "networkFee": "1000000",
    "bridgeFee": "3000000"
  }
}
```

The field names follow Rosen's Cardano metadata (`to`, `toAddress`, `networkFee`, `bridgeFee`); fees are non-negative integers written as text. The sender is not written in the data: it is taken from the transfer itself (code and event must agree, see 4.1), so it cannot be misstated. The data is JSON, readable in any explorer, and cannot be altered without invalidating the signature. No lock contract is required. (A dedicated lock contract that emits a `LOCK` event is possible later; it would make detection slightly simpler at the cost of a module to deploy, audit and govern. Not proposed for the first version.)

### 2.3 Sufficient endpoints

RCS-003 states that a single public node is not sufficient. For Kadena:

- **Node API.** Every `chainweb-node` exposes the block, payload and Pact endpoints (`/cut`, `/header`, `/payload/outputs`, `/pact/api/v1/local`, `/send`, `/poll`) used below. Watchers and guards can run their own node or point at any public one.
- **Public endpoints known today:** `api.chainweb-community.org` (community), the Kadena Nexus node, and the KadenaScan indexer. **To confirm (T4):** a list of at least three endpoints run by different operators, with the operators' agreement to be named.
- **Node resources.** To be measured on the Kadena Nexus node (CPU, memory, disk, bandwidth) and added here, as RCS-003 recommends. **To confirm (T5).**

This is the weakest point of the proposal today and the one most likely to be questioned.

---

## 3. Optional requirements

### 3.1 Token support

Kadena tokens are Pact modules that implement the `fungible-v2` interface (`transfer`, `transfer-create`, `get-balance`, `details`, `precision`, a `TRANSFER` event). The native coin, `coin`, implements the same interface, so KDA and tokens are handled by one code path.

- **Token id** in the Rosen token map: `kda` for the native coin (module `coin`, no namespace), and the module's fully qualified name for tokens, for example `n_<namespace hash>.<name>`. A module named `coin` inside a namespace is a different token and is not treated as KDA.
- **Kadena assets going out** (KDA, Kadena tokens): locked in the bridge wallet; the wrapped form is minted on Ergo and released on other chains as usual.
- **Foreign assets coming in** (for example rsERG, rsADA): one `fungible-v2` module per asset, created from the template in [`pact/`](pact/README.md), with the **whole supply created once in the bridge wallet** and no mint or burn function. This matches how Rosen holds wrapped supply in the bridge wallet on its other chains. The module cannot be upgraded by anyone (decided, Q3). One rule follows from how Pact works: the deployment transaction must contain the rendered template and nothing else, and that is checkable by anyone afterwards.

### 3.2 dApp connector

- **eckoWALLET** (browser extension) – `kda_requestSign` style API, widely used.
- **Linx** (mobile) – WalletConnect.
- **WalletConnect** Kadena namespace for other wallets.

The Rosen UI needs a `networks/kadena` package and one or more `wallets/*` packages that build the lock command from section 4 and ask the wallet to sign it. Kadena Nexus has working code for both wallets in its Kadeway product and can reuse it.

### 3.3 Transaction chaining

Kadena has no per-account sequence number. A transaction is unique by its hash, and several independent transactions from the same account can be included in the same block as long as the balance covers them. Live data confirms this: two transfers from one sender were mined in the same block (see [`fixtures/`](fixtures/README.md)). There is nothing to chain and no ordering deadlock; `generateMultipleTransactions` adds the amounts already committed in unsigned and signed-but-unmined transactions to what the bridge wallet must hold.

### 3.4 Event distinguishability

Two identical payments (same recipient, same amount) would produce the same Pact code. The command also contains `nonce` and `meta.creationTime`; the guard writes the **Rosen event id in `nonce`** (`rosen:<event id>:<index>`), so each payment has a distinct hash and a node rejects a second submission of the same command. `verifyTransactionExtraConditions` checks that the nonce carries the event id.

### 3.5 Transaction fee handling

- The fee is `gas used × gasPrice`, paid in KDA by `meta.sender`. Measured on mainnet (T6): a lock `transfer` with Rosen data uses about 260 gas as a full transaction and a payment `transfer-create` 245 gas; live gas prices were 0.00000001–0.0000001 KDA per unit, so a payment costs a few millionths of a KDA.
- The guard config holds `gasLimit` and `gasPrice`; `verifyTransactionFee` accepts a transaction only if both are at or below the configured maximum.
- A transaction has a time to live (`meta.ttl`, starting at `creationTime`). If it is not mined in that window it can never be mined, so an expired payment is safely regenerated – there is no "stuck forever" state as with a low-fee UTXO transaction. `isTxValid` returns invalid once the window has passed. The node's maximum TTL is 172,800 seconds (48 hours), measured on mainnet (T3), which leaves ample room for guard signing.

---

## 4. Lock transaction

### 4.1 Structure

A valid lock transaction is a successful `exec` transaction on the bridge chain that satisfies all of:

1. Its events contain **exactly one** `TRANSFER` event whose receiver is the bridge wallet, from a supported token module. (The gas payment event to the miner is ignored.)
2. Its code is **exactly one call** of `<module>.transfer` or `<module>.transfer-create` with literal arguments and nothing else: no wrapper, no second form, no comment. `transfer-create` takes its guard as `(read-keyset "<name>")`. Module, sender, receiver and amount in the code must equal those of the event.
3. `payload.exec.data.rosen` exists and has `to`, `toAddress`, `networkFee` and `bridgeFee`.
4. The transfer has a non-empty sender and a positive amount representable exactly at the token's shared precision in the Rosen token map.
5. The token is in the Rosen token map for Kadena and the target chain supports it. For every token other than KDA the entry must carry `extra.moduleHash`, and the module hash in the event must equal it; without a pin the token is not read. For KDA a pin is checked when one is given.

**The command must have one meaning.** Before any of the rules above is applied, the command of the transaction is refused if:

- any JSON object in it has the same key twice (keys are compared after decoding, so `"code"` and `"\u0063ode"` are the same key), or
- it has a field the reader does not know at the top level, in the payload or in the exec payload (for example a payload with both `exec` and `cont`), or it uses verifier plugins.

A JSON object with a repeated key is read differently by different parsers: a Kadena node keeps the first value, JavaScript's `JSON.parse` keeps the last. A command with the `code` field twice – a transfer inside `try` first, a plain transfer second – is therefore run by the node as the `try` (success, a `TRANSFER` event of any amount, no funds moved) and read by a `JSON.parse` reader as the plain transfer, which satisfies rule 2. This was found in the second independent review on 7 Dec 2026 and confirmed on a mainnet node in simulation, including the variant with an escaped key. The same holds for a repeated field in the Rosen data, such as two `toAddress` values. No wallet writes a command with a repeated key, so nothing honest is refused. The rule does not depend on which value a node keeps.

**Why rule 2 exists.** A `TRANSFER` event does not prove that funds moved. `coin.transfer` emits the event when it acquires the transfer capability, before the balances change. If the call sits inside `(try ...)` and then fails for lack of funds, the failure is caught, the transaction succeeds, and the event stays in the result. A mainnet node, asked to simulate `(try false (coin.transfer "<account without funds>" "<bridge>" 99999999.0))` on 6 Dec 2026, returned success with a transfer event of 99,999,999 KDA to the bridge; the same holds for a `fungible-v2` token. An earlier draft of this design trusted the event alone and would have read that as a deposit. The flaw was found in independent review. With rule 2 the only accepted code is a bare transfer, and a bare transfer that fails makes the whole transaction fail, which rule "successful" already excludes. This is the same approach as on the payout side, where a command is accepted only if rebuilding it gives the same text.

The cost is that the lock code has one fixed shape, so the bridge website and any wallet integration must produce exactly that shape. A deposit sent in any other shape is not recognized. If funds did move in such a transaction (for example two transfers to the bridge wallet in one transaction, or a transfer made from inside another contract), they sit in the bridge wallet with no event behind them: nothing is minted on the other side, and returning them needs a manual decision by the guards. The website must make this impossible for its own users and the documentation must warn against sending to the bridge wallet by hand.

**Module hash.** Rule 2 relies on the token module behaving like `coin`: a failed transfer must fail the transaction, and a transfer event must mean that a balance moved. That is a property of the module's code. A module that a key holder can upgrade could be changed to emit the event without moving anything, and a deposit of it would pass rule 2. So the pin is mandatory for every token other than KDA: the hash of the reviewed version of the module goes into the token map, every deposit is compared with it, and after an upgrade deposits of that token stop being recognized until the new code has been reviewed and the entry updated. Only that token is affected. `coin` changes only with the chain itself.

Extracted `RosenData`: `amount`, `fromAddress` and `sourceChainTokenId` are the values on which code and event agree (amounts are read with a lossless JSON parser, see [`measurements.md`](measurements.md)), `sourceTxId` is the request key (transaction hash), the rest from the data object.

Example code for a KDA lock:

```pact
(coin.transfer "k:<user key>" "k:<bridge key>" 125.0)
```

with the signer capabilities `coin.GAS` and `(coin.TRANSFER "k:<user key>" "k:<bridge key>" 125.0)`.

### 4.2 What is ignored

- Transfers to the bridge wallet without valid `rosen` data. The funds stay in the wallet, as on other chains.
- Transfers with amounts that require rounding at the bridge's shared precision. The source transfer can still succeed and leave funds in the bridge wallet. The guards must reconcile the request key and any payout before deciding whether to return the funds through the manual process for unrecognized deposits.
- Cross-chain (two-step `defpact`) transfers that arrive at the bridge wallet from another Kadena chain: the second step carries no user-signed data. The UI must only build same-chain transfers. Locks from other chains are not supported (Q2, decided).
- Failed transactions (no events).

### 4.3 Sample transactions

Simulated samples are in [`fixtures/lock-samples/`](fixtures/README.md): a KDA lock, a token lock (kb-USDC), exact-precision cases, and the cases that must be rejected (no data, other receiver, two transfers, failed). The transfer inside a `try` is covered by the unit tests and by the devnet run. They were produced by a mainnet node's simulation endpoint, so results and events are the node's own; none was submitted. Mined examples will be added from the end-to-end rehearsal.

---

## 5. Payment transaction

Implemented in `upstream/guard-service/packages/chains/kadena` (`KadenaUtils.buildPaymentCommand`). One command pays one receiver, with one `transfer-create` per asset:

```pact
(coin.transfer-create "k:<bridge key>" "k:<user key>" (read-keyset "receiver-guard") 124.5)
(<token module>.transfer-create "k:<bridge key>" "k:<user key>" (read-keyset "receiver-guard") 2.000001)
```

- `data["receiver-guard"]` = `{ keys: ["<user key>"], pred: "keys-all" }`; `meta.sender` = bridge wallet (it pays its own gas); one signer, the aggregated key, with capabilities `coin.GAS` and one `TRANSFER` per asset.
- `transfer-create` creates the destination account if it does not exist yet, so a user does not need a funded Kadena account beforehand.
- **Nonce:** `rosen:<event id>:<index>`. The index separates several commands generated together for one event; the event id ties the command to its event.
- **Creation time:** the time of the latest block at generation. A command can be mined once the chain has reached its creation time, so this value is always valid and does not depend on a guard's local clock. Other guards accept a new command only if its creation time is within a configured tolerance of the latest block.
- **Gas:** fixed limit and price from the guard configuration, verified for exact equality. Unused gas is refunded by the chain. Measured in simulation: 236 gas for KDA to a new account, 246 to an existing one, 263 for a token, 428 for KDA plus a token.
- **Destination addresses are limited to `k:` accounts** (`k:` + 64 hex characters, an ed25519 public key). For a `k:` account the guard is fully determined by the name, so the bridge can create it safely. Decided (Q1).
- **Address codec:** encoded form = the 32-byte public key as 64 hex characters; decode adds the `k:` prefix.

### 5.1 Verification by rebuilding

A guard never interprets arbitrary Pact code. `KadenaUtils.parsePaymentCommand` reads the parameters of a command (receiver and amounts from the signer's `TRANSFER` capabilities, the rest from its fields), rebuilds the command from them and requires the result to be **identical, character for character**, to the command it received. Any difference – extra code, another function, another receiver guard, an extra signer or capability, an extra field, different formatting – is rejected. The managed `TRANSFER` capabilities are a second, on-chain limit on what the command can move.

### 5.2 Validity and expiry

- Mined and successful: valid. Mined and failed: invalid (unexpected).
- Not found: the command stays valid until the time of the latest block has passed `creationTime + ttl + expiryMargin`. After that it can never be mined, so the payment can be generated again without risk of paying twice (short of a reorganization deeper than the margin).
- The mempool is not consulted; a signed command that is not yet mined is simply submitted again.

### 5.3 Canonical blocks only

Chainweb's plain header and payload endpoints also serve orphaned blocks. The network package (`upstream/guard-service/packages/networks/kadena-chainweb`) accepts a block only if it is on the branch that ends at the node's current cut, so an event whose lock transaction sits in an orphaned block is not verified.

---

## 6. Chain parameters and module mapping

### 6.1 Parameters

| Parameter | Value |
|---|---|
| Network id | `mainnet01` (confirmed on `api.chainweb-community.org`, 1 Dec 2026) |
| Chains | 20 (ids 0–19); bridge on one chain: **chain 2** (decided) |
| Block time | 30.2 seconds measured on chain 2 (300 blocks) |
| Signature scheme | ed25519 over blake2b-256 of the command |
| Native token | KDA, 12 decimals, module `coin` |
| Height used by scanner | block height of the bridge chain |
| Confirmations (observation / payment) | **Proposed: 20 blocks (about 10 minutes).** In 60,000 heights (20.85 days) on chain 2 there were 299 orphaned blocks: 297 single blocks and one branch of two; none deeper. See `measurements.md`, T7 |
| Transaction TTL (max) | 172,800 seconds (48 hours), measured |
| Node resources | **To confirm (T5)** |

Why chain 2: it is where most Kadena token and stablecoin liquidity sits today, so wrapped assets arrive next to existing pools. Chosen by Saudi.KDA on 3 Dec 2026.

### 6.2 Modules to write (RCS-003 order)

| # | Module | Repository | Package / path | Closest template |
|---|---|---|---|---|
| 1 | Scanner | scanner | `packages/scanners/kadena-scanner` (`KadenaChainwebNetwork`, `KadenaChainwebScanner`) | `evm-scanner` |
| 2 | Address codec | utils | `@rosen-bridge/address-codec-kadena` | `address-codec-cardano` |
| 3 | Rosen extractor (network) | utils | `rosen-extractor/lib/getRosenData/kadena` (`KadenaChainwebRosenExtractor`) | `evm` |
| 4 | Observation extractor | scanner | `packages/observation-extractors/kadena-observation-extractor` | `evm` |
| 5 | Rosen chain | guard-service | `packages/chains/kadena` (`KadenaChain extends AbstractChain`), universal extractor, `packages/networks/kadena-chainweb` | `evm` (account model) + `cardano` (EdDSA signing) |
| 6 | Health check | health-check | `asset-check/lib/kadena` | `cardano` |
| 7 | UI | ui | `networks/kadena`, `wallets/eckowallet`, `wallets/linx` | `evm`, existing wallets |
| – | Integration | watcher, guard-service, contract | configs, scanner registration, new RWT and contracts for Kadena | Handshake / Firo commits |

### 6.3 Network functions and Chainweb endpoints

| `AbstractChainNetwork` function | Chainweb source |
|---|---|
| `getHeight` | `/cut` → height of the bridge chain |
| `getBlockInfo`, `getBlockTransactionIds` | `/chain/{c}/header`, `/chain/{c}/payload/{hash}/outputs` |
| `getTransaction`, `getTxConfirmation`, `getActualTxId` | `/pact/api/v1/poll` (returns block height and result) plus current height |
| `getAddressAssets` | `/pact/api/v1/local` with `(coin.details …)` / `(<token>.details …)` |
| `submitTransaction` | `/pact/api/v1/send` |
| `getMempoolTransactions` | empty list – the public community endpoint does not expose the mempool (T8, measured); a guard's own node can |
| `getTokenDetail` | `/local` with `(<token>.precision)` plus token map |

---

## 7. To confirm and open questions

### Tests and measurements

| Id | Item | How |
|---|---|---|
| T1 | Rosen EdDSA TSS signature is accepted by Kadena | **Done – passed.** Remaining: a mined transaction in the end-to-end rehearsal |
| T2 | Sample lock transactions | **Partly done** – eight samples simulated by a mainnet node (`fixtures/lock-samples/`). Remaining: mined locks in the end-to-end rehearsal |
| T3 | Maximum transaction TTL | **Done – 172,800 s** |
| T4 | Three or more independent endpoints | **Partly done** – two usable public service endpoints found (community; ecko/Flux), the Kadena Nexus node serves only `/cut` publicly. Our packages read the default header encoding and work with both. See `measurements.md`, T4 |
| T5 | Node resource requirements | Measure on the Kadena Nexus node |
| T6 | Gas used and price for transfer and transfer-create | **Done – about 260 / 245 gas** |
| T7 | Confirmation depth | **Done – 20 blocks proposed** (deepest reorganization seen in 60,000 heights: 2 blocks) |
| T8 | Mempool visibility through public endpoints | **Done – not exposed** |

### Decisions

| Id | Question | Proposal |
|---|---|---|
| Q1 | Destination accounts other than `k:` | **Decided 3 Dec 2026 (Saudi.KDA):** `k:` accounts only in v1 |
| Q2 | Locks from Kadena chains other than the bridge chain | **Decided 3 Dec 2026:** no; users move funds to the bridge chain first |
| Q3 | Governance of wrapped-token modules | **Decided 3 Dec 2026:** non-upgradable, fixed supply held by the bridge wallet |
| Q4 | Key rotation when the guard set changes | Rotate the keyset; revisit if Rosen prefers a new account |
| Q5 | Bridge chain | **Decided 3 Dec 2026:** chain 2 |
| Q6 | Who operates Kadena watchers at launch, and RWT/collateral parameters | Open – needs the Rosen team, deferred |
