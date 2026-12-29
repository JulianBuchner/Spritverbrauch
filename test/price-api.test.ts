import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { DatabaseSync } from 'node:sqlite'
import { openDatabase } from '../server/db.ts'
import { handlePriceApi, type PriceApiContext } from '../server/price-api.ts'
import { applyRunWrites, finishPollRun, loadKnownState, startPollRun } from '../server/store.ts'
import { processRun } from '../server/process.ts'
import { parseByAddressResponse } from '../server/econtrol.ts'
import { loadFixture } from './fixtures/load.ts'
import type {
  CurrentPricesResponse,
  PriceChangesResponse,
  PutRouteStationResponse,
  QueryPoint,
  QueryPointsResponse,
} from '../server/shared/api.ts'

let db: DatabaseSync
let server: Server
let base: string

beforeAll(async () => {
  db = openDatabase(':memory:')
  // Two runs: P1 at 05:00 and at 07:00 UTC; at 07:00 BP Sierning (35603) dropped to 1,899.
  const p1 = parseByAddressResponse(loadFixture('p1'))
  const run1 = processRun(
    [{ fuelType: 'DIE', fetchedAt: '2026-12-10T05:00:00.000Z', stations: p1 }],
    {
      lastPrices: new Map(),
      detailsJson: new Map(),
    },
  )
  applyRunWrites(db, run1)
  const id = startPollRun(db, '2026-12-10T05:00:00.000Z')
  finishPollRun(db, id, {
    finishedAt: '2026-12-10T05:00:10.000Z',
    requests: 1,
    okRequests: 1,
    emptyRequests: 0,
    stationsSeen: 10,
    priceChanges: 5,
    error: null,
  })
  const cheaper = p1.map((s) =>
    s.id === 35603 ? { ...s, prices: [{ fuelType: 'DIE', priceMilli: 1899 }] } : s,
  )
  applyRunWrites(
    db,
    processRun(
      [{ fuelType: 'DIE', fetchedAt: '2026-12-10T07:00:00.000Z', stations: cheaper }],
      loadKnownState(db),
    ),
  )

  const ctx: PriceApiContext = {
    db,
    poller: null,
    now: () => Date.parse('2026-12-10T08:00:00Z'),
    nearby: async () => ({ status: 502, error: 'upstream' }),
  }
  server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    void handlePriceApi(ctx, req, res, url).then((handled) => {
      if (!handled) {
        res.writeHead(404)
        res.end()
      }
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  server.close()
  db.close()
})

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: res.status, json: (await res.json()) as unknown, headers: res.headers }
}

describe('GET /prices/current', () => {
  it('lists stations with display price, previous price, route flag and asOf', async () => {
    const r = await call('GET', '/prices/current?fuel=DIE')
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('no-store')
    const body = r.json as CurrentPricesResponse
    expect(body.asOf).toBe('2026-12-10T05:00:10.000Z')
    const bp = body.stations.find((s) => s.id === 35603)
    expect(bp?.onRoute).toBe(true)
    expect(bp?.price).toEqual({
      kind: 'exact',
      priceMilli: 1899,
      seenAt: '2026-12-10T07:00:00.000Z',
      validFrom: '2026-12-10T07:00:00.000Z',
      previousMilli: 1909,
    })
    const shell = body.stations.find((s) => s.id === 307173)
    expect(shell?.onRoute).toBe(false)
    expect(shell?.price).toMatchObject({ kind: 'min', minMilli: 1916 })
  })

  it('rejects unknown fuel types', async () => {
    expect((await call('GET', '/prices/current?fuel=XYZ')).status).toBe(400)
  })
})

describe('GET /prices/changes', () => {
  it('returns changes in the range plus the last change before it', async () => {
    const r = await call(
      'GET',
      '/prices/changes?fuel=DIE&from=2026-12-10T06:00:00Z&to=2026-12-10T23:00:00Z',
    )
    expect(r.status).toBe(200)
    const changes = (r.json as PriceChangesResponse).changes.filter((c) => c.stationId === 35603)
    expect(changes).toEqual([
      {
        stationId: 35603,
        priceMilli: 1909,
        validFrom: '2026-12-10T05:00:00.000Z',
        lastSeenAt: '2026-12-10T05:00:00.000Z',
      },
      {
        stationId: 35603,
        priceMilli: 1899,
        validFrom: '2026-12-10T07:00:00.000Z',
        lastSeenAt: '2026-12-10T07:00:00.000Z',
      },
    ])
    // Unchanged stations appear once, with their confirmation at 07:00.
    expect((r.json as PriceChangesResponse).changes.filter((c) => c.stationId === 1476371)).toEqual(
      [
        {
          stationId: 1476371,
          priceMilli: 1875,
          validFrom: '2026-12-10T05:00:00.000Z',
          lastSeenAt: '2026-12-10T07:00:00.000Z',
        },
      ],
    )
  })

  it('requires a valid range', async () => {
    expect(
      (await call('GET', '/prices/changes?fuel=DIE&from=x&to=2026-12-10T23:00:00Z')).status,
    ).toBe(400)
    expect((await call('GET', '/prices/changes?fuel=DIE')).status).toBe(400)
  })
})

