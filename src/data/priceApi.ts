/** The price API (SPEC-v2 8.4). Types come from server/shared/api.ts, errors are those of api/client.ts. */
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
import { api } from '@/api/client'

export const priceApi = {
  current: (fuel: FuelType) => api.get<CurrentPricesResponse>('/prices/current', { fuel }),
  changes: (fuel: FuelType, from: string, to: string) =>
    api.get<PriceChangesResponse>('/prices/changes', { fuel, from, to }),
  stations: () => api.get<StationsResponse>('/stations'),
  nearby: (lat: number, lon: number, fuel: FuelType) =>
    api.get<NearbyResponse>('/nearby', { lat, lon, fuel }),
  pollerStatus: () => api.get<PollerStatusResponse>('/poller/status'),
  routeStations: () => api.get<RouteStationsResponse>('/route-stations'),
  putRouteStation: (id: number, body: PutRouteStationRequest) =>
    api.put<PutRouteStationResponse>(`/route-stations/${id}`, body),
  deleteRouteStation: (id: number) => api.del(`/route-stations/${id}`),
  queryPoints: () => api.get<QueryPointsResponse>('/query-points'),
  createQueryPoint: (body: CreateQueryPointRequest) => api.post<QueryPoint>('/query-points', body),
  updateQueryPoint: (id: number, body: UpdateQueryPointRequest) =>
    api.patch<QueryPoint>(`/query-points/${id}`, body),
  deleteQueryPoint: (id: number) => api.del(`/query-points/${id}`),
}
