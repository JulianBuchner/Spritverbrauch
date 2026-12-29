import { describe, expect, it } from 'vitest'
import type { PriceChange } from '../server/shared/api.ts'
import { bestPriceAt, displayPrice, groupByStation, priceAt } from '../server/shared/prices.ts'

const t = (iso: string): number => Date.parse(iso)

describe('displayPrice', () => {
  it('shows the exact price when there is no lower bound', () => {
    expect(
      displayPrice(
        {
          priceMilli: 1879,
          priceSeenAt: '2026-12-10T07:00:00.000Z',
          minPriceMilli: null,
          minSeenAt: null,
        },
        { validFrom: '2026-12-10T05:00:00.000Z', previousMilli: 1899 },
      ),
    ).toEqual({
      kind: 'exact',
      priceMilli: 1879,
      seenAt: '2026-12-10T07:00:00.000Z',
      validFrom: '2026-12-10T05:00:00.000Z',
      previousMilli: 1899,
    })
  })

  it('shows the exact price when it is newer than the lower bound', () => {
    const v = displayPrice(
      {
        priceMilli: 1879,
        priceSeenAt: '2026-12-10T08:00:00.000Z',
        minPriceMilli: 1899,
        minSeenAt: '2026-12-10T07:40:00.000Z',
      },
      null,
    )
    expect(v).toEqual({
      kind: 'exact',
      priceMilli: 1879,
      seenAt: '2026-12-10T08:00:00.000Z',
      validFrom: null,
      previousMilli: null,
    })
  })

  it('shows the lower bound with the last exact price when the bound is newer', () => {
    expect(
      displayPrice(
        {
          priceMilli: 1879,
          priceSeenAt: '2026-12-10T07:40:00.000Z',
          minPriceMilli: 1899,
          minSeenAt: '2026-12-10T08:00:00.000Z',
        },
        { validFrom: '2026-12-10T05:00:00.000Z', previousMilli: null },
      ),
    ).toEqual({
      kind: 'min',
      minMilli: 1899,
      seenAt: '2026-12-10T08:00:00.000Z',
      lastExactMilli: 1879,
      lastExactSeenAt: '2026-12-10T07:40:00.000Z',
    })
  })

  it('shows a lower bound without any exact price', () => {
    expect(
      displayPrice(
        {
          priceMilli: null,
          priceSeenAt: null,
          minPriceMilli: 1916,
          minSeenAt: '2026-12-10T08:00:00.000Z',
        },
        null,
      ),
    ).toEqual({
      kind: 'min',
      minMilli: 1916,
      seenAt: '2026-12-10T08:00:00.000Z',
      lastExactMilli: null,
      lastExactSeenAt: null,
    })
  })

  it('knows no price without a row', () => {
    expect(displayPrice(null, null)).toEqual({ kind: 'none' })
    expect(
      displayPrice(
        { priceMilli: null, priceSeenAt: null, minPriceMilli: null, minSeenAt: null },
        null,
      ),
    ).toEqual({ kind: 'none' })
  })
})

const changes: PriceChange[] = [
  // Station 1: 1,899 from 05:00 (last seen 08:00), then 1,879 from 09:00 (last seen 11:40).
  {
    stationId: 1,
    priceMilli: 1879,
    validFrom: '2026-12-10T09:00:00.000Z',
    lastSeenAt: '2026-12-10T11:40:00.000Z',
  },
  {
    stationId: 1,
    priceMilli: 1899,
    validFrom: '2026-12-10T05:00:00.000Z',
    lastSeenAt: '2026-12-10T08:00:00.000Z',
  },
  // Station 2: 1,889 from 06:00, confirmed until 12:00.
  {
    stationId: 2,
    priceMilli: 1889,
    validFrom: '2026-12-10T06:00:00.000Z',
    lastSeenAt: '2026-12-10T12:00:00.000Z',
  },
]

describe('priceAt', () => {
  const s1 = changes.filter((c) => c.stationId === 1)

  it('takes the last change at or before t', () => {
    expect(priceAt(s1, t('2026-12-10T05:00:00Z'))).toBe(1899)
    expect(priceAt(s1, t('2026-12-10T07:30:00Z'))).toBe(1899)
    expect(priceAt(s1, t('2026-12-10T09:00:00Z'))).toBe(1879)
  })

  it('is null before the first known change', () => {
    expect(priceAt(s1, t('2026-12-10T04:59:59Z'))).toBeNull()
    expect(priceAt([], t('2026-12-10T07:00:00Z'))).toBeNull()
  })

  it('stays valid for 60 min after the last confirmation, then becomes unknown', () => {
    expect(priceAt(s1, t('2026-12-10T09:00:00Z') - 1)).toBe(1899) // 08:00 + 60 min, still valid
    const onlyFirst = s1.filter((c) => c.priceMilli === 1899)
    expect(priceAt(onlyFirst, t('2026-12-10T09:00:00Z'))).toBe(1899)
    expect(priceAt(onlyFirst, t('2026-12-10T09:00:00Z') + 1)).toBeNull()
    expect(priceAt(s1, t('2026-12-10T12:40:00Z'))).toBe(1879)
    expect(priceAt(s1, t('2026-12-10T12:40:00Z') + 1)).toBeNull()
  })
})

describe('bestPriceAt', () => {
  const byStation = groupByStation(changes)

  it('takes the minimum over the given stations', () => {
    expect(bestPriceAt(byStation, [1, 2], t('2026-12-10T07:00:00Z'))).toBe(1889)
    expect(bestPriceAt(byStation, [1, 2], t('2026-12-10T10:00:00Z'))).toBe(1879)
  })

  it('ignores stations outside the list and stations without a price at t', () => {
    expect(bestPriceAt(byStation, [2], t('2026-12-10T10:00:00Z'))).toBe(1889)
    expect(bestPriceAt(byStation, [1, 2], t('2026-12-10T05:30:00Z'))).toBe(1899)
    expect(bestPriceAt(byStation, [1, 3], t('2026-12-10T08:59:30Z'))).toBe(1899)
  })

  it('is null when no station has a price', () => {
    expect(bestPriceAt(byStation, [1, 2], t('2026-12-10T04:00:00Z'))).toBeNull()
    expect(bestPriceAt(byStation, [], t('2026-12-10T10:00:00Z'))).toBeNull()
  })
})
