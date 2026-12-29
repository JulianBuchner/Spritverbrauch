import { describe, expect, it } from 'vitest'
import { loadFixture } from './fixtures/load.ts'
import { parseByAddressResponse, type EcStation } from '../server/econtrol.ts'
import { processRun, priceKey, type KnownState, type PollResponse } from '../server/process.ts'

const P1 = parseByAddressResponse(loadFixture('p1'))
const P6 = parseByAddressResponse(loadFixture('p6'))
const P7 = parseByAddressResponse(loadFixture('p7'))
const T1 = '2026-12-10T19:06:00.000Z'
const T6 = '2026-12-10T19:06:02.000Z'
const T7 = '2026-12-10T19:06:04.000Z'

const empty: KnownState = { lastPrices: new Map(), detailsJson: new Map() }

function resp(fetchedAt: string, stations: EcStation[]): PollResponse {
  return { fuelType: 'DIE', fetchedAt, stations }
}

describe('processRun with the real answers of P1, P6, P7 on an empty database', () => {
  const w = processRun([resp(T1, P1), resp(T6, P6), resp(T7, P7)], empty)

  it('upserts every station once: 10 + 10 + 2 new in P7', () => {
    expect(w.stationsSeen).toBe(22)
    expect(w.stations.every((s) => s.detailsJson !== null)).toBe(true)
  })

  it('inserts the 11 exact prices (5 in P1, 5 in P6, Turmöl Pachergasse in P7)', () => {
    expect(w.inserts).toHaveLength(11)
    expect(w.inserts.find((i) => i.stationId === 1473837)).toEqual({
      stationId: 1473837,
      fuelType: 'DIE',
      priceMilli: 1894,
      validFrom: T7,
    })
    expect(w.inserts.find((i) => i.stationId === 4189)?.priceMilli).toBe(1916)
  })

  it('touches the P6 rows that P7 confirms with the same price', () => {
    expect(w.touches.map((t) => t.stationId).sort((a, b) => a - b)).toEqual([
      180, 1354690, 1354950, 1497652,
    ])
    expect(w.touches.every((t) => t.validFrom === T6 && t.lastSeenAt === T7)).toBe(true)
  })

  it('derives lower bounds: highest bound per run, none where another point had an exact price', () => {
    const mins = Object.fromEntries(w.mins.map((m) => [m.stationId, m.minMilli]))
    expect(mins).toEqual({
      // P1 only, highest price there 1,916
      307173: 1916,
      1254039: 1916,
      1476018: 1916,
      6551: 1916,
      1432466: 1916,
      // P6 only: 1,889
      1476022: 1889,
      // P7 only, or in P6 (1,889) and P7 (1,894): 1,894
      730967: 1894,
      247815: 1894,
      35611: 1894,
      326: 1894,
      4080: 1894,
    })
    // Turmöl Pachergasse: no price in P6, exact 1,894 in P7 -> no bound.
    expect(w.mins.some((m) => m.stationId === 1473837)).toBe(false)
  })

  it('sets the current exact price for every station that had one', () => {
    expect(w.exact).toHaveLength(11)
    expect(w.exact.find((e) => e.stationId === 1497652)).toEqual({
      stationId: 1497652,
      fuelType: 'DIE',
      priceMilli: 1889,
      seenAt: T7,
    })
  })
})

describe('processRun against known state', () => {
  it('touches an unchanged price and inserts a changed one', () => {
    const known: KnownState = {
      lastPrices: new Map([
        [priceKey(1476371, 'DIE'), { priceMilli: 1875, validFrom: '2026-12-10T05:00:00.000Z' }],
        [priceKey(35603, 'DIE'), { priceMilli: 1899, validFrom: '2026-12-10T05:00:00.000Z' }],
      ]),
      detailsJson: new Map(),
    }
    const w = processRun([resp(T1, P1)], known)
    expect(w.touches).toContainEqual({
      stationId: 1476371,
      fuelType: 'DIE',
      validFrom: '2026-12-10T05:00:00.000Z',
      lastSeenAt: T1,
    })
    expect(w.inserts.find((i) => i.stationId === 1476371)).toBeUndefined()
    expect(w.inserts.find((i) => i.stationId === 35603)).toEqual({
      stationId: 35603,
      fuelType: 'DIE',
      priceMilli: 1909,
      validFrom: T1,
    })
  })

  it('does not rewrite unchanged details', () => {
    const first = processRun([resp(T1, P1)], empty)
    const detailsJson = new Map(first.stations.map((s) => [s.id, s.detailsJson as string]))
    const w = processRun([resp(T6, P1)], { lastPrices: new Map(), detailsJson })
    expect(w.stations.every((s) => s.detailsJson === null)).toBe(true)
    expect(w.stations.every((s) => s.seenAt === T6)).toBe(true)
  })
})

describe('processRun edge cases', () => {
  it('ignores empty answers', () => {
    const w = processRun([resp(T1, []), resp(T6, [])], empty)
    expect(w).toMatchObject({ emptyResponses: 2, stationsSeen: 0, inserts: [], mins: [] })
  })

  it('derives no lower bound from an answer without any price', () => {
    const noPrices = P1.map((s) => ({ ...s, prices: [] }))
    const w = processRun([resp(T1, noPrices)], empty)
    expect(w.stationsSeen).toBe(10)
    expect(w.mins).toEqual([])
    expect(w.inserts).toEqual([])
  })

  it('ignores prices of other fuel types', () => {
    const sup = P1.map((s) => ({
      ...s,
      prices: s.prices.map((p) => ({ ...p, fuelType: 'SUP' })),
    }))
    expect(processRun([resp(T1, sup)], empty).inserts).toEqual([])
  })
})
