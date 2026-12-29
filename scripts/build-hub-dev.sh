#!/usr/bin/env bash
# Builds the present state for the hub tile "Spritverbrauch (Dev)": hub-dev/dist with the base path of the
# tile, and hub-dev/deploy-info.json for the line below it. The hub serves the folder as it is, a new
# build is visible at once. The data come from the dev API on port 5200 (npm run dev:server).
#
# The tile and the production app share one origin. The data are kept apart by their name in the
# browser (src/data/storageSpace.ts); only theme and the copy of accent and language are the same in both.
set -euo pipefail
cd "$(dirname "$0")/.."

BASE_PATH=/SpritverbrauchDev/ npx vite build --config scripts/build.config.ts --outDir hub-dev/dist

dirty=false
[ -z "$(git status --porcelain)" ] || dirty=true
printf '{"commit":"%s","commitDate":"%s","deployedAt":"%s","dirty":%s}\n' \
  "$(git rev-parse --short HEAD)" "$(git show -s --format=%cI HEAD)" "$(date -Iseconds)" "$dirty" \
  >hub-dev/deploy-info.json
