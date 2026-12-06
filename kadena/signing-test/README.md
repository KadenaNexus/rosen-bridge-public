# Signing test (T1)

**Question:** is a signature made by Rosen's EdDSA threshold signing accepted by Kadena?

**Answer (1 Dec 2026): yes.** A Kadena mainnet node accepted every threshold-signed command and rejected the corrupted control.

## What the test does

`main.go` uses the same library and calls as Rosen's `tss-api` service (`bnb-chain/tss-lib` v2.0.2, Edwards curve, same `NewLocalParty` arguments, same public key encoding). It:

1. creates a 2-of-3 key between three in-process test guards;
2. builds Kadena commands whose only signer, and sender, is the aggregated key (`k:<aggregated key>`);
3. signs each 32-byte command hash with two of the three shares;
4. checks the signature with Go's standard ed25519 verifier;
5. (`run.sh`) sends each command to a Kadena node's `/local` endpoint with `signatureVerification=true`. The node checks the signature and simulates the command. **Nothing is submitted to the chain.**

## Result

| Case | Signing guards | Standard ed25519 check | Kadena node |
|---|---|---|---|
| 1 simple command | 0 and 1 | valid | accepted, result 3 |
| 2 simple command | 1 and 2 | valid | accepted, result 3 |
| 3 payment-shaped `transfer-create` with capabilities and event-id nonce | 0 and 2 | valid | signature accepted; execution stops at "no value found in coin table" because the test account holds no KDA |
| 4 command whose hash starts with a zero byte | 0 and 1 | valid | accepted, result 3 |
| 5 control: case 1 with one signature character changed | – | – | rejected: "invalid ed25519 signature" |

Case 4 matters because threshold libraries pass the message as a big integer and can drop leading zero bytes; Rosen passes the message length explicitly, which avoids that, and the test confirms it.

Any pair of guards produces a valid signature for the same aggregated key, so the bridge wallet can be an ordinary single-key Kadena account as proposed in `../design.md` section 2.1.

## Limits of this test

- The three guards run in one process and pass messages in memory. Rosen's guards pass the same protocol messages over their network through the guard service. The cryptographic output is the same; the network layer is not exercised here.
- The commands were verified and simulated, not mined. A mined transaction needs a funded test account; that final confirmation belongs to the end-to-end rehearsal.

## Run

```bash
./run.sh            # needs Go 1.22+ and curl
NODE=https://your-node ./run.sh
```

Keys are generated fresh on every run and are not written to disk. Output goes to `out/` (ignored by git).
