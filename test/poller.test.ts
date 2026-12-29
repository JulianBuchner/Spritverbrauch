import { describe, expect, it } from 'vitest'
import { openDatabase } from '../server/db.ts'
import { loadFixture } from './fixtures/load.ts'
import { backoffMinutes, nextRunAt, RUN_TIMES, runOnce } from '../server/poller.ts'
import type { FetchFn } from '../server/econtrol.ts'

const t = (iso: string): number => Date.parse(iso)

describe('RUN_TIMES', () => {
  it('covers 05:00-23:00 every 20 min, with 12:05/12:15/12:30 instead of 12:00/12:20', () => {
    expect(RUN_TIMES).toHaveLength(56)
    expect(RUN_TIMES[0]).toBe('05:00')
    expect(RUN_TIMES.at(-1)).toBe('23:00')
    expect(RUN_TIMES).not.toContain('12:00')
    expect(RUN_TIMES).not.toContain('12:20')
    expect(RUN_TIMES).not.toContain('23:20')
    const noon = RUN_TIMES.filter((x) => x >= '11:00' && x <= '13:00')
    expect(noon).toEqual(['11:00', '11:20', '11:40', '12:05', '12:15', '12:30', '12:40', '13:00'])
  })

  it('keeps at least 10 minutes between two runs', () => {
    const minutes = RUN_TIMES.map((x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3)))
    for (let i = 1; i < minutes.length; i++)
      expect(minutes[i] - minutes[i - 1]).toBeGreaterThanOrEqual(10)
  })
})

describe('nextRunAt', () => {
  it('waits for 05:00 Vienna in the night (winter, UTC+1)', () => {
    expect(nextRunAt(t('2026-12-10T02:00:00Z'))).toBe(t('2026-12-10T04:00:00Z'))
  })

  it('takes the next slot strictly after now', () => {
    expect(nextRunAt(t('2026-12-10T06:00:00Z'))).toBe(t('2026-12-10T06:20:00Z')) // 07:00 -> 07:20
    expect(nextRunAt(t('2026-12-10T10:41:00Z'))).toBe(t('2026-12-10T11:05:00Z')) // 11:41 -> 12:05
  })

  it('continues the next morning after 23:00', () => {
    expect(nextRunAt(t('2026-12-10T22:00:00Z'))).toBe(t('2026-12-11T04:00:00Z'))
  })

  it('uses summer time (UTC+2) and the DST change day', () => {
    expect(nextRunAt(t('2026-07-01T08:01:00Z'))).toBe(t('2026-07-01T08:20:00Z')) // 10:01 -> 10:20
    expect(nextRunAt(t('2026-03-29T01:30:00Z'))).toBe(t('2026-03-29T03:00:00Z')) // 05:00 CEST
  })

  it('respects notBefore (backoff)', () => {
    const now = t('2026-12-10T06:00:00Z') // 07:00
    expect(nextRunAt(now, now + 40 * 60_000)).toBe(t('2026-12-10T06:40:00Z'))
    expect(nextRunAt(now, now + 41 * 60_000)).toBe(t('2026-12-10T07:00:00Z'))
  })
})

describe('backoffMinutes', () => {
  it('doubles the 20-minute interval after 3 failed runs, at most 2 h', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(backoffMinutes)).toEqual([0, 0, 0, 40, 80, 120, 120])
  })
})

describe('runOnce (in-memory database, fixture answers)', () => {
  // Serves the P1/P6/P7 fixtures by latitude; every other point fails or answers [].
  const byLat: Record<string, unknown> = {
    '47.9711': loadFixture('p1'),
    '48.0389': loadFixture('p6'),
    '48.058': loadFixture('p7'),
    '48.035': [],
  }
  const fakeFetch: FetchFn = async (url) => {
    const lat = new URL(url).searchParams.get('latitude') ?? ''
    if (lat in byLat) return new Response(JSON.stringify(byLat[lat]), { status: 200 })
    return new Response('down', { status: 500 })
  }
  let clock = t('2026-12-10T19:06:00Z')
  const deps = { fetchFn: fakeFetch, sleep: async () => {}, now: () => (clock += 1000) }

  it('polls all active points, stores prices and logs the run', async () => {
    const db = openDatabase(':memory:')
    const s = await runOnce(db, deps)
    expect(s).toMatchObject({
      requests: 8,
      okRequests: 4,
      emptyRequests: 1,
      stationsSeen: 22,
      priceChanges: 11,
    })
    expect(s.errors).toHaveLength(4)
    const run = db.prepare('SELECT * FROM poll_runs').get() as Record<string, unknown>
    expect(run).toMatchObject({ requests: 8, ok_requests: 4, empty_requests: 1, price_changes: 11 })
    expect(String(run.error)).toContain('Grünburg (DIE): HTTP 500')
    expect(db.prepare('SELECT COUNT(*) AS n FROM stations').get()).toEqual({ n: 22 })
    expect(
      db
        .prepare('SELECT price_milli, min_price_milli FROM current_prices WHERE station_id = 35611')
        .get(),
    ).toEqual({ price_milli: null, min_price_milli: 1894 })

    // A second run with the same answers changes no price, only confirms.
    const s2 = await runOnce(db, deps)
    expect(s2.priceChanges).toBe(0)
    expect(db.prepare('SELECT COUNT(*) AS n FROM price_changes').get()).toEqual({ n: 11 })
    const row = db
      .prepare('SELECT valid_from, last_seen_at FROM price_changes WHERE station_id = 1476371')
      .get() as { valid_from: string; last_seen_at: string }
    expect(Date.parse(row.last_seen_at)).toBeGreaterThan(Date.parse(row.valid_from))
  })

  it('skips inactive points', async () => {
    const db = openDatabase(':memory:')
    db.exec('UPDATE query_points SET active = 0 WHERE id > 1')
    const s = await runOnce(db, deps)
    expect(s.requests).toBe(1)
  })
})
