import { describe, expect, it } from 'vitest'
import type { PriceChange } from '../../server/shared/api.ts'
import { groupByStation } from '../../server/shared/prices.ts'
import { diffToBest, extraCents, matchingStations, paidMilli, stationPreselection } from './prices'
import type { EntryStation } from './types'

describe('paidMilli (SPEC-v2 7.1)', () => {
  it('matches the entry card example: 74,34 € for 48,62 l = 1,529 €/l', () => {
    expect(paidMilli(7434, 48.62)).toBe(1529)
  })

  it('rounds to a tenth of a cent', () => {
    expect(paidMilli(3000, 15.01)).toBe(1999) // 1,99867 €/l
    expect(paidMilli(10000, 53.22)).toBe(1879) // 1,87899 €/l
  })

  it('is null for quantity 0', () => {
    expect(paidMilli(4500, 0)).toBeNull()
  })
})

describe('matchingStations (SPEC-v2 7.5)', () => {
  const changes: PriceChange[] = [
    {
      stationId: 1,
      priceMilli: 1879,
      validFrom: '2026-12-10T05:00:00.000Z',
      lastSeenAt: '2026-12-10T10:00:00.000Z',
    },
    {
      stationId: 2,
      priceMilli: 1880,
      validFrom: '2026-12-10T05:00:00.000Z',
      lastSeenAt: '2026-12-10T10:00:00.000Z',
    },
    {
      stationId: 3,
      priceMilli: 1881,
      validFrom: '2026-12-10T05:00:00.000Z',
      lastSeenAt: '2026-12-10T10:00:00.000Z',
    },
    // Station 4: 1,879 but only confirmed until 06:00 -> unknown at 08:00.
    {
      stationId: 4,
      priceMilli: 1879,
      validFrom: '2026-12-10T05:00:00.000Z',
      lastSeenAt: '2026-12-10T06:00:00.000Z',
    },
  ]
  const byStation = groupByStation(changes)
  const t = Date.parse('2026-12-10T08:00:00Z')

  it('finds all stations within 1 tenth of a cent', () => {
    expect(matchingStations(byStation, [1, 2, 3, 4], t, 1880)).toEqual([1, 2, 3])
    expect(matchingStations(byStation, [1, 2, 3, 4], t, 1879)).toEqual([1, 2])
    expect(matchingStations(byStation, [1, 2, 3, 4], t, 1882)).toEqual([3])
    expect(matchingStations(byStation, [1, 2, 3, 4], t, 1890)).toEqual([])
  })
})

describe('stationPreselection (SPEC-v2 7.5)', () => {
  const a: EntryStation = { econtrolId: 1, name: 'A', address: null }
  const b: EntryStation = { econtrolId: 2, name: 'B', address: null }
  const c: EntryStation = { econtrolId: 3, name: 'C', address: null }

  it('never overrides the user choice', () => {
    expect(stationPreselection({ userChoice: c, lastUsed: a, matches: [b] })).toEqual({
      station: c,
      reason: 'user',
      suggestions: [],
    })
  })

  it('a unique match replaces the last used station', () => {
    expect(stationPreselection({ userChoice: null, lastUsed: a, matches: [b] })).toEqual({
      station: b,
      reason: 'match',
      suggestions: [],
    })
  })

  it('several matches become suggestions without preselection change', () => {
    expect(stationPreselection({ userChoice: null, lastUsed: a, matches: [b, c] })).toEqual({
      station: a,
      reason: 'lastUsed',
      suggestions: [b, c],
    })
    expect(
      stationPreselection({ userChoice: null, lastUsed: null, matches: [b, c] }).station,
    ).toBeNull()
  })

  it('falls back to the last used station, or nothing', () => {
    expect(stationPreselection({ userChoice: null, lastUsed: a, matches: [] }).reason).toBe(
      'lastUsed',
    )
    expect(stationPreselection({ userChoice: null, lastUsed: null, matches: [] })).toEqual({
      station: null,
      reason: 'none',
      suggestions: [],
    })
  })
})

describe('diffToBest and extraCents (SPEC-v2 7.6)', () => {
  it('subtracts the best price', () => {
    expect(diffToBest(1559, 1529)).toBe(30)
    expect(diffToBest(1529, 1534)).toBe(-5)
    expect(diffToBest(null, 1529)).toBeNull()
    expect(diffToBest(1529, null)).toBeNull()
  })

  it('3,0 ct too much on 48,62 l = 1,46 €', () => {
    expect(extraCents([{ diffMilli: 30, quantity: 48.62 }])).toBe(146)
  })

  it('ignores negative differences', () => {
    expect(
      extraCents([
        { diffMilli: 30, quantity: 48.62 },
        { diffMilli: -5, quantity: 50 },
        { diffMilli: 12, quantity: 40.005 },
      ]),
    ).toBe(194) // 145,86 ct + 48,006 ct = 193,866 ct
  })

  it('rounds once at the end, not per entry', () => {
    // 0,1 ct/l x 4 l = 0,4 ct each: per entry 0, summed 1,2 -> 1
    const items = [1, 2, 3].map(() => ({ diffMilli: 1, quantity: 4 }))
    expect(extraCents(items)).toBe(1)
  })

  it('is 0 without entries', () => {
    expect(extraCents([])).toBe(0)
  })
})
