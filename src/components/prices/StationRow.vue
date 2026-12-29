<script setup lang="ts">
/**
 * One station with its price (SPEC-v2 9.1, 9.5): name, address, what changed since when. As a button it
 * picks the station.
 */
import { computed } from 'vue'
import type { StationWithPrice } from '../../../server/shared/api.ts'
import AppIcon from '@/components/ui/AppIcon.vue'
import { isClosed } from '@/domain/priceHistory'
import { stationAddressLine } from '@/domain/stations'
import { t } from '@/i18n'
import { formatNumber } from '@/i18n/format'
import { ctDiff, km, moment, price as exactPrice, since } from '@/lib/format'
import { useAppStore } from '@/stores/app'
import PriceValue from './PriceValue.vue'

const props = defineProps<{
  station: StationWithPrice
  /** The present moment, ms. */
  now: number
  /** The station with the most entries of the last year. */
  home?: boolean
  distanceKm?: number | null
  /** A button that picks the station. */
  pickable?: boolean
  picked?: boolean
}>()

const store = useAppStore()
const isFavorite = computed(() => store.favoriteStationIds.has(props.station.id))
const closed = computed(() => isClosed(props.station, props.now))
const price = computed(() => props.station.price)

/** Tenths of a cent since the price before; null = nothing to say. */
const change = computed(() => {
  if (price.value.kind !== 'exact' || price.value.previousMilli === null) return null
  return price.value.priceMilli - price.value.previousMilli || null
})

const note = computed(() => {
  const view = price.value
  if (view.kind === 'exact') return view.validFrom ? since(view.validFrom, props.now) : null
  if (view.kind !== 'min' || view.lastExactMilli === null || !view.lastExactSeenAt) return null
  return t('prices.lastExact', {
    price: exactPrice(view.lastExactMilli),
    when: moment(view.lastExactSeenAt, props.now),
  })
})

const place = computed(() =>
  [
    props.distanceKm == null
      ? null
      : props.distanceKm < 10
        ? t('unit.km', { value: formatNumber(props.distanceKm, 1) })
        : km(props.distanceKm),
    stationAddressLine(props.station.address, props.station.city),
  ]
    .filter(Boolean)
    .join(' · '),
)
</script>

<template>
  <component
    :is="pickable ? 'button' : 'div'"
    class="list-row station"
    :class="{ 'pick-row': pickable, 'is-closed': closed }"
    :type="pickable ? 'button' : undefined"
    :aria-pressed="pickable ? picked : undefined"
  >
    <span class="list-row-main">
      <span class="name">
        <AppIcon v-if="isFavorite" class="favorite" name="star-filled" :size="14" />
        <span v-if="isFavorite" class="visually-hidden">{{ t('station.favorite') }}</span>
        <span class="list-row-title">{{ station.name }}</span>
        <span v-if="home" class="badge badge-accent">{{ t('station.home') }}</span>
        <span v-if="closed" class="badge">{{ t('station.closed') }}</span>
      </span>
      <span class="list-row-sub">{{ place }}</span>
    </span>
    <span class="list-row-end">
      <PriceValue :price="price" />
      <span v-if="change || note" class="xsmall note">
        <span v-if="change" :class="change < 0 ? 'good' : 'bad'">{{ ctDiff(change) }}</span>
        {{ note }}
      </span>
    </span>
  </component>
</template>

<style scoped>
.station {
  min-height: 60px;
}

.name {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.name .badge {
  flex: none;
}

.favorite {
  flex: none;
  color: var(--accent-ink);
}

.note {
  max-width: 170px;
  text-align: right;
}

.good {
  color: var(--success-ink);
}

.bad {
  color: var(--warning-ink);
}

.is-closed .list-row-title {
  color: var(--muted);
}
</style>
