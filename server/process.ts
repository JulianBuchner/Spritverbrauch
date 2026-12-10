/**
 * Turns the answers of one poller run into database writes (SPEC-v2 8.2, step 2-3). Pure: the
 * caller passes the known state and applies the result in one transaction.
 */
import type { FuelType } from './shared/api.ts'
import type { EcStation } from './econtrol.ts'

export interface PollResponse {
  fuelType: FuelType
  fetchedAt: string // ISO, time of the answer
  stations: EcStation[] // [] = empty answer (happens around 12:00)
}

export interface LastPrice {
  priceMilli: number
  validFrom: string
}

export interface KnownState {
  /** Last price_changes row per `${stationId}:${fuelType}`. */
  lastPrices: ReadonlyMap<string, LastPrice>
  /** Stored details_json per station id. */
  detailsJson: ReadonlyMap<number, string>
}

export interface StationWrite {
  id: number
  name: string
  address: string | null
  postalCode: string | null
  city: string | null
  lat: number
  lon: number
  detailsJson: string | null // null = unchanged, do not rewrite
  open: boolean | null
  seenAt: string
}

export interface PriceInsert {
  stationId: number
  fuelType: FuelType
  priceMilli: number
  validFrom: string
}

export interface PriceTouch {
  stationId: number
  fuelType: FuelType
  validFrom: string // identifies the row
  lastSeenAt: string
}

export interface CurrentExactWrite {
  stationId: number
  fuelType: FuelType
  priceMilli: number
  seenAt: string
}

export interface CurrentMinWrite {
  stationId: number
  fuelType: FuelType
  minMilli: number
  seenAt: string
}

export interface RunWrites {
  stations: StationWrite[]
  inserts: PriceInsert[]
  touches: PriceTouch[]
  exact: CurrentExactWrite[]
  mins: CurrentMinWrite[]
  emptyResponses: number
  stationsSeen: number
}

export function priceKey(stationId: number, fuelType: string): string {
  return `${stationId}:${fuelType}`
}

/** E8: the highest exact price of one answer; null when the answer has no price at all. */
export function lowerBoundOf(stations: readonly EcStation[], fuelType: string): number | null {
  let max: number | null = null
  for (const s of stations) {
    for (const p of s.prices) {
      if (p.fuelType === fuelType && (max === null || p.priceMilli > max)) max = p.priceMilli
    }
  }
  return max
}

export function exactPriceOf(station: EcStation, fuelType: string): number | null {
  const p = station.prices.find((x) => x.fuelType === fuelType)
  return p ? p.priceMilli : null
}

export function processRun(responses: readonly PollResponse[], known: KnownState): RunWrites {
  const last = new Map(known.lastPrices)
  const details = new Map(known.detailsJson)
  const stations = new Map<number, StationWrite>()
  const inserts: PriceInsert[] = []
  const touches = new Map<string, PriceTouch>()
  const exact = new Map<string, CurrentExactWrite>()
  const minCandidates = new Map<string, CurrentMinWrite>()
  let emptyResponses = 0

  for (const r of responses) {
    if (r.stations.length === 0) {
      emptyResponses++
      continue
    }
    const bound = lowerBoundOf(r.stations, r.fuelType)

    for (const s of r.stations) {
      const json = JSON.stringify(s.details)
      const changed = details.get(s.id) !== json
      details.set(s.id, json)
      const earlier = stations.get(s.id)
      stations.set(s.id, {
        id: s.id,
        name: s.name,
        address: s.address,
        postalCode: s.postalCode,
        city: s.city,
        lat: s.lat,
        lon: s.lon,
        detailsJson: changed ? json : (earlier?.detailsJson ?? null),
        open: s.open,
        seenAt: r.fetchedAt,
      })

      const key = priceKey(s.id, r.fuelType)
      const price = exactPriceOf(s, r.fuelType)
      if (price !== null) {
        const prev = last.get(key)
        if (!prev || prev.priceMilli !== price) {
          inserts.push({
            stationId: s.id,
            fuelType: r.fuelType,
            priceMilli: price,
            validFrom: r.fetchedAt,
          })
          last.set(key, { priceMilli: price, validFrom: r.fetchedAt })
        } else {
          touches.set(`${key}:${prev.validFrom}`, {
            stationId: s.id,
            fuelType: r.fuelType,
            validFrom: prev.validFrom,
            lastSeenAt: r.fetchedAt,
          })
        }
        exact.set(key, {
          stationId: s.id,
          fuelType: r.fuelType,
          priceMilli: price,
          seenAt: r.fetchedAt,
        })
      } else if (bound !== null) {
        const cur = minCandidates.get(key)
        if (!cur || bound > cur.minMilli) {
          minCandidates.set(key, {
            stationId: s.id,
            fuelType: r.fuelType,
            minMilli: bound,
            seenAt: r.fetchedAt,
          })
        }
      }
    }
  }

  // An exact price from another query point in the same run beats any lower bound.
  const mins = [...minCandidates.entries()]
    .filter(([key]) => !exact.has(key))
    .map(([, write]) => write)

  return {
    stations: [...stations.values()],
    inserts,
    touches: [...touches.values()],
    exact: [...exact.values()],
    mins,
    emptyResponses,
    stationsSeen: stations.size,
  }
}
