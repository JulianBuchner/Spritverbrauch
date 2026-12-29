// Price history views for the client (SPEC-v2 7.6, 9.5, 9.6): entry vs. best price, step
// lines, list order, the noon hint. Built on the shared rules in server/shared/prices.ts.
import type {
  NearbyStation,
  PriceChange,
  PriceView,
  StationWithPrice,
} from '../../server/shared/api.ts'
import { bestPriceAt, PRICE_CONFIRM_WINDOW_MS, priceAt } from '../../server/shared/prices.ts'
import { entryInstant, viennaToInstant, viennaWallClock } from '../../server/shared/time.ts'
import { diffToBest, entryPaidMilli, MATCH_TOLERANCE_MILLI } from './prices'
import type { Entry } from './types'

/** 7.6 for one entry: paid minus best commute price at its instant; null without either. */
export function entryDiffToBest(
  entry: Entry,
  changesByStation: ReadonlyMap<number, readonly PriceChange[]>,
  routeStationIds: readonly number[],
): number | null {
  const t = entryInstant(entry.date, entry.time)
  if (t === null) return null
  return diffToBest(entryPaidMilli(entry), bestPriceAt(changesByStation, routeStationIds, t))
}

/** A point of a step line: instant in ms and price, or null where the price is unknown. */
export type StepPoint = [number, number | null]

/**
 * Step line of one station between `from` and `to` (ms). Each known price is a horizontal
 * segment from its validFrom until the next change, the end of its confirmation window (7.3)
 * or `to`; an unknown stretch is a null point, so the chart shows a gap instead of a line.
 */
export function stepPoints(changes: readonly PriceChange[], from: number, to: number): StepPoint[] {
  const sorted = [...changes].sort((a, b) => Date.parse(a.validFrom) - Date.parse(b.validFrom))
  const points: StepPoint[] = []
  for (let i = 0; i < sorted.length; i++) {
    const change = sorted[i]
    const next = sorted[i + 1]
    const nextFrom = next ? Date.parse(next.validFrom) : Infinity
    const knownUntil = Date.parse(change.lastSeenAt) + PRICE_CONFIRM_WINDOW_MS
    const start = Math.max(Date.parse(change.validFrom), from)
    const end = Math.min(nextFrom, knownUntil, to)
    if (end <= start) continue
    points.push([start, change.priceMilli], [end, change.priceMilli])
    const gapFollows = end < Math.min(nextFrom, to)
    if (gapFollows) points.push([end, null])
  }
  return points
}

/**
 * The same line as its changes, for a chart that draws the steps itself: every price from the moment
 * it is known, null from the moment it is not. The first and the last point lie on `from` and `to`, so
 * that all lines share one axis. Empty without any known price in between.
 */
export function priceSteps(changes: readonly PriceChange[], from: number, to: number): StepPoint[] {
  const steps: StepPoint[] = []
  for (const [time, value] of stepPoints(changes, from, to)) {
    // The end of a segment says nothing new, unless the price is unknown from there on.
    if (steps.at(-1)?.[1] !== value) steps.push([time, value])
  }
  if (steps.length === 0) return []
  if (steps[0][0] > from) steps.unshift([from, null])
  const last = steps[steps.length - 1]
  if (last[0] < to) steps.push([to, last[1]])
  return steps
}

/**
 * 9.6 "am häufigsten günstigsten": per commute station, how long (ms) it had the lowest
 * known price between `from` and `to`. Ties count for every station sharing the minimum.
 */
export function cheapestDurations(
  changesByStation: ReadonlyMap<number, readonly PriceChange[]>,
  routeStationIds: readonly number[],
  from: number,
  to: number,
): Map<number, number> {
  const bounds = new Set<number>([from, to])
  for (const id of routeStationIds) {
    for (const change of changesByStation.get(id) ?? []) {
      for (const t of [
        Date.parse(change.validFrom),
        Date.parse(change.lastSeenAt) + PRICE_CONFIRM_WINDOW_MS,
      ]) {
        if (t > from && t < to) bounds.add(t)
      }
    }
  }
  const sorted = [...bounds].sort((a, b) => a - b)
  const durations = new Map<number, number>()
  for (let i = 0; i + 1 < sorted.length; i++) {
    // Evaluated in the middle: at a boundary itself a price is just starting or ending.
    const t = (sorted[i] + sorted[i + 1]) / 2
    const best = bestPriceAt(changesByStation, routeStationIds, t)
    if (best === null) continue
    for (const id of routeStationIds) {
      const changes = changesByStation.get(id)
      if (changes && priceAt(changes, t) === best) {
        durations.set(id, (durations.get(id) ?? 0) + sorted[i + 1] - sorted[i])
      }
    }
  }
  return durations
}

