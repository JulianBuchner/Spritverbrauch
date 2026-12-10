/**
 * SQL for the price tables (SPEC-v2 8.3). Plain functions over a DatabaseSync, no abstraction.
 */
import type { DatabaseSync } from 'node:sqlite'
import type {
  FuelType,
  PollRun,
  PriceChange,
  QueryPoint,
  RouteStation,
  StationDetails,
  StationInfo,
  StationWithPrice,
} from './shared/api.ts'
import { displayPrice } from './shared/prices.ts'
import { priceKey, type KnownState, type LastPrice, type RunWrites } from './process.ts'

// ---- poller state ------------------------------------------------------------

export function loadKnownState(db: DatabaseSync): KnownState {
  const lastPrices = new Map<string, LastPrice>()
  const rows = db
    .prepare(
      `SELECT station_id, fuel_type, price_milli, valid_from FROM (
         SELECT *, ROW_NUMBER() OVER (
           PARTITION BY station_id, fuel_type ORDER BY valid_from DESC) AS rn
         FROM price_changes)
       WHERE rn = 1`,
    )
    .all() as { station_id: number; fuel_type: string; price_milli: number; valid_from: string }[]
  for (const r of rows) {
    lastPrices.set(priceKey(r.station_id, r.fuel_type), {
      priceMilli: r.price_milli,
      validFrom: r.valid_from,
    })
  }
  const detailsJson = new Map<number, string>()
  const details = db.prepare('SELECT id, details_json FROM stations').all() as {
    id: number
    details_json: string
  }[]
  for (const d of details) detailsJson.set(d.id, d.details_json)
  return { lastPrices, detailsJson }
}

