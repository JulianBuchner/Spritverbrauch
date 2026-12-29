import { describe, expect, it } from 'vitest'
import type { PriceChange, StationWithPrice } from '../../server/shared/api.ts'
import { groupByStation } from '../../server/shared/prices.ts'
import {
  cheapestDurations,
  entryDiffToBest,
  isClosed,
  nearbyAsStation,
  noonHint,
  priceSteps,
  reportedPrice,
  sortByDisplayPrice,
  stepPoints,
  viennaDate,
  viennaDayStart,
} from './priceHistory'
import type { Entry } from './types'

const at = (iso: string) => Date.parse(iso)
const change = (
  stationId: number,
  priceMilli: number,
  validFrom: string,
  lastSeenAt: string,
): PriceChange => ({ stationId, priceMilli, validFrom, lastSeenAt })

describe('stepPoints', () => {
  const from = at('2026-12-10T05:00:00Z')
  const to = at('2026-12-10T10:00:00Z')

  it('joins consecutive prices without a gap and ends at `to`', () => {
    const points = stepPoints(
      [
        change(1, 1690, '2026-12-10T08:00:00Z', '2026-12-10T09:40:00Z'),
        change(1, 1700, '2026-12-10T06:00:00Z', '2026-12-10T07:00:00Z'),
      ],
      from,
      to,
    )
    expect(points).toEqual([
      [at('2026-12-10T06:00:00Z'), 1700],
      [at('2026-12-10T08:00:00Z'), 1700],
      [at('2026-12-10T08:00:00Z'), 1690],
      [at('2026-12-10T10:00:00Z'), 1690],
    ])
  })

  it('leaves a gap after the confirmation window (7.3)', () => {
    const points = stepPoints(
      [
        change(1, 1700, '2026-12-10T06:00:00Z', '2026-12-10T06:30:00Z'),
        change(1, 1690, '2026-12-10T08:00:00Z', '2026-12-10T09:40:00Z'),
      ],
      from,
      to,
    )
    expect(points.slice(0, 3)).toEqual([
      [at('2026-12-10T06:00:00Z'), 1700],
      [at('2026-12-10T07:30:00Z'), 1700],
      [at('2026-12-10T07:30:00Z'), null],
    ])
  })

  it('clips at `from` and drops prices that ended before it', () => {
    const points = stepPoints(
      [
        change(1, 1720, '2026-12-10T01:00:00Z', '2026-12-10T02:00:00Z'),
        change(1, 1700, '2026-12-10T04:00:00Z', '2026-12-10T09:30:00Z'),
      ],
      at('2026-12-10T06:30:00Z'),
      to,
    )
    expect(points).toEqual([
      [at('2026-12-10T06:30:00Z'), 1700],
      [at('2026-12-10T10:00:00Z'), 1700],
    ])
  })
})

describe('priceSteps', () => {
  const hour = (h: string) => at(`2026-12-10T${h}:00Z`)

  it('has every change once and reaches from `from` to `to`', () => {
    const changes = [
      change(1, 1700, '2026-12-10T06:00:00Z', '2026-12-10T07:00:00Z'),
      change(1, 1690, '2026-12-10T08:00:00Z', '2026-12-10T09:40:00Z'),
    ]
    expect(priceSteps(changes, hour('05:00'), hour('10:00'))).toEqual([
      [hour('05:00'), null],
      [hour('06:00'), 1700],
      [hour('08:00'), 1690],
      [hour('10:00'), 1690],
    ])
  })

  it('stops where the price is no longer confirmed (7.3)', () => {
    const changes = [change(1, 1700, '2026-12-10T04:00:00Z', '2026-12-10T06:30:00Z')]
    expect(priceSteps(changes, hour('05:00'), hour('10:00'))).toEqual([
      [hour('05:00'), 1700],
      [hour('07:30'), null],
      [hour('10:00'), null],
    ])
  })

  it('is empty without a known price in between', () => {
    const changes = [change(1, 1700, '2026-12-10T01:00:00Z', '2026-12-10T02:00:00Z')]
    expect(priceSteps(changes, hour('05:00'), hour('10:00'))).toEqual([])
  })
})

