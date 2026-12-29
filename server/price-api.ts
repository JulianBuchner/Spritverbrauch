/**
 * Price API routes (SPEC-v2 8.4). Paths arrive without the hub prefix, like /docs.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { DatabaseSync } from 'node:sqlite'
import type {
  CurrentPricesResponse,
  FuelType,
  PollerStatusResponse,
  PriceChangesResponse,
  PutRouteStationResponse,
  QueryPoint,
  QueryPointsResponse,
  RouteStationsResponse,
  StationsResponse,
} from './shared/api.ts'
import { readJson, sendError, sendJson } from './http.ts'
import { distanceKm, isLatitude, isLongitude } from './geo.ts'
import type { NearbyResult } from './nearby.ts'
import {
  POLLED_FUEL_TYPES,
  REQUEST_PAUSE_MS,
  REQUEST_TIMEOUT_MS,
  RUN_TIMES,
  type Poller,
} from './poller.ts'
import {
  addRouteStation,
  countCurrentExact,
  createQueryPoint,
  currentPrices,
  deleteQueryPoint,
  getQueryPoint,
  getRouteStation,
  lastSuccessfulRun,
  listQueryPoints,
  listRouteStations,
  listStations,
  priceChangesBetween,
  recentRuns,
  removeRouteStation,
  updateQueryPoint,
} from './store.ts'

export interface PriceApiContext {
  db: DatabaseSync
  nearby: (lat: number, lon: number, fuel: FuelType) => Promise<NearbyResult>
  poller: Poller | null
  now?: () => number
}

const FUEL_TYPES: ReadonlySet<string> = new Set(['DIE', 'SUP', 'GAS'])
/** Route stations get a query point unless an active one lies closer than this. */
const QUERY_POINT_RADIUS_KM = 1
const MAX_LABEL_LENGTH = 100

type Obj = Record<string, unknown>

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function fuelParam(url: URL): FuelType | null {
  const fuel = url.searchParams.get('fuel') ?? 'DIE'
  return FUEL_TYPES.has(fuel) ? (fuel as FuelType) : null
}

function isoParam(url: URL, name: string): string | null {
  const v = url.searchParams.get(name)
  if (v === null) return null
  const t = Date.parse(v)
  return Number.isNaN(t) ? null : new Date(t).toISOString()
}

