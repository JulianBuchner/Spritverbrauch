/**
 * E-Control fuel price API client (SPEC-v2 8.1). Only `by-address` is used; it answers with the
 * 10 nearest stations, of which only the cheapest 5 (more on ties) carry a price.
 */
import type { FuelType, OpeningHour, StationDetails } from './shared/api.ts'

export const ECONTROL_BASE = 'https://api.e-control.at/sprit/1.0'

/** One station of a `by-address` answer, normalised. */
export interface EcStation {
  id: number
  name: string
  address: string | null
  postalCode: string | null
  city: string | null
  lat: number
  lon: number
  details: StationDetails
  open: boolean | null
  distanceKm: number | null
  prices: { fuelType: string; priceMilli: number }[]
}

/** The only float -> integer conversion of a price (SPEC-v2 4, "genau einmal an der Grenze"). */
export function toPriceMilli(amount: number): number {
  return Math.round(amount * 1000)
}

type Obj = Record<string, unknown>

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function str(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t === '' ? null : t
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function objOrNull<T>(v: unknown): T | null {
  return isObj(v) ? (v as T) : null
}

function openingHours(v: unknown): OpeningHour[] {
  if (!Array.isArray(v)) return []
  return v.filter(
    (h): h is OpeningHour =>
      isObj(h) &&
      typeof h.day === 'string' &&
      typeof h.from === 'string' &&
      typeof h.to === 'string',
  )
}

/**
 * Parses a `by-address` answer. Throws when the body is not an array; skips single entries
 * without id, name or coordinates instead of failing the whole answer.
 */
export function parseByAddressResponse(json: unknown): EcStation[] {
  if (!Array.isArray(json)) throw new Error('invalid response: not an array')
  const out: EcStation[] = []
  for (const raw of json) {
    if (!isObj(raw)) continue
    const id = num(raw.id)
    const name = str(raw.name)
    const loc = isObj(raw.location) ? raw.location : null
    const lat = loc ? num(loc.latitude) : null
    const lon = loc ? num(loc.longitude) : null
    if (id === null || !Number.isInteger(id) || name === null || lat === null || lon === null) {
      continue
    }
    const prices: EcStation['prices'] = []
    if (Array.isArray(raw.prices)) {
      for (const p of raw.prices) {
        if (!isObj(p) || typeof p.fuelType !== 'string') continue
        const amount = num(p.amount)
        if (amount === null || amount <= 0) continue
        prices.push({ fuelType: p.fuelType, priceMilli: toPriceMilli(amount) })
      }
    }
    out.push({
      id,
      name,
      address: loc ? str(loc.address) : null,
      postalCode: loc ? str(loc.postalCode) : null,
      city: loc ? str(loc.city) : null,
      lat,
      lon,
      details: {
        contact: objOrNull(raw.contact),
        openingHours: openingHours(raw.openingHours),
        offerInformation: objOrNull(raw.offerInformation),
        paymentMethods: objOrNull(raw.paymentMethods),
        paymentArrangements: objOrNull(raw.paymentArrangements),
        otherServiceOffers:
          typeof raw.otherServiceOffers === 'string' ? raw.otherServiceOffers : null,
      },
      open: typeof raw.open === 'boolean' ? raw.open : null,
      distanceKm: num(raw.distance),
      prices,
    })
  }
  return out
}

export function byAddressUrl(lat: number, lon: number, fuel: FuelType): string {
  const q = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    fuelType: fuel,
    includeClosed: 'true',
  })
  return `${ECONTROL_BASE}/search/gas-stations/by-address?${q.toString()}`
}

export type FetchFn = (url: string, init: { signal: AbortSignal }) => Promise<Response>

/** One `by-address` request with a timeout. Throws on network errors, HTTP != 200, bad JSON. */
export async function fetchByAddress(
  lat: number,
  lon: number,
  fuel: FuelType,
  timeoutMs: number,
  fetchFn: FetchFn = fetch,
): Promise<EcStation[]> {
  const res = await fetchFn(byAddressUrl(lat, lon, fuel), {
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`)
  let json: unknown
  try {
    json = await res.json()
  } catch {
    throw new Error('invalid JSON')
  }
  return parseByAddressResponse(json)
}