describe('cheapestDurations', () => {
  it('credits each interval to the station with the lowest known price', () => {
    const map = groupByStation([
      change(1, 1700, '2026-12-10T06:00:00Z', '2026-12-10T09:00:00Z'),
      change(2, 1710, '2026-12-10T06:00:00Z', '2026-12-10T06:40:00Z'),
      change(2, 1690, '2026-12-10T07:00:00Z', '2026-12-10T09:00:00Z'),
    ])
    const result = cheapestDurations(
      map,
      [1, 2],
      at('2026-12-10T06:00:00Z'),
      at('2026-12-10T09:00:00Z'),
    )
    expect(result.get(1)).toBe(60 * 60_000)
    expect(result.get(2)).toBe(120 * 60_000)
  })
})

describe('entryDiffToBest', () => {
  const entry: Entry = {
    id: 'e',
    carId: 'c',
    date: '2026-12-10',
    time: '08:00',
    energyType: 'diesel',
    source: 'station',
    station: null,
    tripKm: 915,
    quantity: 48.62,
    costCents: 7434,
    isFull: true,
    countInStats: true,
    note: '',
  }
  const map = groupByStation([
    change(1, 1499, '2026-12-10T06:00:00Z', '2026-12-10T07:20:00Z'),
    change(2, 1519, '2026-12-10T06:00:00Z', '2026-12-10T07:20:00Z'),
  ])

  it('paid 1,529 against the best 1,499 at 08:00 Vienna is +3,0 ct', () => {
    expect(entryDiffToBest(entry, map, [1, 2])).toBe(30)
  })

  it('only commute stations count for the best price', () => {
    expect(entryDiffToBest(entry, map, [2])).toBe(10)
  })

  it('is null without a time', () => {
    expect(entryDiffToBest({ ...entry, time: null }, map, [1, 2])).toBeNull()
  })
})

describe('sortByDisplayPrice', () => {
  const base = {
    address: null,
    postalCode: null,
    city: null,
    lat: 0,
    lon: 0,
    details: {} as StationWithPrice['details'],
    open: null,
    openSeenAt: null,
    onRoute: true,
  }
  const s = (id: number, name: string, price: StationWithPrice['price']): StationWithPrice => ({
    ...base,
    id,
    name,
    price,
  })

  it('exact ascending, then lower bounds ascending, then no price', () => {
    const sorted = sortByDisplayPrice([
      s(1, 'A', { kind: 'none' }),
      s(2, 'B', {
        kind: 'min',
        minMilli: 1700,
        seenAt: '',
        lastExactMilli: null,
        lastExactSeenAt: null,
      }),
      s(3, 'C', {
        kind: 'exact',
        priceMilli: 1720,
        seenAt: '',
        validFrom: null,
        previousMilli: null,
      }),
      s(4, 'D', {
        kind: 'min',
        minMilli: 1690,
        seenAt: '',
        lastExactMilli: null,
        lastExactSeenAt: null,
      }),
      s(5, 'E', {
        kind: 'exact',
        priceMilli: 1699,
        seenAt: '',
        validFrom: null,
        previousMilli: null,
      }),
    ])
    expect(sorted.map((x) => x.id)).toEqual([5, 3, 4, 2, 1])
  })
})

describe('isClosed', () => {
  const now = at('2026-12-10T12:00:00Z')
  it('closed only while the last open = false is at most 60 minutes old', () => {
    expect(isClosed({ open: false, openSeenAt: '2026-12-10T11:30:00Z' }, now)).toBe(true)
    expect(isClosed({ open: false, openSeenAt: '2026-12-10T10:59:00Z' }, now)).toBe(false)
    expect(isClosed({ open: true, openSeenAt: '2026-12-10T11:30:00Z' }, now)).toBe(false)
    expect(isClosed({ open: null, openSeenAt: null }, now)).toBe(false)
  })
})

