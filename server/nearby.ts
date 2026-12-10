/**
 * Live "In meiner Nähe" lookup (SPEC-v2 8.4, E10): forwards to E-Control and stores nothing.
 * Coordinates are rounded to 3 decimals (~100 m); the same rounded query is answered from memory
 * for 60 s; at most one upstream request every 10 s overall.
 */
import type { FuelType, NearbyResponse } from './shared/api.ts'
import { fetchByAddress, type FetchFn } from './econtrol.ts'
import { exactPriceOf, lowerBoundOf } from './process.ts'

export const NEARBY_CACHE_MS = 60_000
export const NEARBY_MIN_GAP_MS = 10_000

export type NearbyResult =
  | { status: 200; body: NearbyResponse }
  | { status: 429; error: 'too_many_requests' }
  | { status: 502; error: 'upstream' }

export function roundCoord(v: number): number {
  return Math.round(v * 1000) / 1000
}

export interface NearbyDeps {
  fetchFn?: FetchFn
  now?: () => number
  timeoutMs: number
  routeStationIds: () => ReadonlySet<number>
}

export function createNearby(
  deps: NearbyDeps,
): (lat: number, lon: number, fuel: FuelType) => Promise<NearbyResult> {
  const now = deps.now ?? Date.now
  const cache = new Map<string, { at: number; body: NearbyResponse }>()
  let lastUpstreamAt = -Infinity

  return async (latIn, lonIn, fuel) => {
    const lat = roundCoord(latIn)
    const lon = roundCoord(lonIn)
    const key = `${lat}:${lon}:${fuel}`
    const t = now()
    for (const [k, v] of cache) if (t - v.at >= NEARBY_CACHE_MS) cache.delete(k)
    const hit = cache.get(key)
    if (hit) return { status: 200, body: hit.body }
    if (t - lastUpstreamAt < NEARBY_MIN_GAP_MS) return { status: 429, error: 'too_many_requests' }
    lastUpstreamAt = t

    let stations
    try {
      stations = await fetchByAddress(lat, lon, fuel, deps.timeoutMs, deps.fetchFn)
    } catch {
      return { status: 502, error: 'upstream' }
    }
    const bound = lowerBoundOf(stations, fuel)
    const route = deps.routeStationIds()
    const body: NearbyResponse = {
      fuel,
      lat,
      lon,
      fetchedAt: new Date(now()).toISOString(),
      stations: stations.map((s) => {
        const price = exactPriceOf(s, fuel)
        return {
          id: s.id,
          name: s.name,
          address: s.address,
          postalCode: s.postalCode,
          city: s.city,
          lat: s.lat,
          lon: s.lon,
          details: s.details,
          open: s.open,
          openSeenAt: null,
          onRoute: route.has(s.id),
          distanceKm: s.distanceKm,
          priceMilli: price,
          minPriceMilli: price === null ? bound : null,
        }
      }),
    }
    cache.set(key, { at: now(), body })
    return { status: 200, body }
  }
}
