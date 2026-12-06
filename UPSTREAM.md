# Upstream snapshots

Taken on 2026-12-01 from the public Rosen Bridge GitHub organization. Each folder under `upstream/` started as the tree of the commit below; the Kadena work is every difference from that commit.

| Folder | Source | Branch | Commit | Commit date | License |
|---|---|---|---|---|---|
| guard-service | https://github.com/rosen-bridge/guard-service | dev | `de460e3539ad5cceb523004fc8c49c93ea76f99a` | 2026-11-29 | MIT License |
| scanner | https://github.com/rosen-bridge/scanner | dev | `f69dba92cc8a4d93e2ee0ba9fddc944c689eeee6` | 2026-11-29 | MIT License |
| utils | https://github.com/rosen-bridge/utils | dev | `28e3bd960d10b662eef3c05c29e11e0acb9372ae` | 2026-10-01 | MIT License |
| watcher | https://github.com/rosen-bridge/watcher | dev | `68c8b474e129d9f2bd85744173e24cb547908dcd` | 2026-11-30 | MIT License |
| health-check | https://github.com/rosen-bridge/health-check | dev | `8612db85d00db32651a5fbaa9bde7dd075a651e3` | 2026-09-18 | MIT License |
| sign-protocols | https://github.com/rosen-bridge/sign-protocols | dev | `4a7a62c971ed4b3497f7b4c2b485c2bde4debb58` | 2026-11-10 | MIT License |
| contract | https://github.com/rosen-bridge/contract | dev | `99ba8fe125d265c7afa89a326883b572b29a5301` | 2026-11-16 | MIT License |
| ui | https://github.com/rosen-bridge/ui | dev | `88f2e65d0755b28e3ae2d0886b54417b5b2df429` | 2026-11-30 | MIT License |

Not included: Rosen's `rcs` and `docs` repositories (no license file; read them at their source); `rosen-chains` (archived in February 2026; its packages now live in `guard-service/packages`).

## Refreshing a snapshot

Replace the folder with a newer upstream tree in a commit that contains nothing else, and update the table above. Keep Kadena changes in separate commits.
