// Price data for entries (SPEC-v2 7.6): loads what the shown entries need and
// maps each entry to its difference from the best commute price.
import { computed, watch } from 'vue'
import type { Ref } from 'vue'
import type { FuelType } from '../../server/shared/api.ts'
import { entryInstant } from '../../server/shared/time.ts'
import { ENERGY } from '../domain/energy'
import { entryDiffToBest } from '../domain/priceHistory'
import type { Entry, EnergyType } from '../domain/types'
import { usePriceStore } from '../store/prices'

export function fuelOf(energyType: EnergyType): FuelType | null {
  return ENERGY[energyType].econtrolFuel
}

/** Ids of the commute stations, from the current-prices answer of that fuel. */
export function routeIdsOf(fuel: FuelType): number[] {
  const data = usePriceStore().currentOf(fuel).data
  return data ? data.stations.filter((s) => s.onRoute).map((s) => s.id) : []
}

export function useEntryBestDiffs(entries: Ref<readonly Entry[]>) {
  const prices = usePriceStore()

  // Per fuel the earliest entry instant; entries without a time need nothing.
  const needs = computed(() => {
    const earliest = new Map<FuelType, number>()
    for (const entry of entries.value) {
      const fuel = fuelOf(entry.energyType)
      const t = entryInstant(entry.date, entry.time)
      if (fuel === null || t === null) continue
      earliest.set(fuel, Math.min(earliest.get(fuel) ?? Infinity, t))
    }
    return [...earliest].map(([fuel, from]) => `${fuel}:${from}`).join(',')
  })

  watch(
    needs,
    (value) => {
      for (const part of value.split(',').filter(Boolean)) {
        const [fuel, from] = part.split(':') as [FuelType, string]
        void prices.loadCurrent(fuel)
        void prices.ensureHistory(fuel, Number(from))
      }
    },
    { immediate: true },
  )

  return computed(() => {
    const out = new Map<string, number | null>()
    for (const entry of entries.value) {
      const fuel = fuelOf(entry.energyType)
      const history = fuel ? prices.historyOf(fuel).data : null
      out.set(
        entry.id,
        fuel && history ? entryDiffToBest(entry, history.byStation, routeIdsOf(fuel)) : null,
      )
    }
    return out
  })
}
