import { describe, expect, it } from 'vitest'
import { loadFixture } from './fixtures/load.ts'
import { createNearby, roundCoord } from '../server/nearby.ts'
import type { FetchFn } from '../server/econtrol.ts'

describe('nearby', () => {
  function setup(fetchFn: FetchFn) {
    let now = 1_000_000
    const urls: string[] = []
    const nearby = createNearby({
      timeoutMs: 1000,
      now: () => now,
      routeStationIds: () => new Set([4189]),
      fetchFn: async (url, init) => {
        urls.push(url)
        return fetchFn(url, init)
      },
    })
    return { nearby, urls, advance: (ms: number) => (now += ms) }
  }
  const ok: FetchFn = async () => new Response(JSON.stringify(loadFixture('p1')), { status: 200 })

  it('rounds coordinates to 3 decimals', () => {
    expect(roundCoord(47.97114)).toBe(47.971)
    expect(roundCoord(14.26695)).toBe(14.267)
  })

  it('forwards the rounded query and marks route stations and lower bounds', async () => {
    const { nearby, urls } = setup(ok)
    const r = await nearby(47.97114, 14.26695, 'DIE')
    expect(urls[0]).toContain('latitude=47.971&longitude=14.267&fuelType=DIE')
    if (r.status !== 200) throw new Error('expected 200')
    expect(r.body.stations).toHaveLength(10)
    const b = r.body.stations.find((s) => s.id === 4189)
    expect(b).toMatchObject({ onRoute: true, priceMilli: 1916, minPriceMilli: null })
    const shell = r.body.stations.find((s) => s.id === 307173)
    expect(shell).toMatchObject({ onRoute: false, priceMilli: null, minPriceMilli: 1916 })
  })

  it('answers the same rounded query from memory for 60 s', async () => {
    const { nearby, urls, advance } = setup(ok)
    await nearby(47.9711, 14.2669, 'DIE')
    advance(59_000)
    expect((await nearby(47.97104, 14.26701, 'DIE')).status).toBe(200)
    expect(urls).toHaveLength(1)
    advance(1_000)
    expect((await nearby(47.9711, 14.2669, 'DIE')).status).toBe(200)
    expect(urls).toHaveLength(2)
  })

  it('allows one upstream request per 10 s, otherwise 429', async () => {
    const { nearby, advance } = setup(ok)
    await nearby(47.9711, 14.2669, 'DIE')
    advance(9_999)
    expect(await nearby(48.0, 14.3, 'DIE')).toEqual({ status: 429, error: 'too_many_requests' })
    advance(1)
    expect((await nearby(48.0, 14.3, 'DIE')).status).toBe(200)
  })

  it('answers 502 when E-Control fails', async () => {
    const { nearby } = setup(async () => new Response('x', { status: 500 }))
    expect(await nearby(48, 14, 'DIE')).toEqual({ status: 502, error: 'upstream' })
  })
})