function coordParam(url: URL, name: string): number | null {
  const v = url.searchParams.get(name)
  if (v === null || v.trim() === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function validLabel(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== '' && v.length <= MAX_LABEL_LENGTH
}

/** Sends an error and reports the request as handled. */
function fail(res: ServerResponse, status: number, error: string): true {
  sendError(res, status, error)
  return true
}

function idParam(s: string): number | null {
  const n = Number(s)
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

/** Handles the request if the path belongs to the price API; returns false otherwise. */
export async function handlePriceApi(
  ctx: PriceApiContext,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<boolean> {
  const { db } = ctx
  const now = (): string => new Date((ctx.now ?? Date.now)()).toISOString()
  const path = url.pathname
  const method = req.method ?? 'GET'

  if (path === '/prices/current' && method === 'GET') {
    const fuel = fuelParam(url)
    if (!fuel) return fail(res, 400, 'invalid_fuel')
    const body: CurrentPricesResponse = {
      fuel,
      asOf: lastSuccessfulRun(db)?.finishedAt ?? null,
      stations: currentPrices(db, fuel),
    }
    sendJson(res, 200, body)
    return true
  }

  if (path === '/prices/changes' && method === 'GET') {
    const fuel = fuelParam(url)
    if (!fuel) return fail(res, 400, 'invalid_fuel')
    const from = isoParam(url, 'from')
    const to = isoParam(url, 'to')
    if (!from || !to || from > to) return fail(res, 400, 'invalid_range')
    const body: PriceChangesResponse = {
      fuel,
      from,
      to,
      changes: priceChangesBetween(db, fuel, from, to),
    }
    sendJson(res, 200, body)
    return true
  }

  if (path === '/stations' && method === 'GET') {
    const body: StationsResponse = { stations: listStations(db) }
    sendJson(res, 200, body)
    return true
  }

  if (path === '/nearby' && method === 'GET') {
    const fuel = fuelParam(url)
    const lat = coordParam(url, 'lat')
    const lon = coordParam(url, 'lon')
    if (!fuel) return fail(res, 400, 'invalid_fuel')
    if (!isLatitude(lat) || !isLongitude(lon)) return fail(res, 400, 'invalid_coords')
    const result = await ctx.nearby(lat, lon, fuel)
    if (result.status === 200) sendJson(res, 200, result.body)
    else sendError(res, result.status, result.error)
    return true
  }

  if (path === '/poller/status' && method === 'GET') {
    const last = lastSuccessfulRun(db)
    const next = ctx.poller?.nextRunAt() ?? null
    const body: PollerStatusResponse = {
      enabled: ctx.poller !== null,
      fuelTypes: [...POLLED_FUEL_TYPES],
      runTimes: [...RUN_TIMES],
      pauseMs: REQUEST_PAUSE_MS,
      timeoutMs: REQUEST_TIMEOUT_MS,
      nextRunAt: next === null ? null : new Date(next).toISOString(),
      lastSuccessAt: last?.finishedAt ?? null,
      stationsWithCurrentPrice: last ? countCurrentExact(db, 'DIE', last.startedAt) : 0,
      runs: recentRuns(db, 20),
    }
    sendJson(res, 200, body)
    return true
  }

  if (path === '/route-stations' && method === 'GET') {
    const body: RouteStationsResponse = { routeStations: listRouteStations(db) }
    sendJson(res, 200, body)
    return true
  }

  const routeMatch = /^\/route-stations\/([^/]+)$/.exec(path)
  if (routeMatch) {
    const id = idParam(routeMatch[1])
    if (id === null) return fail(res, 400, 'invalid_id')
    if (method === 'PUT') {
      const body = await readJson(req, res)
      if (body === undefined) return true
      // "Rückgängig" after a removal: only the entry of the list, never a new query point.
      if (isObj(body) && body.restore === true) {
        addRouteStation(db, id, now())
        const out: PutRouteStationResponse = {
          routeStation: getRouteStation(db, id)!,
          createdQueryPoint: null,
        }
        sendJson(res, 200, out)
        return true
      }
      if (!isObj(body) || !validLabel(body.name)) return fail(res, 400, 'invalid_name')
      if (!isLatitude(body.lat) || !isLongitude(body.lon)) {
        return fail(res, 400, 'invalid_coords')
      }
      const { lat, lon } = body
      const name = body.name.trim()
      const ts = now()
      let createdQueryPoint: QueryPoint | null = null
      db.exec('BEGIN')
      try {
        addRouteStation(db, id, ts)
        const covered = listQueryPoints(db).some(
          (p) => p.active && distanceKm(p.lat, p.lon, lat, lon) < QUERY_POINT_RADIUS_KM,
        )
        if (!covered)
          createdQueryPoint = createQueryPoint(db, { label: name, lat, lon, active: true }, ts)
        db.exec('COMMIT')
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
      const out: PutRouteStationResponse = {
        routeStation: getRouteStation(db, id)!,
        createdQueryPoint,
      }
      sendJson(res, 200, out)
      return true
    }
    if (method === 'DELETE') {
      if (!removeRouteStation(db, id)) return fail(res, 404, 'not_found')
      sendJson(res, 200, { ok: true })
      return true
    }
    res.setHeader('Allow', 'PUT, DELETE')
    sendError(res, 405, 'method_not_allowed')
    return true
  }

  if (path === '/query-points') {
    if (method === 'GET') {
      const body: QueryPointsResponse = { queryPoints: listQueryPoints(db) }
      sendJson(res, 200, body)
      return true
    }
    if (method === 'POST') {
      const body = await readJson(req, res)
      if (body === undefined) return true
      if (!isObj(body) || !validLabel(body.label)) return fail(res, 400, 'invalid_label')
      if (!isLatitude(body.lat) || !isLongitude(body.lon)) {
        return fail(res, 400, 'invalid_coords')
      }
      if (body.active !== undefined && typeof body.active !== 'boolean') {
        return fail(res, 400, 'invalid_active')
      }
      const point = createQueryPoint(
        db,
        { label: body.label.trim(), lat: body.lat, lon: body.lon, active: body.active ?? true },
        now(),
      )
      sendJson(res, 201, point)
      return true
    }
    res.setHeader('Allow', 'GET, POST')
    sendError(res, 405, 'method_not_allowed')
    return true
  }

  const pointMatch = /^\/query-points\/([^/]+)$/.exec(path)
  if (pointMatch) {
    const id = idParam(pointMatch[1])
    if (id === null) return fail(res, 400, 'invalid_id')
    if (method === 'PATCH') {
      const body = await readJson(req, res)
      if (body === undefined) return true
      const point = getQueryPoint(db, id)
      if (!point) return fail(res, 404, 'not_found')
      if (!isObj(body)) return fail(res, 400, 'invalid_body')
      if (body.label !== undefined && !validLabel(body.label)) {
        return fail(res, 400, 'invalid_label')
      }
      if (body.lat !== undefined && !isLatitude(body.lat)) {
        return fail(res, 400, 'invalid_coords')
      }
      if (body.lon !== undefined && !isLongitude(body.lon)) {
        return fail(res, 400, 'invalid_coords')
      }
      if (body.active !== undefined && typeof body.active !== 'boolean') {
        return fail(res, 400, 'invalid_active')
      }
      const updated: QueryPoint = {
        ...point,
        label: typeof body.label === 'string' ? body.label.trim() : point.label,
        lat: typeof body.lat === 'number' ? body.lat : point.lat,
        lon: typeof body.lon === 'number' ? body.lon : point.lon,
        active: typeof body.active === 'boolean' ? body.active : point.active,
      }
      updateQueryPoint(db, updated)
      sendJson(res, 200, updated)
      return true
    }
    if (method === 'DELETE') {
      if (!deleteQueryPoint(db, id)) return fail(res, 404, 'not_found')
      sendJson(res, 200, { ok: true })
      return true
    }
    res.setHeader('Allow', 'PATCH, DELETE')
    sendError(res, 405, 'method_not_allowed')
    return true
  }

  return false
}