describe('GET /stations, /nearby', () => {
  it('lists known stations with details', async () => {
    const r = await call('GET', '/stations')
    const stations = (
      r.json as { stations: { id: number; details: { openingHours: unknown[] } }[] }
    ).stations
    expect(stations).toHaveLength(10)
    expect(stations.find((s) => s.id === 1476371)?.details.openingHours).toHaveLength(8)
  })

  it('validates coordinates and passes upstream errors on', async () => {
    expect((await call('GET', '/nearby?lat=999&lon=14')).status).toBe(400)
    expect(await call('GET', '/nearby?lat=48&lon=14&fuel=DIE')).toMatchObject({
      status: 502,
      json: { error: 'upstream' },
    })
  })
})

describe('route stations', () => {
  it('adds a far station with a new query point and a near one without', async () => {
    const far = await call('PUT', '/route-stations/999001', {
      name: 'Testtankstelle',
      lat: 48.2,
      lon: 14.6,
    })
    expect(far.status).toBe(200)
    const farBody = far.json as PutRouteStationResponse
    expect(farBody.createdQueryPoint).toMatchObject({
      label: 'Testtankstelle',
      lat: 48.2,
      lon: 14.6,
      active: true,
    })
    expect(farBody.routeStation).toMatchObject({ stationId: 999001, name: null })

    // ~300 m from P6 (Steyr Zentrum, 48.0389/14.4192)
    const near = await call('PUT', '/route-stations/999002', {
      name: 'Nah',
      lat: 48.0389,
      lon: 14.4232,
    })
    expect((near.json as PutRouteStationResponse).createdQueryPoint).toBeNull()

    const list = await call('GET', '/route-stations')
    const ids = (list.json as { routeStations: { stationId: number }[] }).routeStations.map(
      (r) => r.stationId,
    )
    expect(ids).toContain(999001)
    expect(ids).toContain(999002)
    expect(ids).toHaveLength(19)
  })

  it('validates the body and deletes', async () => {
    expect((await call('PUT', '/route-stations/5', { name: '', lat: 48, lon: 14 })).status).toBe(
      400,
    )
    expect((await call('PUT', '/route-stations/abc', { name: 'x', lat: 48, lon: 14 })).status).toBe(
      400,
    )
    expect((await call('DELETE', '/route-stations/999002')).status).toBe(200)
    expect((await call('DELETE', '/route-stations/999002')).status).toBe(404)
  })

  it('takes a removal back without a new query point', async () => {
    const pointsNow = async () =>
      ((await call('GET', '/query-points')).json as QueryPointsResponse).queryPoints
    // None of them is near any more, so adding the station anew would create one.
    const points = await pointsNow()
    for (const { id } of points) await call('PATCH', `/query-points/${id}`, { active: false })
    const restored = await call('PUT', '/route-stations/999002', { restore: true })
    expect(restored.status).toBe(200)
    expect((restored.json as PutRouteStationResponse).createdQueryPoint).toBeNull()
    expect(await pointsNow()).toHaveLength(points.length)
    for (const { id, active } of points) await call('PATCH', `/query-points/${id}`, { active })
    expect(await pointsNow()).toEqual(points)
  })
})

describe('query points', () => {
  it('creates, updates and deletes', async () => {
    const created = await call('POST', '/query-points', { label: 'Linz', lat: 48.3, lon: 14.29 })
    expect(created.status).toBe(201)
    const p = created.json as QueryPoint
    expect(p).toMatchObject({ label: 'Linz', active: true, createdAt: '2026-12-10T08:00:00.000Z' })

    const patched = await call('PATCH', `/query-points/${p.id}`, {
      active: false,
      label: 'Linz Süd',
    })
    expect(patched.json).toMatchObject({ id: p.id, label: 'Linz Süd', lat: 48.3, active: false })

    const all = (await call('GET', '/query-points')).json as QueryPointsResponse
    expect(all.queryPoints.find((q) => q.id === p.id)?.active).toBe(false)

    expect((await call('PATCH', `/query-points/${p.id}`, { lat: 'x' })).status).toBe(400)
    expect((await call('DELETE', `/query-points/${p.id}`)).status).toBe(200)
    expect((await call('PATCH', `/query-points/${p.id}`, { active: true })).status).toBe(404)
  })

  it('rejects invalid points', async () => {
    expect((await call('POST', '/query-points', { label: 'x', lat: 91, lon: 14 })).status).toBe(400)
    expect((await call('POST', '/query-points', { lat: 48, lon: 14 })).status).toBe(400)
  })
})
