#!/usr/bin/env bash
# Replaces the dev database with last night's backup of the production one: the fuel log and all prices
# the poller has collected.
#
# Reads /srv/backups/latest/Spritverbrauch/ (nightly at 03:15) and writes nothing below /srv. The
# production database itself is never opened. The old dev database is replaced, there is no way back.
#
# No arguments on purpose: Claude Code may run exactly this command without asking, once Julian has added
# it to ~/.claude/settings.json. Changes to this script need Julian's OK.
set -euo pipefail

SRC=/srv/backups/latest/Spritverbrauch/spritverbrauch.db
DIR="$HOME/dev-data/Spritverbrauch"
DST="$DIR/spritverbrauch.db"
NODE=/srv/ops/node/bin/node

if [ "$#" -ne 0 ]; then
  echo "usage: $0 (no arguments)" >&2
  exit 2
fi
if [ ! -f "$SRC" ]; then
  echo "missing: $SRC" >&2
  exit 1
fi
# The dev backend holds the file open and would go on writing to the old one.
if ss -ltn | grep -q '127.0.0.1:5200 '; then
  echo "stop the dev backend on port 5200 first" >&2
  exit 1
fi

umask 077
mkdir -p "$DIR"
chmod 700 "$DIR"
NEW="$(mktemp "$DIR/.new-XXXXXX.db")"
trap 'rm -f "$NEW" "$NEW-wal" "$NEW-shm" "$NEW-journal"' EXIT
# A real copy, never a hard link: the backup shares its files with older ones.
cp "$SRC" "$NEW"
chmod 600 "$NEW"

"$NODE" --disable-warning=ExperimentalWarning --input-type=module -e '
import { DatabaseSync } from "node:sqlite"
const db = new DatabaseSync(process.argv[1])
db.exec("PRAGMA journal_mode = DELETE")
const one = (sql) => Object.values(db.prepare(sql).get())[0]
const check = one("PRAGMA integrity_check")
if (check !== "ok") throw new Error(`integrity_check: ${check}`)
console.log(`${one("SELECT count(*) FROM price_changes")} price changes, the last run ${one("SELECT max(started_at) FROM poll_runs")}`)
db.close()
' "$NEW"

rm -f "$DST-wal" "$DST-shm"
mv "$NEW" "$DST"
echo "dev database: $DST (backup from $(date -r "$SRC" '+%Y-%m-%d %H:%M'))"
