# Wrapped-token contract

`wrapped-token.pact` is the template for assets that arrive on Kadena through the bridge (for example a wrapped ERG). One module is deployed per asset.

## Properties

- **Standard token.** Implements `fungible-v2`, so wallets, explorers and exchanges on Kadena treat it like any other token, and the guard-side payout command works with it unchanged.
- **Fixed supply.** The whole supply is created once, in the deployment transaction, and placed in the bridge wallet. There is no mint and no burn function. The bridge pays users out of its wallet and receives tokens back when users bridge out.
- **Not upgradable.** The governance capability always fails, so nobody – not the deployer, not the guards, not Kadena Nexus – can change the module or write to its table after deployment.
- **Bridge chain only.** Cross-chain transfers are refused, matching the decision to keep the bridge on one chain.
- **Single-key accounts are protected.** A `k:` account can only be created with the guard of its own key, and its guard cannot be rotated.

## Files

| File | Purpose |
|---|---|
| `wrapped-token.pact` | The template |
| `render.py` | Fills in namespace, module name, bridge wallet, supply and decimals, with checks on each value |
| `test_on_node.py` | 19 scenarios run by the Pact engine of a live node, as simulations (nothing is deployed) |

```bash
./render.py <namespace> <module> k:<bridge key> <supply> <decimals> > token.pact
./test_on_node.py                 # default: the community mainnet node
./test_on_node.py https://<node>/chainweb/0.0/<network>
```

## Test result (3 Dec 2026, mainnet node, simulations)

19 of 19 scenarios pass: deployment and supply, payout to a new account, transfers back, exact smallest-unit amounts, and the rejections (second creation of the supply, wrong bridge guard, transfer by a non-owner, transfer beyond the signed amount, overdraft, too many decimals, zero amount, wrong guard for a `k:` account, wrong guard for an existing account, guard rotation, cross-chain transfer). Deployment used 9,135 gas.

## The one rule for deployment

Inside the transaction that deploys a module, the deployer has full rights over it; that is how Pact works and it cannot be switched off (scenario "caution" in the tests shows it). From the next transaction on, nobody has those rights.

So a deployment is trustworthy only if **the deployment transaction contains the rendered template and nothing else**. To check a deployed token:

1. Render the template with the published values and compare it, character for character, with the code of the deployment transaction.
2. Compare the module hash on chain with the hash from a simulation of the same rendered text.
3. Read `total-supply` and the balance of the bridge wallet at the deployment block: they must be equal.

A small script for these three checks is on the plan for the devnet step, where a real deployment exists to check.

## Not yet tested

An upgrade attempt and a table write against **this** module from a later transaction. Both need a deployed module, so they belong to the devnet tests. The governance pattern itself is confirmed on the chain's `coin` module, which uses the same one.
