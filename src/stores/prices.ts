// Price data from the backend (SPEC-v2 8.4). A thin shell like the app store:
// it loads, keeps the answers and their loading state; calculations live in
// server/shared/ and src/domain/.
import { defineStore } from 'pinia'
import { markRaw, reactive } from 'vue'
import type {
  CurrentPricesResponse,
  FuelType,
  PollerStatusResponse,
  PriceChange,
  StationInfo,
} from '../../server/shared/api.ts'
import { groupByStation } from '../../server/shared/prices.ts'
import { errorMessage } from '@/api/client'
import { priceApi } from '@/data/priceApi'

export type LoadStatus = 'idle' | 'loading' | 'ok' | 'error'

export interface Loadable<T> {
  status: LoadStatus
  data: T | null
  loadedAt: number
  /** What failed; `failureText` makes a sentence of it. */
  error: unknown
}

/** Null while there is nothing to complain about or older values are still there. */
export function failureText(target: Loadable<unknown>): string | null {
  return target.status === 'error' && !target.data ? errorMessage(target.error) : null
}

export interface PriceHistory {
  /** Start of the loaded range (ms); the range always ends at the load time. */
  from: number
  changes: PriceChange[]
  byStation: Map<number, PriceChange[]>
}

// Answers younger than this are reused when a page opens again; the poller
// runs every 20 minutes at most.
const FRESH_MS = 2 * 60 * 1000

function loadable<T>(): Loadable<T> {
  return { status: 'idle', data: null, loadedAt: 0, error: null }
}

async function load<T extends object>(
  target: Loadable<T>,
  fetcher: () => Promise<T>,
  force: boolean,
) {
  if (target.status === 'loading') return
  if (!force && target.status === 'ok' && Date.now() - target.loadedAt < FRESH_MS) return
  target.status = 'loading'
  try {
    // Raw: the answers are only replaced, never mutated in place.
    target.data = markRaw(await fetcher())
    target.loadedAt = Date.now()
    target.error = null
    target.status = 'ok'
  } catch (error) {
    target.error = error
    target.status = 'error'
  }
}

export const usePriceStore = defineStore('prices', () => {
  const current = reactive<Partial<Record<FuelType, Loadable<CurrentPricesResponse>>>>({})
  const history = reactive<Partial<Record<FuelType, Loadable<PriceHistory>>>>({})
  const stations = reactive(loadable<StationInfo[]>())
  const poller = reactive(loadable<PollerStatusResponse>())

  // Read the entry back after creating it: `record[key] ??= value` would return
  // the raw object, and changes to it would not reach the views.
  function currentOf(fuel: FuelType): Loadable<CurrentPricesResponse> {
    if (!current[fuel]) current[fuel] = loadable()
    return current[fuel]
  }

  function historyOf(fuel: FuelType): Loadable<PriceHistory> {
    if (!history[fuel]) history[fuel] = loadable()
    return history[fuel]
  }

  function loadCurrent(fuel: FuelType, force = false) {
    return load(currentOf(fuel), () => priceApi.current(fuel), force)
  }

  /** Makes sure the price changes from `from` (ms) until now are loaded. */
  function ensureHistory(fuel: FuelType, from: number, force = false) {
    const target = historyOf(fuel)
    const covered = target.data !== null && target.data.from <= from
    const rangeFrom = target.data ? Math.min(target.data.from, from) : from
    return load(
      target,
      async () => {
        const answer = await priceApi.changes(
          fuel,
          new Date(rangeFrom).toISOString(),
          new Date().toISOString(),
        )
        return {
          from: rangeFrom,
          changes: answer.changes,
          byStation: groupByStation(answer.changes),
        }
      },
      force || !covered,
    )
  }

  function loadStations(force = false) {
    return load(stations, async () => (await priceApi.stations()).stations, force)
  }

  function loadPoller(force = false) {
    return load(poller, () => priceApi.pollerStatus(), force)
  }

  /** After a change to the commute list: everything that shows the flag is stale. */
  function invalidate() {
    for (const target of Object.values(current)) target.loadedAt = 0
    stations.loadedAt = 0
    poller.loadedAt = 0
  }

  return {
    current,
    history,
    stations,
    poller,
    currentOf,
    historyOf,
    loadCurrent,
    ensureHistory,
    loadStations,
    loadPoller,
    invalidate,
  }
})