function rank(price: PriceView): [number, number] {
  if (price.kind === 'exact') return [0, price.priceMilli]
  if (price.kind === 'min') return [1, price.minMilli]
  return [2, 0]
}

/** 9.5 list order: exact prices ascending, then lower bounds ascending, then "kein Preis". */
export function sortByDisplayPrice<T extends StationWithPrice>(stations: readonly T[]): T[] {
  return [...stations].sort((a, b) => {
    const [ka, pa] = rank(a.price)
    const [kb, pb] = rank(b.price)
    if (ka !== kb) return ka - kb
    if (pa !== pb) return pa - pb
    return a.name.localeCompare(b.name, 'de')
  })
}

/** 9.5: closed means the last answer said open = false, at most 60 minutes ago. */
export function isClosed(
  station: Pick<StationWithPrice, 'open' | 'openSeenAt'>,
  now: number,
): boolean {
  if (station.open !== false || station.openSeenAt === null) return false
  return now - Date.parse(station.openSeenAt) <= 60 * 60 * 1000
}

/** 9.5 noon hint: before 12:00 Vienna time prices can only fall until today noon. */
export function noonHint(now: number): 'today' | 'tomorrow' {
  return viennaWallClock(now).hour < 12 ? 'today' : 'tomorrow'
}

/** Start of the Vienna calendar day containing `instant`, `daysBack` days earlier. */
export function viennaDayStart(instant: number, daysBack = 0): number {
  const { year, month, day } = viennaWallClock(instant)
  const shifted = new Date(Date.UTC(year, month - 1, day - daysBack))
  return viennaToInstant(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
    0,
    0,
  )
}

/** Vienna calendar date 'YYYY-MM-DD' of an instant. */
export function viennaDate(instant: number): string {
  const { year, month, day } = viennaWallClock(instant)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export type ReportedPrice =
  | { kind: 'exact'; priceMilli: number; diffMilli: number | null; fits: boolean }
  | { kind: 'min'; minMilli: number }
  | { kind: 'none' }

/**
 * 9.3 "Gemeldet bei E-Control (hh:mm)": the station's price at t (7.3) and the difference of the
 * paid price to it ("passt" within the 7.5 tolerance). Without a known price at t, a lower bound
 * counts only if the station's current lower bound was seen within 60 minutes of t (the history
 * keeps no lower bounds).
 */
export function reportedPrice(
  changes: readonly PriceChange[],
  t: number,
  paid: number | null,
  currentView: PriceView | null,
): ReportedPrice {
  const price = priceAt(changes, t)
  if (price !== null) {
    const diffMilli = paid === null ? null : paid - price
    return {
      kind: 'exact',
      priceMilli: price,
      diffMilli,
      fits: diffMilli !== null && Math.abs(diffMilli) <= MATCH_TOLERANCE_MILLI,
    }
  }
  if (
    currentView?.kind === 'min' &&
    Math.abs(t - Date.parse(currentView.seenAt)) <= PRICE_CONFIRM_WINDOW_MS
  ) {
    return { kind: 'min', minMilli: currentView.minMilli }
  }
  return { kind: 'none' }
}

/** A live /nearby station shaped like a stored one, so lists and pins show it the same way. */
export function nearbyAsStation(station: NearbyStation, fetchedAt: string): StationWithPrice {
  const { priceMilli, minPriceMilli } = station
  const price: PriceView =
    priceMilli !== null
      ? { kind: 'exact', priceMilli, seenAt: fetchedAt, validFrom: null, previousMilli: null }
      : minPriceMilli !== null
        ? {
            kind: 'min',
            minMilli: minPriceMilli,
            seenAt: fetchedAt,
            lastExactMilli: null,
            lastExactSeenAt: null,
          }
        : { kind: 'none' }
  return {
    id: station.id,
    name: station.name,
    address: station.address,
    postalCode: station.postalCode,
    city: station.city,
    lat: station.lat,
    lon: station.lon,
    details: station.details,
    open: station.open,
    openSeenAt: station.openSeenAt,
    onRoute: station.onRoute,
    price,
  }
}
