# Devnet run

One package that exercises the Kadena packages of this repository on a real devnet node: real mined transactions, and a real 2-of-3 threshold key in the role of the guards' key.

```
python3 rosen_devnet.zip
```

It runs on the devnet server, against the local node on port 8080, and ends with `ALL CHECKS PASSED` or a list of the checks that failed. Results are written to `~/rosen-devnet-result.json`, the full output to `~/rosen-devnet-output.txt`, working files to `~/rosen-devnet/`.

Keys: only the devnet's public test account (`sender00`) and keys created for the run. The shares of the threshold key are test keys; they are written to `~/rosen-devnet/shares` on the devnet server and nowhere else.

## What it does

| Step | What happens | Code under test |
|---|---|---|
| 0 | Reads the node and finds a chain where `sender00` has funds (chain 2 first) | – |
| 1 | Creates a 2-of-3 threshold key with the library and calls of Rosen's signer; its `k:` account becomes the bridge wallet and is funded | `signer/` |
| 2 | A user locks 2.5 KDA with Rosen data. The lock is read back from its block and checked as an event; changed events and a transfer without Rosen data are refused | scanner network, Rosen extractor, guard-side `verifyEvent` |
| 3 | A KDA payout is built, verified, signed by two shares, submitted and confirmed. A corrupted signature and a second submission are refused | guard-side chain and network |
| 4 | The wrapped token is deployed from the template and the three deployment checks run. A token payout, a payout of KDA and token in one command, and a token lock follow. Then seven attacks, each in its own later transaction: deploy again, upgrade, write to the table, create the supply again, move tokens or KDA without the bridge key | token template, guard-side chain, extractor |
| 5 | The asset health check reads the bridge wallet | health check |
| 6 | A signed payout with a short time to live is held back until it expires: the guard-side chain reports it invalid and the node no longer accepts it | guard-side `isTxValid` |

Every payout is signed by a different pair of shares (0+1, 1+2, 0+2).

## Files

| File | Purpose |
|---|---|
| `src/run.ts` | The run |
| `signer/` | Threshold signer (Go): `keygen` and `sign`, same library and calls as Rosen's tss-api, three parties in one process |
| `launcher.py` | Start of the packed file: unpacks, picks the signer for the machine, finds Node.js 18+ (downloads Node.js 22 from nodejs.org into the run folder if the server has none) |
| `make_bundle.py` | Writes `rosen_devnet.zip` (not committed) |
| `tests/stand_in_node.py` | A stand-in for a devnet node, for testing the package before it goes to the server |
| `tests/test_package.py` | Runs the packed file against the stand-in node |

## Settings

Environment variables, all optional: `ROSEN_DEVNET_NODE` (default `http://localhost:8080`), `ROSEN_DEVNET_NETWORK` (`development`), `ROSEN_DEVNET_CHAIN` (`2`, then `0` and `1` if `sender00` has no funds there), `ROSEN_DEVNET_DEPTH` (confirmations, `3`), `ROSEN_DEVNET_WAIT` (seconds to wait for a transaction, `900`), `ROSEN_DEVNET_NODEJS` (path of a Node.js binary).

## What a pass means, and what it does not

On the Nexus devnet (7 Dec 2026, blocks 184634–184671): 76 of 76 checks passed on mined transactions, with the package built from this repository after the changes of 7 Dec. That includes the transfer inside a `try`, the command with a repeated key, a token without the pinned module hash, and token decimals that differ from the chain. An earlier run on 6 Dec passed 68 of 68.

The same package also runs against the stand-in node (`tests/test_package.py`). The stand-in checks hashes, signatures, time to live and duplicates like a node, but it does not run Pact, so a pass there shows only that the package is wired correctly.

A pass on the real devnet shows, for the first time on a chain: a threshold signature of the Rosen kind pays out of a Kadena account; the lock format is read back from mined blocks; the token cannot be upgraded or written to after deployment.

It does not show: Rosen's own guard and watcher services running with these packages (the next step), behaviour on mainnet block times and with orphaned blocks, or anything about security review. One targeted independent review has been done (payment verification, token contract, lock reader); it is not a full audit.

First run on the Nexus devnet, 4 Dec 2026: 64 of 64 checks passed (the package then had 64). In that run "creating the supply a second time" was refused because the attack passed the wrong guard; the check with the real bridge guard was added afterwards and has not yet run on a real node.

Not tested anywhere yet: the ARM64 build of the signer.

## Mainnet demonstration (`rosen_mainnet_demo.zip`)

A small public demonstration on mainnet, chain 2, with real KDA (about 1.5 KDA, most of it returned): the bridge wallet is created, 1 KDA is locked with Rosen data, and the bridge wallet pays 1 KDA back with a command built and verified by the guard-side code and signed by two of three shares. Nothing is bridged: there is no Ergo side and no Rosen service involved.

```
python3 rosen_mainnet_demo.zip prepare           # creates the keys, prints the address to fund
python3 rosen_mainnet_demo.zip run               # asks for YES, then sends the three transactions
python3 rosen_mainnet_demo.zip token            # after run: deploys a test wrapped token, pays it out, locks it back
python3 rosen_mainnet_demo.zip refund k:...      # sends what is left in the user account to this account
```

- Source: `src/mainnet.ts`. Keys and state stay in `~/rosen-mainnet-demo/` on the machine that runs it (owner-only files).
- Every step is remembered before it is sent, so running `run` again continues and never sends a step twice.
- What is public and permanent: the lock's data (`rosen` with an Ergo address and fees) and the payout's nonce (`rosen:<event id>:0`). The payout's signature looks like any single-key signature; that it came from a threshold key is shown only by the run output.
- Tested (4 Dec 2026): the whole flow, a second run, a refusal without YES and the refund against the stand-in node (`tests/test_mainnet_demo.py`); `prepare` and the funding check against real mainnet data through a read-only relay. Not yet sent on mainnet.
- `token` (added 4 Dec 2026) needs no new funding: the bridge wallet first pays 0.05 KDA to the user account for gas (a threshold-signed payout). It then deploys `free.rosen-test-token` from the template (permanent, fixed supply in the bridge wallet, no value, wraps nothing), runs the three deployment checks, pays 25.5 of the token out (threshold-signed) and locks 10 back with Rosen data. Tested against the stand-in node, including a second run; the deployment was simulated read-only on the real mainnet node (succeeds, 9,084 gas, name not taken).
