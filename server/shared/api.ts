/**
 * Request and response types of the price API (SPEC-v2 8.4). Types only, imported by client
 * and server. Times are ISO-8601 strings in UTC; prices are integer tenths of a cent
 * (`priceMilli`, 1879 = 1,879 EUR).
 */

/** E-Control fuel type codes. */
export type FuelType = 'DIE' | 'SUP' | 'GAS'

export interface OpeningHour {
  day: string // 'MO'..'SO', 'FE' = public holiday
  label: string
  order: number
  from: string // 'HH:MM'
  to: string
}

/** Station details as E-Control sends them (stored verbatim in `stations.details_json`). */
export interface StationDetails {
  contact: { telephone?: string | null; mail?: string | null; website?: string | null } | null
  openingHours: OpeningHour[]
  offerInformation: { service?: boolean; selfService?: boolean; unattended?: boolean } | null
  paymentMethods: {
    cash?: boolean
    debitCard?: boolean
    creditCard?: boolean
    others?: string | null
  } | null
  paymentArrangements: { cooperative?: boolean; clubCard?: boolean } | null
  otherServiceOffers: string | null
}

export interface StationInfo {
  id: number // E-Control id
  name: string
  address: string | null
  postalCode: string | null
  city: string | null
  lat: number
  lon: number
  details: StationDetails
  open: boolean | null // from the last response that contained the station
  openSeenAt: string | null
  onRoute: boolean // listed in route_stations
}

/** Result of the display rule "current price" (SPEC-v2 8.3). */
export type PriceView =
  | {
      kind: 'exact'
      priceMilli: number
      seenAt: string // last time the exact price was seen
      validFrom: string | null // valid_from of the last change ("seit")
      previousMilli: number | null // price before the last change
    }
  | {
      kind: 'min'
      minMilli: number // lower bound ("≥ x,xxx")
      seenAt: string
      lastExactMilli: number | null // "zuletzt exakt y,yyy"
      lastExactSeenAt: string | null
    }
  | { kind: 'none' }

export interface StationWithPrice extends StationInfo {
  price: PriceView
}

/** GET /prices/current?fuel= */
export interface CurrentPricesResponse {
  fuel: FuelType
  asOf: string | null // finished_at of the last successful poller run
  stations: StationWithPrice[]
}

export interface PriceChange {
  stationId: number
  priceMilli: number
  validFrom: string
  lastSeenAt: string
}

/** GET /prices/changes?fuel=&from=&to= */
export interface PriceChangesResponse {
  fuel: FuelType
  from: string
  to: string
  changes: PriceChange[] // sorted by stationId, then validFrom
}

/** GET /stations */
export interface StationsResponse {
  stations: StationInfo[]
}

export interface NearbyStation extends StationInfo {
  distanceKm: number | null
  priceMilli: number | null // exact price in this live answer
  minPriceMilli: number | null // lower bound (E8) when the station has no price
}

/** GET /nearby?lat=&lon=&fuel= — live, nothing is stored. */
export interface NearbyResponse {
  fuel: FuelType
  lat: number // rounded to 3 decimals
  lon: number
  fetchedAt: string
  stations: NearbyStation[]
}

export interface PollRun {
  id: number
  startedAt: string
  finishedAt: string | null
  requests: number
  okRequests: number
  emptyRequests: number
  stationsSeen: number
  priceChanges: number
  error: string | null
}

/** GET /poller/status */
export interface PollerStatusResponse {
  enabled: boolean
  fuelTypes: FuelType[]
  runTimes: string[] // 'HH:MM', Europe/Vienna
  pauseMs: number
  timeoutMs: number
  nextRunAt: string | null // null when the poller is off
  lastSuccessAt: string | null
  stationsWithCurrentPrice: number
  runs: PollRun[] // newest first, at most 20
}

export interface RouteStation {
  stationId: number
  addedAt: string
  // From `stations`; null until the poller has seen the station once.
  name: string | null
  address: string | null
  city: string | null
}

/** GET /route-stations */
export interface RouteStationsResponse {
  routeStations: RouteStation[]
}

/** PUT /route-stations/:id; `restore` takes a removal back and never creates a query point. */
export type PutRouteStationRequest = { name: string; lat: number; lon: number } | { restore: true }

export interface PutRouteStationResponse {
  routeStation: RouteStation
  createdQueryPoint: QueryPoint | null
}

export interface QueryPoint {
  id: number
  label: string
  lat: number
  lon: number
  active: boolean
  createdAt: string
}

/** GET /query-points */
export interface QueryPointsResponse {
  queryPoints: QueryPoint[]
}

/** POST /query-points */
export interface CreateQueryPointRequest {
  label: string
  lat: number
  lon: number
  active?: boolean
}

/** PATCH /query-points/:id */
export interface UpdateQueryPointRequest {
  label?: string
  lat?: number
  lon?: number
  active?: boolean
}

export interface ApiError {
  error: string
}
