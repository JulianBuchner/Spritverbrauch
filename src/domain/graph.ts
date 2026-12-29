// Data preparation for the graph view (SPEC.md section 9.4).
import type { Entry } from './types'
import { entryMetrics } from './stats'

// Menu order of the six metrics.
export const GRAPH_METRICS = [
  'tripKm',
  'liters',
  'cost',
  'consumption',
  'costPer100Km',
  'costPerLiter',
] as const

export type GraphMetric = (typeof GRAPH_METRICS)[number]

// Raw metrics plot every entry; derived metrics only plot entries with
// countInStats === true and leave a gap (null) for all others.
export function isDerivedMetric(metric: GraphMetric): boolean {
  return metric === 'consumption' || metric === 'costPer100Km' || metric === 'costPerLiter'
}

export interface GraphPoint {
  date: string // 'YYYY-MM-DD'
  dateMs: number // local midnight epoch ms, for the chart's time axis
  value: number | null // money values are cents, like everywhere else
}

function localDateToEpochMs(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day).getTime()
}

function metricValue(entry: Entry, metric: GraphMetric): number | null {
  switch (metric) {
    case 'tripKm':
      return entry.tripKm
    case 'liters':
      return entry.quantity
    case 'cost':
      return entry.costCents
    case 'consumption':
      return entry.countInStats ? entryMetrics(entry).litersPer100Km : null
    case 'costPer100Km':
      return entry.countInStats ? entryMetrics(entry).centsPer100Km : null
    case 'costPerLiter':
      return entry.countInStats ? entryMetrics(entry).centsPerLiter : null
  }
}

// One point per entry, date ascending; stable, so entries with the same date
// keep their order. Non-plottable values are null, never 0 or NaN.
export function graphPoints(entries: Entry[], metric: GraphMetric): GraphPoint[] {
  return [...entries]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((entry) => ({
      date: entry.date,
      dateMs: localDateToEpochMs(entry.date),
      value: metricValue(entry, metric),
    }))
}

// Period chips of the statistics page (SPEC-v2 9.6).
export const STAT_PERIODS = ['12m', 'year', 'all'] as const
export type StatPeriod = (typeof STAT_PERIODS)[number]

/**
 * First date ('YYYY-MM-DD') of a period relative to `today`: '12m' = the same calendar day one
 * year earlier (inclusive), 'year' = 1 January of this year, 'all' = null (no limit).
 */
export function periodStart(period: StatPeriod, today: string): string | null {
  const [year, month, day] = today.split('-').map(Number)
  if (period === 'year') return `${year}-01-01`
  if (period === 'all') return null
  // 29 February maps to 28 February of the previous year.
  const lastDay = new Date(Date.UTC(year - 1, month, 0)).getUTCDate()
  const d = Math.min(day, lastDay)
  return `${year - 1}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// Time frames of the price history in the statistics (Julian, 10.12.2026; extends SPEC-v2 9.6).
export const PRICE_FRAMES = ['today', '7d', '30d', '12m', 'all'] as const
export type PriceFrame = (typeof PRICE_FRAMES)[number]

/**
 * First day ('YYYY-MM-DD') of a price time frame relative to `today`: 'today' = today,
 * '7d' / '30d' = the last 7 / 30 calendar days including today, '12m' as periodStart,
 * 'all' = null (no limit).
 */
export function priceFrameStart(frame: PriceFrame, today: string): string | null {
  if (frame === 'all') return null
  if (frame === '12m') return periodStart('12m', today)
  const daysBack = frame === 'today' ? 0 : frame === '7d' ? 6 : 29
  const [y, m, d] = today.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d - daysBack)).toISOString().slice(0, 10)
}

/** Entries on or after `from` (all entries for null). */
export function entriesSince<T extends { date: string }>(
  entries: readonly T[],
  from: string | null,
): T[] {
  return from === null ? [...entries] : entries.filter((entry) => entry.date >= from)
}
