import { describe, expect, it } from 'vitest'
import { loadFixture } from './fixtures/load.ts'
import {
  byAddressUrl,
  fetchByAddress,
  parseByAddressResponse,
  toPriceMilli,
} from '../server/econtrol.ts'

describe('toPriceMilli', () => {
  it('converts the E-Control float exactly once, rounding float noise', () => {
    expect(toPriceMilli(1.875)).toBe(1875)
    expect(toPriceMilli(1.879)).toBe(1879)
    expect(toPriceMilli(1.005)).toBe(1005)
    expect(toPriceMilli(2.3)).toBe(2300)
  })
})

describe('parseByAddressResponse', () => {
  it('parses a real answer: 10 stations, the cheapest 5 with a price', () => {
    const stations = parseByAddressResponse(loadFixture('p1'))
    expect(stations).toHaveLength(10)
    expect(stations.filter((s) => s.prices.length > 0)).toHaveLength(5)
    const first = stations[0]
    expect(first).toMatchObject({
      id: 1476371,
      name: 'Turmöl Quick',
      address: 'Bad Haller Str. 13',
      postalCode: '4595',
      city: 'Waldneukirchen',
      lat: 47.99905,
      lon: 14.25932,
      open: true,
      prices: [{ fuelType: 'DIE', priceMilli: 1875 }],
    })
    expect(first.details.openingHours).toHaveLength(8)
    expect(first.details.openingHours[7]).toMatchObject({ day: 'FE', from: '07:00', to: '20:00' })
    expect(first.details.offerInformation).toEqual({
      service: false,
      selfService: false,
      unattended: true,
    })
    expect(first.details.paymentMethods).toEqual({
      cash: true,
      debitCard: true,
      creditCard: true,
      others: 'Turmöl Quick Tankkarte',
    })
  })

  it('trims names and addresses (E-Control sends " Diskonttankstelle Brüllmeir")', () => {
    const stations = parseByAddressResponse(loadFixture('p1'))
    expect(stations.find((s) => s.id === 4189)?.name).toBe('Diskonttankstelle Brüllmeir')
    expect(stations.find((s) => s.id === 35603)?.address).toBe('Steyrerstrasse 29')
  })

  it('skips entries without id or coordinates and rejects non-arrays', () => {
    expect(parseByAddressResponse([{ id: 1, name: 'x', location: {} }, null, 'x'])).toEqual([])
    expect(() => parseByAddressResponse({ error: 'x' })).toThrow()
    expect(parseByAddressResponse([])).toEqual([])
  })
})

describe('fetchByAddress', () => {
  it('requests by-address with includeClosed', () => {
    expect(byAddressUrl(47.9711, 14.2669, 'DIE')).toBe(
      'https://api.e-control.at/sprit/1.0/search/gas-stations/by-address?latitude=47.9711&longitude=14.2669&fuelType=DIE&includeClosed=true',
    )
  })

  it('throws on HTTP errors and invalid JSON', async () => {
    await expect(
      fetchByAddress(1, 2, 'DIE', 1000, async () => new Response('nope', { status: 503 })),
    ).rejects.toThrow('HTTP 503')
    await expect(
      fetchByAddress(1, 2, 'DIE', 1000, async () => new Response('<html>', { status: 200 })),
    ).rejects.toThrow('invalid JSON')
  })
})