describe('noonHint', () => {
  it('switches at 12:00 Vienna time, in winter and summer', () => {
    expect(noonHint(at('2026-12-10T10:59:00Z'))).toBe('today')
    expect(noonHint(at('2026-12-10T11:00:00Z'))).toBe('tomorrow')
    expect(noonHint(at('2026-07-01T09:59:00Z'))).toBe('today')
    expect(noonHint(at('2026-07-01T10:00:00Z'))).toBe('tomorrow')
  })
})

describe('viennaDayStart / viennaDate', () => {
  it('start of the Vienna day, also across the spring change', () => {
    expect(viennaDayStart(at('2026-12-10T22:30:00Z'))).toBe(at('2026-12-09T23:00:00Z'))
    expect(viennaDayStart(at('2026-12-10T22:30:00Z'), 1)).toBe(at('2026-12-08T23:00:00Z'))
    expect(viennaDayStart(at('2026-03-29T12:00:00Z'))).toBe(at('2026-03-28T23:00:00Z'))
  })

  it('calendar date in Vienna', () => {
    expect(viennaDate(at('2026-12-10T23:30:00Z'))).toBe('2026-12-11')
  })
})

describe('reportedPrice (SPEC-v2 9.3)', () => {
  const changes = [change(1, 1529, '2026-12-10T06:00:00Z', '2026-12-10T07:20:00Z')]
  const t = at('2026-12-10T07:00:00Z')

  it('exact price at t with the difference; within 0,1 ct it fits', () => {
    expect(reportedPrice(changes, t, 1559, null)).toEqual({
      kind: 'exact',
      priceMilli: 1529,
      diffMilli: 30,
      fits: false,
    })
    expect(reportedPrice(changes, t, 1530, null)).toMatchObject({ diffMilli: 1, fits: true })
    expect(reportedPrice(changes, t, null, null)).toMatchObject({ diffMilli: null, fits: false })
  })

  it('without a known price: the current lower bound if seen within 60 minutes of t', () => {
    const min = {
      kind: 'min' as const,
      minMilli: 1899,
      seenAt: '2026-12-10T12:40:00Z',
      lastExactMilli: null,
      lastExactSeenAt: null,
    }
    expect(reportedPrice(changes, at('2026-12-10T13:30:00Z'), 1900, min)).toEqual({
      kind: 'min',
      minMilli: 1899,
    })
    expect(reportedPrice(changes, at('2026-12-10T13:41:00Z'), 1900, min)).toEqual({ kind: 'none' })
    expect(reportedPrice([], t, 1900, null)).toEqual({ kind: 'none' })
  })
})

describe('nearbyAsStation', () => {
  const nearby = {
    id: 7,
    name: 'X',
    address: null,
    postalCode: null,
    city: null,
    lat: 48,
    lon: 14,
    details: {} as StationWithPrice['details'],
    open: true,
    openSeenAt: null,
    onRoute: false,
    distanceKm: 1.2,
  }

  it('an exact live price becomes an exact price seen at fetch time', () => {
    const s = nearbyAsStation({ ...nearby, priceMilli: 1879, minPriceMilli: null }, 'T')
    expect(s.price).toEqual({
      kind: 'exact',
      priceMilli: 1879,
      seenAt: 'T',
      validFrom: null,
      previousMilli: null,
    })
    expect('distanceKm' in s).toBe(false)
  })

  it('a live lower bound stays a lower bound; nothing stays nothing', () => {
    expect(
      nearbyAsStation({ ...nearby, priceMilli: null, minPriceMilli: 1899 }, 'T').price,
    ).toMatchObject({
      kind: 'min',
      minMilli: 1899,
    })
    expect(
      nearbyAsStation({ ...nearby, priceMilli: null, minPriceMilli: null }, 'T').price,
    ).toEqual({
      kind: 'none',
    })
  })
})
