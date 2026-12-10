// Client for the price API (SPEC-v2 8.4), reached through the hub at
// `<BASE_URL>api/...`. Types come from server/shared/api.ts.
import type {
  CreateQueryPointRequest,
  CurrentPricesResponse,
  FuelType,
  NearbyResponse,
  PollerStatusResponse,
  PriceChangesResponse,
  PutRouteStationRequest,
  PutRouteStationResponse,
  QueryPoint,
  QueryPointsResponse,
  RouteStationsResponse,
  StationsResponse,
  UpdateQueryPointRequest,
} from '../../server/shared/api.ts'

const API_BASE = `${import.meta.env.BASE_URL}api`

/** A failed request: `status` 0 means the server was not reachable. */
export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string) {
    super(`${status} ${code}`)
    this.status = status
    this.code = code
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers:
        body === undefined
          ? { Accept: 'application/json' }
          : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiRequestError(0, 'offline')
  }
  if (response.status === 204) return undefined as T
  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    // A non-JSON answer (e.g. the hub's login page) is an error below.
  }
  if (!response.ok || data === null) {
    const code =
      typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string'
        ? data.error
        : 'error'
    throw new ApiRequestError(response.status, code)
  }
  return data as T
}

const q = encodeURIComponent

export const priceApi = {
  current: (fuel: FuelType) => request<CurrentPricesResponse>('GET', `/prices/current?fuel=${fuel}`),
  changes: (fuel: FuelType, from: string, to: string) =>
    request<PriceChangesResponse>('GET', `/prices/changes?fuel=${fuel}&from=${q(from)}&to=${q(to)}`),
  stations: () => request<StationsResponse>('GET', '/stations'),
  nearby: (lat: number, lon: number, fuel: FuelType) =>
    request<NearbyResponse>('GET', `/nearby?lat=${lat}&lon=${lon}&fuel=${fuel}`),
  pollerStatus: () => request<PollerStatusResponse>('GET', '/poller/status'),
  routeStations: () => request<RouteStationsResponse>('GET', '/route-stations'),
  putRouteStation: (id: number, body: PutRouteStationRequest) =>
    request<PutRouteStationResponse>('PUT', `/route-stations/${id}`, body),
  deleteRouteStation: (id: number) => request<unknown>('DELETE', `/route-stations/${id}`),
  queryPoints: () => request<QueryPointsResponse>('GET', '/query-points'),
  createQueryPoint: (body: CreateQueryPointRequest) =>
    request<QueryPoint>('POST', '/query-points', body),
  updateQueryPoint: (id: number, body: UpdateQueryPointRequest) =>
    request<QueryPoint>('PATCH', `/query-points/${id}`, body),
  deleteQueryPoint: (id: number) => request<unknown>('DELETE', `/query-points/${id}`),
}
