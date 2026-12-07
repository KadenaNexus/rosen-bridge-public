# Kadena on Rosen Bridge – work plan

Order follows RCS-003. Each code step ends with unit tests that mock the network, as Rosen requires. The work is done in this repository, on snapshots of Rosen's public repositories; it is offered to the Rosen team as a proposal and reaches their repositories only through their own process.

## Phase 0 – Proposal (now)

- [x] Read RCS-003 and the Handshake and Firo integrations
- [x] Snapshot the upstream repositories into this repo
- [x] Draft `kadena/design.md` (v0.1)
- [x] Saudi.KDA decided Q1, Q2, Q3 and Q5 on 3 Dec 2026 (chain 2, `k:` only, bridge chain only, non-upgradable wrapped tokens). Q4 (key rotation) and Q6 (watchers) stay open
- [x] Design shared with the Rosen Bridge team for comment (4 Dec 2026)

## Phase 1 – Proof before building

- [x] **T1** EdDSA threshold signature accepted by Kadena – passed 1 Dec 2026 (`signing-test/`). TSS design confirmed
- [x] **T2** Sample lock transactions on devnet – devnet run package (`devnet/`) passed 64 of 64 checks on the Nexus devnet on 4 Dec 2026: locks, threshold-signed payouts, token deployment and attacks, expiry. Small mainnet amounts: not done
- [x] **T3, T6, T8** TTL limit, gas numbers, mempool visibility – measured 1 Dec 2026 (`measurements.md`)
- [x] **T7** Confirmation depth – 20 confirmations proposed from 60,000 heights of chain 2 (`measurements.md`)
- [ ] **T4, T5** Endpoint list (two of three found) and node resource numbers

## Phase 2 – Read side (no funds at risk)

- [x] 1. `kadena-scanner` (scanner repo) – written, 20 tests pass on real block data, checked against the live node
- [x] 2. `address-codec-kadena` (utils repo) – written, 27 tests pass, wired into `address-codec`
- [x] 3. `KadenaChainwebRosenExtractor` (utils repo) – written, 51 Kadena tests pass; the package's 228 existing tests still pass
- [x] 4. `kadena-observation-extractor` (scanner repo) – written 3 Dec 2026; a one-off run on six sample transactions stored exactly the two valid locks. It compiles here through `kadena/dev/link-local-utils.sh`, because it imports the extractor from the published package
- [x] Watcher integration (config, scanner registration, health check) – written 4 Dec 2026 on the pattern of Handshake and Firo: `KadenaConfig`, Chainweb network connector, `KadenaChainwebScanner` with `KadenaChainwebObservationExtractor`, scanning job, scanner-sync health check, default config. The watcher type-checks and its own 185 tests pass (run without proxy settings). Not yet run as a service against a node

## Phase 3 – Write side

- [x] 5. `@rosen-chains/kadena` (122 tests) + universal extractor `KadenaRosenExtractor` (6 tests) + `@rosen-chains/kadena-chainweb` (46 tests) (guard-service repo) – written 3 Dec 2026. Checked together against the live node: a generated payout passes every verification and the node simulates it successfully. Needs `kadena/dev/link-local-utils.sh` to compile here, because the guard-service snapshot imports the extractor from the published package
- [x] 6. Asset health check (health-check repo) – `KadenaChainwebAssetHealthCheckParam`, 5 tests, checked against the live node (KDA and a token)
- [x] Guard service integration (config, TSS wiring) – written 4 Dec 2026 on the pattern of Firo: `guardsKadenaConfigs.ts`, chain handler (EdDSA sign mediator, like Cardano), constants, balance handler, commitment and event-trigger extractors, default and test config. The service type-checks and its own 360 tests pass. Not yet run as a service against a node
- [x] Wrapped-token Pact template + tests – `kadena/pact/`, 19 scenarios pass on the node's Pact engine (simulations). Remaining for devnet: upgrade and table-write attempts from a later transaction, and the deployment-check script

## Phase 4 – User side and launch

- [x] 7a. UI, first part – written 6 Dec 2026 on the pattern of Handshake: `networks/kadena` (lock builder, balance, height, trial run and submit; 76 tests), `wallets/ecko` (eckoWALLET through quicksign; 16 tests), `wallets/linx` (the same wallet object inside the browser of the Linx app, told apart by the browser name; 3 tests), Kadena in constants, icons, explorer links, the bridge app (network, wallets, settings, FAQ). The bridge app type-checks. A lock built by the package was read by the real extractor and run by a mainnet node in simulation (260 gas for KDA, 255 for the test token). A wallet that writes the command again before signing (seen with Linx) is accepted only if every field equals the lock. Not yet done: a real signature in eckoWALLET and in Linx, and a build of the whole app
- [x] 7b. UI, second part – written 6 Dec 2026: `KadenaChainwebDataAdapter` in the asset data adapter (balances of all supported tokens of an address in one read, total supply from the wrapped-token contract; 10 tests, and read correctly from a mainnet node for the demonstration accounts) and the Kadena scanner of `rosen-service` with its settings (schema, defaults and types generated from the schema). The service type-checks and its tests pass. It depends on the Kadena scanner and observation extractor packages, which are not published yet, so it installs only with the local link script until they are
- [ ] 7c. UI, remaining: a real signature in eckoWALLET and in Linx, a build and run of the whole app and of the service against a node, official icons in place of the three placeholders
- Open points for Rosen: the chain number of Kadena (10 here, after Base at 9 in the extractor; the UI constants have no Base yet); which explorer the links should use (KadenaScan here); the validity of Kadena addresses on the website needs the address codec release that knows Kadena
- [ ] Contracts and RWT for Kadena (contract repo) – deployment needs the Rosen team
- [ ] End-to-end test on Rosen's test setup
- [ ] Initial liquidity plan for wrapped KDA on the destination chains

## Standing checks

- **Security:** no guard key material in this repo, ever. Test keys for devnet only, generated per run.
- **Review:** targeted independent review on 6 Dec 2026 (payment verification, token contract, lock reader) and a re-check on 7 Dec 2026. Both found a way to forge a deposit in the lock reader (a transfer inside `try`; then a command with the `code` field twice); both are fixed (design 4.1). The re-check also led to refusing a payout to the bridge's own address. A further review of the whole repository on 7 Dec 2026 led to four more changes: the wallet package builds the lock again itself and requires the server's command to be equal character for character before the wallet is asked to sign; the module-hash pin is mandatory for every token other than KDA; a transaction result counts only if its block is on the canonical branch; the website backend stops when the Kadena observation extractor cannot be registered. Two more items from that review were done the same day: the guard-side chain compares the decimals of every Kadena token in the token map with the precision its module reports on chain (KDA must be 12) and builds or signs no payment until they agree, again after every token map update; and `kadena/pact/verify_deployment.py` checks a deployed wrapped token against the template from on-chain data. The 76-check devnet package passed on the real devnet on 7 Dec 2026, and `kadena/rehearsal.md` proposes the end-to-end run with Rosen's services. Still open from the reviews: several independently operated nodes for the guards (one URL is configured today); reproducible builds, which need the Kadena packages published; where an event that pays the bridge's own address should be refused (today no payment is built for it, so it stays unpaid). Not covered by the review: expiry and double-payment logic, confirmation and orphan handling, behaviour with slow or hostile nodes, scanner, service wiring. A full audit is still needed before any launch.
