// "In meiner Nähe" (SPEC-v2 9.4, 9.5): asks for the location on demand and
// loads the live answer from /nearby. Nothing is stored.
import { computed, ref, shallowRef } from 'vue'
import type { FuelType, NearbyResponse } from '../../server/shared/api.ts'
import { ApiError } from '@/api/client'
import { t } from '@/i18n'
import { priceApi } from './priceApi'

export type NearbyStatus = 'idle' | 'locating' | 'loading' | 'ok' | 'denied' | 'error' | 'tooMany'

export function currentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('unavailable'))
      return
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 15_000,
      maximumAge: 60_000,
    })
  })
}

export function useNearby() {
  const status = ref<NearbyStatus>('idle')
  const result = shallowRef<NearbyResponse | null>(null)

  async function locate(fuel: FuelType) {
    if (status.value === 'locating' || status.value === 'loading') return
    status.value = 'locating'
    let position: GeolocationPosition
    try {
      position = await currentPosition()
    } catch {
      status.value = 'denied'
      return
    }
    status.value = 'loading'
    try {
      result.value = await priceApi.nearby(
        position.coords.latitude,
        position.coords.longitude,
        fuel,
      )
      status.value = 'ok'
    } catch (error) {
      status.value =
        error instanceof ApiError && error.code === 'too_many_requests' ? 'tooMany' : 'error'
    }
  }

  function reset() {
    status.value = 'idle'
    result.value = null
  }

  /** What to say instead of or above the stations; null = nothing. */
  const message = computed(() => {
    if (status.value === 'idle') return null
    if (status.value === 'ok') return result.value?.stations.length ? null : t('nearby.none')
    return t(`nearby.${status.value}`)
  })
  const busy = computed(() => status.value === 'locating' || status.value === 'loading')

  return { status, busy, message, result, locate, reset }
}
