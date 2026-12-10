/**
 * Price logic shared by client and server (pure, no Node imports): the display rule
 * "current price" (SPEC-v2 8.3), price of a station at an instant (7.3) and the best price
 * along the commute at an instant (7.4).
 */
import type { PriceChange, PriceView } from './api.ts'

/** A price stays valid until this long after it was last confirmed (SPEC-v2 7.3). */
export const PRICE_CONFIRM_WINDOW_MS = 60 * 60 * 1000

export interface CurrentPriceRow {
  priceMilli: number | null
  priceSeenAt: string | null
  minPriceMilli: number | null
  minSeenAt: string | null
}

export interface LastChange {
  validFrom: string
  previousMilli: number | null
}

/**
 * Display rule (SPEC-v2 8.3): the exact price wins when it was seen after the last lower bound
 * (or there is no lower bound); otherwise the lower bound, with the last exact price as a hint.
 */
export function displayPrice(current: CurrentPriceRow | null, last: LastChange | null): PriceView {
  if (!current) return { kind: 'none' }
  const exact =
    current.priceMilli !== null && current.priceSeenAt !== null
      ? { milli: current.priceMilli, seenAt: current.priceSeenAt }
      : null
  const min =
    current.minPriceMilli !== null && current.minSeenAt !== null
      ? { milli: current.minPriceMilli, seenAt: current.minSeenAt }
      : null

  if (exact && (!min || Date.parse(exact.seenAt) > Date.parse(min.seenAt))) {
    return {
      kind: 'exact',
      priceMilli: exact.milli,
      seenAt: exact.seenAt,
      validFrom: last ? last.validFrom : null,
      previousMilli: last ? last.previousMilli : null,
    }
  }
  if (min) {
    return {
      kind: 'min',
      minMilli: min.milli,
      seenAt: min.seenAt,
      lastExactMilli: exact ? exact.milli : null,
      lastExactSeenAt: exact ? exact.seenAt : null,
    }
  }
  return { kind: 'none' }
}

/**
 * SPEC-v2 7.3: the last change with validFrom <= t, but only while it was confirmed until close
 * to t (t <= lastSeenAt + 60 min). `changes` are the rows of one station and fuel, any order.
 */
export function priceAt(changes: readonly PriceChange[], t: number): number | null {
  let best: PriceChange | null = null
  let bestFrom = -Infinity
  for (const c of changes) {
    const from = Date.parse(c.validFrom)
    if (from <= t && from > bestFrom) {
      best = c
      bestFrom = from
    }
  }
  if (!best) return null
  if (t > Date.parse(best.lastSeenAt) + PRICE_CONFIRM_WINDOW_MS) return null
  return best.priceMilli
}

/** Groups price changes by station id. */
export function groupByStation(changes: readonly PriceChange[]): Map<number, PriceChange[]> {
  const map = new Map<number, PriceChange[]>()
  for (const c of changes) {
    const list = map.get(c.stationId)
    if (list) list.push(c)
    else map.set(c.stationId, [c])
  }
  return map
}

/** SPEC-v2 7.4: minimum of 7.3 over the given (commute) stations at t; null if none has a price. */
export function bestPriceAt(
  changesByStation: ReadonlyMap<number, readonly PriceChange[]>,
  stationIds: Iterable<number>,
  t: number,
): number | null {
  let best: number | null = null
  for (const id of stationIds) {
    const changes = changesByStation.get(id)
    if (!changes) continue
    const p = priceAt(changes, t)
    if (p !== null && (best === null || p < best)) best = p
  }
  return best
}