/** Applies the result of processRun in one transaction. */
export function applyRunWrites(db: DatabaseSync, w: RunWrites): void {
  const upsertWithDetails = db.prepare(
    `INSERT INTO stations (id, name, address, postal_code, city, lat, lon, details_json, open,
       open_seen_at, first_seen_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET name = excluded.name, address = excluded.address,
       postal_code = excluded.postal_code, city = excluded.city, lat = excluded.lat,
       lon = excluded.lon, details_json = excluded.details_json, open = excluded.open,
       open_seen_at = excluded.open_seen_at, last_seen_at = excluded.last_seen_at`,
  )
  const updateWithoutDetails = db.prepare(
    `UPDATE stations SET name = ?, address = ?, postal_code = ?, city = ?, lat = ?, lon = ?,
       open = ?, open_seen_at = ?, last_seen_at = ? WHERE id = ?`,
  )
  const insertPrice = db.prepare(
    `INSERT INTO price_changes (station_id, fuel_type, price_milli, valid_from, last_seen_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
  const touchPrice = db.prepare(
    `UPDATE price_changes SET last_seen_at = ?
     WHERE station_id = ? AND fuel_type = ? AND valid_from = ?`,
  )
  const setExact = db.prepare(
    `INSERT INTO current_prices (station_id, fuel_type, price_milli, price_seen_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (station_id, fuel_type) DO UPDATE SET
       price_milli = excluded.price_milli, price_seen_at = excluded.price_seen_at`,
  )
  const setMin = db.prepare(
    `INSERT INTO current_prices (station_id, fuel_type, min_price_milli, min_seen_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (station_id, fuel_type) DO UPDATE SET
       min_price_milli = excluded.min_price_milli, min_seen_at = excluded.min_seen_at`,
  )
  const open = (v: boolean | null): number | null => (v === null ? null : v ? 1 : 0)

  db.exec('BEGIN')
  try {
    for (const s of w.stations) {
      if (s.detailsJson !== null) {
        upsertWithDetails.run(
          s.id,
          s.name,
          s.address,
          s.postalCode,
          s.city,
          s.lat,
          s.lon,
          s.detailsJson,
          open(s.open),
          s.seenAt,
          s.seenAt,
          s.seenAt,
        )
      } else {
        updateWithoutDetails.run(
          s.name,
          s.address,
          s.postalCode,
          s.city,
          s.lat,
          s.lon,
          open(s.open),
          s.seenAt,
          s.seenAt,
          s.id,
        )
      }
    }
    for (const p of w.inserts) {
      insertPrice.run(p.stationId, p.fuelType, p.priceMilli, p.validFrom, p.validFrom)
    }
    for (const t of w.touches) touchPrice.run(t.lastSeenAt, t.stationId, t.fuelType, t.validFrom)
    for (const e of w.exact) setExact.run(e.stationId, e.fuelType, e.priceMilli, e.seenAt)
    for (const m of w.mins) setMin.run(m.stationId, m.fuelType, m.minMilli, m.seenAt)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

// ---- poll runs -----------------------------------------------------------------

export interface RunStats {
  finishedAt: string
  requests: number
  okRequests: number
  emptyRequests: number
  stationsSeen: number
  priceChanges: number
  error: string | null
}

export function startPollRun(db: DatabaseSync, startedAt: string): number {
  const r = db
    .prepare(
      `INSERT INTO poll_runs (started_at, requests, ok_requests, empty_requests, stations_seen,
         price_changes) VALUES (?, 0, 0, 0, 0, 0)`,
    )
    .run(startedAt)
  return Number(r.lastInsertRowid)
}

export function finishPollRun(db: DatabaseSync, id: number, s: RunStats): void {
  db.prepare(
    `UPDATE poll_runs SET finished_at = ?, requests = ?, ok_requests = ?, empty_requests = ?,
       stations_seen = ?, price_changes = ?, error = ? WHERE id = ?`,
  ).run(
    s.finishedAt,
    s.requests,
    s.okRequests,
    s.emptyRequests,
    s.stationsSeen,
    s.priceChanges,
    s.error,
    id,
  )
}

type RunRow = {
  id: number
  started_at: string
  finished_at: string | null
  requests: number
  ok_requests: number
  empty_requests: number
  stations_seen: number
  price_changes: number
  error: string | null
}

function toRun(r: RunRow): PollRun {
  return {
    id: r.id,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    requests: r.requests,
    okRequests: r.ok_requests,
    emptyRequests: r.empty_requests,
    stationsSeen: r.stations_seen,
    priceChanges: r.price_changes,
    error: r.error,
  }
}

export function recentRuns(db: DatabaseSync, limit: number): PollRun[] {
  const rows = db.prepare('SELECT * FROM poll_runs ORDER BY id DESC LIMIT ?').all(limit) as RunRow[]
  return rows.map(toRun)
}

/** A run counts as successful when at least one answer was valid and not empty. */
export function lastSuccessfulRun(db: DatabaseSync): PollRun | null {
  const row = db
    .prepare(
      `SELECT * FROM poll_runs WHERE finished_at IS NOT NULL AND ok_requests > empty_requests
       ORDER BY id DESC LIMIT 1`,
    )
    .get() as RunRow | undefined
  return row ? toRun(row) : null
}

// ---- query points ----------------------------------------------------------------

type QueryPointRow = {
  id: number
  label: string
  lat: number
  lon: number
  active: number
  created_at: string
}

function toQueryPoint(r: QueryPointRow): QueryPoint {
  return {
    id: r.id,
    label: r.label,
    lat: r.lat,
    lon: r.lon,
    active: r.active === 1,
    createdAt: r.created_at,
  }
}

export function listQueryPoints(db: DatabaseSync): QueryPoint[] {
  const rows = db.prepare('SELECT * FROM query_points ORDER BY id').all() as QueryPointRow[]
  return rows.map(toQueryPoint)
}

export function getQueryPoint(db: DatabaseSync, id: number): QueryPoint | null {
  const row = db.prepare('SELECT * FROM query_points WHERE id = ?').get(id) as
    QueryPointRow | undefined
  return row ? toQueryPoint(row) : null
}

export function createQueryPoint(
  db: DatabaseSync,
  p: { label: string; lat: number; lon: number; active: boolean },
  now: string,
): QueryPoint {
  const r = db
    .prepare(
      'INSERT INTO query_points (label, lat, lon, active, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(p.label, p.lat, p.lon, p.active ? 1 : 0, now)
  return getQueryPoint(db, Number(r.lastInsertRowid)) as QueryPoint
}

export function updateQueryPoint(db: DatabaseSync, p: QueryPoint): void {
  db.prepare('UPDATE query_points SET label = ?, lat = ?, lon = ?, active = ? WHERE id = ?').run(
    p.label,
    p.lat,
    p.lon,
    p.active ? 1 : 0,
    p.id,
  )
}

export function deleteQueryPoint(db: DatabaseSync, id: number): boolean {
  return Number(db.prepare('DELETE FROM query_points WHERE id = ?').run(id).changes) > 0
}

// ---- route stations --------------------------------------------------------------

export function routeStationIds(db: DatabaseSync): Set<number> {
  const rows = db.prepare('SELECT station_id FROM route_stations').all() as {
    station_id: number
  }[]
  return new Set(rows.map((r) => r.station_id))
}

type RouteRow = {
  station_id: number
  added_at: string
  name: string | null
  address: string | null
  city: string | null
}

const ROUTE_SELECT = `SELECT r.station_id, r.added_at, s.name, s.address, s.city
  FROM route_stations r LEFT JOIN stations s ON s.id = r.station_id`

function toRouteStation(r: RouteRow): RouteStation {
  return {
    stationId: r.station_id,
    addedAt: r.added_at,
    name: r.name,
    address: r.address,
    city: r.city,
  }
}

export function listRouteStations(db: DatabaseSync): RouteStation[] {
  const rows = db.prepare(`${ROUTE_SELECT} ORDER BY r.added_at, r.station_id`).all() as RouteRow[]
  return rows.map(toRouteStation)
}

export function getRouteStation(db: DatabaseSync, id: number): RouteStation | null {
  const row = db.prepare(`${ROUTE_SELECT} WHERE r.station_id = ?`).get(id) as RouteRow | undefined
  return row ? toRouteStation(row) : null
}

/** Adds the station to the commute list; an existing entry keeps its added_at. */
export function addRouteStation(db: DatabaseSync, id: number, now: string): void {
  db.prepare('INSERT OR IGNORE INTO route_stations (station_id, added_at) VALUES (?, ?)').run(
    id,
    now,
  )
}

export function removeRouteStation(db: DatabaseSync, id: number): boolean {
  return Number(db.prepare('DELETE FROM route_stations WHERE station_id = ?').run(id).changes) > 0
}

// ---- stations and prices -----------------------------------------------------------

type StationRow = {
  id: number
  name: string
  address: string | null
  postal_code: string | null
  city: string | null
  lat: number
  lon: number
  details_json: string
  open: number | null
  open_seen_at: string | null
}

function toStation(r: StationRow, route: Set<number>): StationInfo {
  return {
    id: r.id,
    name: r.name,
    address: r.address,
    postalCode: r.postal_code,
    city: r.city,
    lat: r.lat,
    lon: r.lon,
    details: JSON.parse(r.details_json) as StationDetails,
    open: r.open === null ? null : r.open === 1,
    openSeenAt: r.open_seen_at,
    onRoute: route.has(r.id),
  }
}

export function listStations(db: DatabaseSync): StationInfo[] {
  const route = routeStationIds(db)
  const rows = db.prepare('SELECT * FROM stations ORDER BY name, id').all() as StationRow[]
  return rows.map((r) => toStation(r, route))
}

export function currentPrices(db: DatabaseSync, fuel: FuelType): StationWithPrice[] {
  const route = routeStationIds(db)
  const current = new Map<
    number,
    {
      price_milli: number | null
      price_seen_at: string | null
      min_price_milli: number | null
      min_seen_at: string | null
    }
  >()
  const cur = db.prepare('SELECT * FROM current_prices WHERE fuel_type = ?').all(fuel) as {
    station_id: number
    price_milli: number | null
    price_seen_at: string | null
    min_price_milli: number | null
    min_seen_at: string | null
  }[]
  for (const c of cur) current.set(c.station_id, c)

  // Last two changes per station: valid_from of the last one, price of the one before.
  const last = new Map<number, { validFrom: string; previousMilli: number | null }>()
  const changes = db
    .prepare(
      `SELECT station_id, price_milli, valid_from, rn FROM (
         SELECT *, ROW_NUMBER() OVER (PARTITION BY station_id ORDER BY valid_from DESC) AS rn
         FROM price_changes WHERE fuel_type = ?)
       WHERE rn <= 2 ORDER BY station_id, rn`,
    )
    .all(fuel) as { station_id: number; price_milli: number; valid_from: string; rn: number }[]
  for (const c of changes) {
    if (c.rn === 1) last.set(c.station_id, { validFrom: c.valid_from, previousMilli: null })
    else {
      const l = last.get(c.station_id)
      if (l) l.previousMilli = c.price_milli
    }
  }

  const rows = db.prepare('SELECT * FROM stations ORDER BY name, id').all() as StationRow[]
  return rows.map((r) => {
    const c = current.get(r.id)
    return {
      ...toStation(r, route),
      price: displayPrice(
        c
          ? {
              priceMilli: c.price_milli,
              priceSeenAt: c.price_seen_at,
              minPriceMilli: c.min_price_milli,
              minSeenAt: c.min_seen_at,
            }
          : null,
        last.get(r.id) ?? null,
      ),
    }
  })
}

/** Rows in [from, to] plus, per station, the last row before `from` (SPEC-v2 8.4). */
export function priceChangesBetween(
  db: DatabaseSync,
  fuel: FuelType,
  from: string,
  to: string,
): PriceChange[] {
  const rows = db
    .prepare(
      `SELECT station_id, price_milli, valid_from, last_seen_at FROM price_changes
       WHERE fuel_type = ? AND valid_from >= ? AND valid_from <= ?
       UNION ALL
       SELECT station_id, price_milli, valid_from, last_seen_at FROM (
         SELECT *, ROW_NUMBER() OVER (PARTITION BY station_id ORDER BY valid_from DESC) AS rn
         FROM price_changes WHERE fuel_type = ? AND valid_from < ?)
       WHERE rn = 1
       ORDER BY station_id, valid_from`,
    )
    .all(fuel, from, to, fuel, from) as {
    station_id: number
    price_milli: number
    valid_from: string
    last_seen_at: string
  }[]
  return rows.map((r) => ({
    stationId: r.station_id,
    priceMilli: r.price_milli,
    validFrom: r.valid_from,
    lastSeenAt: r.last_seen_at,
  }))
}

/** Stations whose exact price was seen in or after the given run start (and is displayed). */
export function countCurrentExact(db: DatabaseSync, fuel: FuelType, since: string): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS n FROM current_prices
       WHERE fuel_type = ? AND price_seen_at IS NOT NULL AND price_seen_at >= ?
         AND (min_seen_at IS NULL OR price_seen_at > min_seen_at)`,
    )
    .get(fuel, since) as { n: number }
  return row.n
}
