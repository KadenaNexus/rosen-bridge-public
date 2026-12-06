#!/usr/bin/env bash
# Local development link between the upstream snapshots.
#
# The guard-service and scanner packages import the Kadena extractor and address
# codec from the published @rosen-bridge packages, which do not contain Kadena
# yet. This script builds them from our utils snapshot and copies the build
# output into the node_modules of guard-service, scanner, watcher and ui, so the Kadena
# packages there can be compiled and tested here. Nothing it changes is committed (node_modules is ignored).
#
# Run after `npm install --ignore-scripts` in upstream/utils and in each target
# (upstream/guard-service, upstream/scanner, upstream/watcher, upstream/ui). A target without node_modules is
# skipped.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
UTILS="$ROOT/upstream/utils"

(cd "$UTILS/packages/rosen-extractor" && npx tsc --build tsconfig.build.json)
(cd "$UTILS/packages/address-codec" && npx tsc --build tsconfig.build.json)

copy() { # <package dir in utils> <package name> [new]
  local version_local version_target
  version_local=$(node -p "require('$1/package.json').version")
  if [ -f "$TARGET/$2/package.json" ]; then
    version_target=$(node -p "require('$TARGET/$2/package.json').version")
    if [ "$version_local" != "$version_target" ]; then
      echo "version mismatch for $2: local $version_local, installed $version_target" >&2
      exit 1
    fi
  elif [ "${3:-}" = "new" ]; then
    mkdir -p "$TARGET/$2"
    cp "$1/package.json" "$TARGET/$2/package.json"
  else
    echo "skipped $2 (not installed in this repository)"
    return 0
  fi
  rm -rf "$TARGET/$2/dist"
  cp -r "$1/dist" "$TARGET/$2/dist"
  echo "linked $2@$version_local"
}

for repo in guard-service scanner watcher ui; do
  TARGET="$ROOT/upstream/$repo/node_modules/@rosen-bridge"
  if [ ! -d "$TARGET" ]; then
    echo "skipped $repo (no node_modules)"
    continue
  fi
  echo "== $repo"
  copy "$UTILS/packages/rosen-extractor" rosen-extractor
  copy "$UTILS/packages/address-codec" address-codec
  # the Kadena codec is a new package: add it only next to the address codec
  if [ -d "$TARGET/address-codec" ]; then
    copy "$UTILS/packages/address-codec-chains/kadena" address-codec-kadena new
  fi
  # the watcher and the website backend (ui) also need the Kadena scanner and
  # observation extractor, which live in the scanner snapshot
  if [ "$repo" = "watcher" ] || [ "$repo" = "ui" ]; then
    SCANNER="$ROOT/upstream/scanner/packages"
    (cd "$SCANNER/scanners/kadena-scanner" && npx tsc --build tsconfig.build.json)
    (cd "$SCANNER/observation-extractors/kadena-observation-extractor" && npx tsc --build tsconfig.build.json)
    copy "$SCANNER/scanners/kadena-scanner" kadena-scanner new
    copy "$SCANNER/observation-extractors/kadena-observation-extractor" kadena-observation-extractor new
  fi
done
