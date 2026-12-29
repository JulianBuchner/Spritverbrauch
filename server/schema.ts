/**
 * SQLite schema of the backend (SPEC-v2 8.3). The `docs` table of the document store stays as it
 * was; all other tables are versioned with `PRAGMA user_version` and created by numbered
 * migrations, run at startup. Times are ISO-8601 in UTC.
 */
import type { DatabaseSync } from 'node:sqlite'

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')"

/** Appendix A: query points (Diesel coverage test of 2026-12-09). */
const SEED_QUERY_POINTS: readonly [string, number, number][] = [
  ['Steinbach an der Steyr', 47.9711, 14.2669],
  ['Grünburg', 47.9719, 14.2778],
  ['Waldneukirchen', 47.9969, 14.2614],
  ['Sierning', 48.0447, 14.31],
  ['Steyr-Tabor', 48.035, 14.4],
  ['Steyr Zentrum', 48.0389, 14.4192],
  ['Steyr Münichholz/Haagerstraße', 48.058, 14.445],
  ['Steyr Ennser Straße/Dietach', 48.075, 14.425],
]

/** Appendix A: E-Control ids of the 17 stations along the commute. */
const SEED_ROUTE_STATION_IDS: readonly number[] = [
  4189, 1476371, 1254039, 1076805, 35603, 33722, 591002, 412, 1354690, 1473837, 180, 35611, 4080,
  1354950, 1497652, 326, 1474008,
]

function sqlString(s: string): string {
  return `'${s.replaceAll("'", "''")}'`
}

/** Migration n is MIGRATIONS[n - 1]; user_version = number of applied migrations. */
export const MIGRATIONS: readonly string[] = [
  // 1: price tables + seed (once; deleted points do not come back).
  `
  CREATE TABLE stations (
    id            INTEGER PRIMARY KEY,
    name          TEXT NOT NULL,
    address       TEXT,
    postal_code   TEXT,
    city          TEXT,
    lat           REAL NOT NULL,
    lon           REAL NOT NULL,
    details_json  TEXT NOT NULL,
    open          INTEGER,
    open_seen_at  TEXT,
    first_seen_at TEXT NOT NULL,
    last_seen_at  TEXT NOT NULL
  );
  CREATE TABLE route_stations (
    station_id INTEGER PRIMARY KEY,
    added_at   TEXT NOT NULL
  );
  CREATE TABLE query_points (
    id         INTEGER PRIMARY KEY,
    label      TEXT NOT NULL,
    lat        REAL NOT NULL,
    lon        REAL NOT NULL,
    active     INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );
  CREATE TABLE price_changes (
    station_id   INTEGER NOT NULL,
    fuel_type    TEXT NOT NULL,
    price_milli  INTEGER NOT NULL,
    valid_from   TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    PRIMARY KEY (station_id, fuel_type, valid_from)
  );
  CREATE TABLE current_prices (
    station_id      INTEGER NOT NULL,
    fuel_type       TEXT NOT NULL,
    price_milli     INTEGER,
    price_seen_at   TEXT,
    min_price_milli INTEGER,
    min_seen_at     TEXT,
    PRIMARY KEY (station_id, fuel_type)
  );
  CREATE TABLE poll_runs (
    id             INTEGER PRIMARY KEY,
    started_at     TEXT NOT NULL,
    finished_at    TEXT,
    requests       INTEGER NOT NULL,
    ok_requests    INTEGER NOT NULL,
    empty_requests INTEGER NOT NULL,
    stations_seen  INTEGER NOT NULL,
    price_changes  INTEGER NOT NULL,
    error          TEXT
  );
  ${SEED_QUERY_POINTS.map(
    ([label, lat, lon]) =>
      `INSERT INTO query_points (label, lat, lon, active, created_at) VALUES (${sqlString(label)}, ${lat}, ${lon}, 1, ${NOW});`,
  ).join('\n  ')}
  ${SEED_ROUTE_STATION_IDS.map(
    (id) => `INSERT INTO route_stations (station_id, added_at) VALUES (${id}, ${NOW});`,
  ).join('\n  ')}
  `,
  // 2: settings per hub user (server/settings.ts); a missing row means the standard.
  `
  CREATE TABLE user_settings (
    user  TEXT NOT NULL,
    key   TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (user, key)
  ) WITHOUT ROWID;
  `,
]

/** Creates the docs table (unchanged from v1) and applies all pending migrations. */
export function migrate(db: DatabaseSync): void {
  db.exec(
    'CREATE TABLE IF NOT EXISTS docs (' +
      'key TEXT PRIMARY KEY, data TEXT NOT NULL, rev INTEGER NOT NULL, updated_at TEXT NOT NULL)',
  )
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number }
  for (let v = row.user_version; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN')
    try {
      db.exec(MIGRATIONS[v])
      db.exec(`PRAGMA user_version = ${v + 1}`)
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
}
