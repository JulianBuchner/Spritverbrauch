/**
 * Price poller (SPEC-v2 8.2). Runs inside the backend process at fixed Europe/Vienna times and
 * stores only price changes.
 */
import type { DatabaseSync } from 'node:sqlite'
import type { FuelType } from './shared/api.ts'
import { viennaToInstant, viennaWallClock } from './shared/time.ts'
import { fetchByAddress, type FetchFn } from './econtrol.ts'
import { processRun, type PollResponse } from './process.ts'
import {
  applyRunWrites,
  finishPollRun,
  listQueryPoints,
  loadKnownState,
  startPollRun,
} from './store.ts'

/** Fuel types requested per query point; more types = more requests per point. */
export const POLLED_FUEL_TYPES: readonly FuelType[] = ['DIE']
export const REQUEST_PAUSE_MS = 2000
export const REQUEST_TIMEOUT_MS = 10_000

/**
 * Run times (Europe/Vienna): every full 20th minute from 05:00 to 23:00 inclusive, except 12:00
 * and 12:20, which are replaced by 12:05, 12:15 and 12:30 (price increases happen at 12:00).
 */
export const RUN_TIMES: readonly string[] = (() => {
  const times: string[] = []
  for (let h = 5; h <= 23; h++) {
    for (const m of [0, 20, 40]) {
      if (h === 23 && m > 0) continue
      if (h === 12 && (m === 0 || m === 20)) continue
      times.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
    }
  }
  times.push('12:05', '12:15', '12:30')
  return times.sort()
})()

const BASE_INTERVAL_MIN = 20
const MAX_INTERVAL_MIN = 120
const FAILED_RUNS_BEFORE_BACKOFF = 3

/**
 * Minimum gap after a run, given the number of consecutive runs in which every request failed:
 * 0 (= next planned time) below 3, then the 20-minute interval doubled per further failure
 * (40, 80, then capped at 120 minutes) until the next success.
 */
export function backoffMinutes(consecutiveFailedRuns: number): number {
  if (consecutiveFailedRuns < FAILED_RUNS_BEFORE_BACKOFF) return 0
  const doublings = consecutiveFailedRuns - FAILED_RUNS_BEFORE_BACKOFF + 1
  return Math.min(BASE_INTERVAL_MIN * 2 ** doublings, MAX_INTERVAL_MIN)
}

/** The first planned run time strictly after `now` and not before `notBefore`. */
export function nextRunAt(now: number, notBefore = 0): number {
  const today = viennaWallClock(now)
  for (let dayOffset = 0; dayOffset < 4; dayOffset++) {
    // Calendar arithmetic on the Vienna date (UTC noon avoids any DST edge).
    const d = new Date(Date.UTC(today.year, today.month - 1, today.day + dayOffset, 12))
    for (const t of RUN_TIMES) {
      const [h, m] = t.split(':').map(Number)
      const at = viennaToInstant(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), h, m)
      if (at > now && at >= notBefore) return at
    }
  }
  throw new Error('no run time found') // unreachable: notBefore is at most 2 h ahead
}

export interface RunDeps {
  fetchFn?: FetchFn
  now?: () => number
  sleep?: (ms: number) => Promise<void>
  log?: (msg: string) => void
}

export interface RunSummary {
  runId: number
  requests: number
  okRequests: number
  emptyRequests: number
  stationsSeen: number
  priceChanges: number
  errors: string[]
}

const realSleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** One poller run over all active query points (also used by `npm run poll:once`). */
export async function runOnce(db: DatabaseSync, deps: RunDeps = {}): Promise<RunSummary> {
  const now = deps.now ?? Date.now
  const sleep = deps.sleep ?? realSleep
  const runId = startPollRun(db, new Date(now()).toISOString())
  const points = listQueryPoints(db).filter((p) => p.active)
  const responses: PollResponse[] = []
  const errors: string[] = []
  let requests = 0
  let okRequests = 0

  for (const point of points) {
    for (const fuel of POLLED_FUEL_TYPES) {
      if (requests > 0) await sleep(REQUEST_PAUSE_MS)
      requests++
      try {
        const stations = await fetchByAddress(
          point.lat,
          point.lon,
          fuel,
          REQUEST_TIMEOUT_MS,
          deps.fetchFn,
        )
        okRequests++
        responses.push({ fuelType: fuel, fetchedAt: new Date(now()).toISOString(), stations })
      } catch (err) {
        errors.push(`${point.label} (${fuel}): ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }

  const writes = processRun(responses, loadKnownState(db))
  applyRunWrites(db, writes)
  const summary: RunSummary = {
    runId,
    requests,
    okRequests,
    emptyRequests: writes.emptyResponses,
    stationsSeen: writes.stationsSeen,
    priceChanges: writes.inserts.length,
    errors,
  }
  finishPollRun(db, runId, {
    finishedAt: new Date(now()).toISOString(),
    requests,
    okRequests,
    emptyRequests: writes.emptyResponses,
    stationsSeen: writes.stationsSeen,
    priceChanges: writes.inserts.length,
    error: errors.length > 0 ? errors.join('; ') : null,
  })
  return summary
}

export interface Poller {
  nextRunAt(): number | null
  stop(): void
}

/** Schedules runs at RUN_TIMES; missed runs are not caught up. */
export function startPoller(db: DatabaseSync, deps: RunDeps = {}): Poller {
  const now = deps.now ?? Date.now
  const log = deps.log ?? console.log
  let timer: ReturnType<typeof setTimeout> | null = null
  let next: number | null = null
  let failedRuns = 0
  let stopped = false

  const schedule = (lastRunStart: number | null): void => {
    if (stopped) return
    const notBefore = lastRunStart === null ? 0 : lastRunStart + backoffMinutes(failedRuns) * 60_000
    next = nextRunAt(now(), notBefore)
    timer = setTimeout(() => void tick(), Math.max(0, next - now()))
  }

  const tick = async (): Promise<void> => {
    const start = now()
    try {
      const s = await runOnce(db, deps)
      if (s.requests > 0 && s.okRequests === 0) failedRuns++
      else if (s.okRequests > 0) failedRuns = 0
      log(
        `[poller] run ${s.runId}: ${s.okRequests}/${s.requests} ok, ${s.emptyRequests} empty, ` +
          `${s.stationsSeen} stations, ${s.priceChanges} price changes` +
          (s.errors.length > 0 ? `, errors: ${s.errors.join('; ')}` : ''),
      )
    } catch (err) {
      failedRuns++
      log(`[poller] run failed: ${err instanceof Error ? err.message : String(err)}`)
    }
    schedule(start)
  }

  schedule(null)
  log(`[poller] on, next run ${new Date(next ?? 0).toISOString()}`)
  return {
    nextRunAt: () => next,
    stop: () => {
      stopped = true
      if (timer) clearTimeout(timer)
      next = null
    },
  }
}
