# Rosen Bridge – Kadena integration workspace

Working repository of Kadena Nexus for adding Kadena (Community Edition) as a chain on [Rosen Bridge](https://github.com/rosen-bridge).

## Layout

| Path | Content |
|---|---|
| `kadena/` | The Kadena design document, measurements, work plan, wrapped-token contract, devnet run and mainnet demonstration |
| `upstream/` | Snapshots of the public Rosen Bridge repositories with the Kadena packages written inside them. See `UPSTREAM.md` for the exact commits the snapshots were taken from |

Kadena packages sit at the paths Rosen's guide (RCS-003) requires, for example `upstream/guard-service/packages/chains/kadena`. Every difference between a snapshot and its commit in `UPSTREAM.md` is Kadena work.

## Status

Draft, not in production. Tested by unit tests, on a Kadena devnet and with small amounts on mainnet. Not yet run together with Rosen's watchers, guards or signing service. One targeted independent review has been done; it is not a full audit.

## Licenses

The Rosen Bridge code under `upstream/` is copyright Rosen Bridge and MIT licensed; each snapshot keeps its own `LICENSE` file. The Kadena additions by Kadena Nexus are MIT licensed as well, see `LICENSE`.
