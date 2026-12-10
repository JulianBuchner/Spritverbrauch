<script setup lang="ts">
import { computed } from 'vue'
import { Star } from 'lucide-vue-next'
import type { StationWithPrice } from '../../../server/shared/api.ts'
import { formatCtDiff, formatPriceMilli, sinceLabel } from '../../domain/format'
import { isClosed } from '../../domain/priceHistory'
import { stationAddressLine } from '../../domain/stations'
import { useAppStore } from '../../store/app'
import { strings } from '../../strings'
import PriceValue from './PriceValue.vue'

// One station in a price list (SPEC-v2 9.1, 9.5): rank, name with badges,
// address, change since the previous price, "seit", price or lower bound.
// Favourite stations get a small star before the name.
const props = withDefaults(
  defineProps<{
    station: StationWithPrice
    now: number
    rank?: number | null
    home?: boolean
    live?: boolean
    distanceKm?: number | null
    selected?: boolean
    clickable?: boolean
  }>(),
  { rank: null, home: false, live: false, distanceKm: null, selected: false, clickable: false },
)
defineEmits<{ select: [] }>()

const store = useAppStore()
const favorite = computed(() => store.favoriteStationIds.has(props.station.id))
const address = computed(() => stationAddressLine(props.station.address, props.station.city))
const closed = computed(() => isClosed(props.station, props.now))

function since(iso: string): string {
  const label = sinceLabel(iso, props.now)
  if (label.kind === 'yesterday') return strings.sinceYesterday
  return strings.since(label.text)
}

const change = computed(() => {
  const price = props.station.price
  if (price.kind !== 'exact' || price.previousMilli === null) return null
  return price.priceMilli - price.previousMilli
})

const sinceText = computed(() => {
  const price = props.station.price
  return price.kind === 'exact' && price.validFrom ? since(price.validFrom) : null
})

const lastExact = computed(() => {
  const price = props.station.price
  if (price.kind !== 'min' || price.lastExactMilli === null || !price.lastExactSeenAt) return null
  const label = sinceLabel(price.lastExactSeenAt, props.now)
  const when =
    label.kind === 'yesterday' ? strings.yesterday : label.text
  return strings.lastExact(formatPriceMilli(price.lastExactMilli), when)
})

const distance = computed(() =>
  props.distanceKm === null ? null : strings.distanceKm(props.distanceKm),
)
</script>

<template>
  <component
    :is="clickable ? 'button' : 'div'"
    :type="clickable ? 'button' : undefined"
    class="row"
    :class="{ closed, selected, clickable }"
    :aria-pressed="clickable ? selected : undefined"
    @click="clickable && $emit('select')"
  >
    <span v-if="rank !== null" class="rank mono">{{ strings.rank(rank) }}</span>
    <span class="main">
      <span class="name">
        <span class="name-text"
          ><Star
            v-if="favorite"
            class="fav"
            :size="13"
            fill="currentColor"
            :aria-label="strings.favorite"
            role="img"
          />{{ station.name }}</span
        >
        <span v-if="home" class="badge">{{ strings.homeBadge }}</span>
        <span v-if="live" class="badge badge-muted">{{ strings.liveBadge }}</span>
        <span v-if="closed" class="badge badge-muted">{{ strings.closed }}</span>
      </span>
      <span class="meta">
        <span v-if="distance" class="mono">{{ distance }}</span>
        <span v-if="address">{{ address }}</span>
        <span v-if="lastExact">{{ lastExact }}</span>
      </span>
    </span>
    <span class="side">
      <PriceValue :price="station.price" />
      <span v-if="change !== null || sinceText" class="side-sub">
        <span
          v-if="change !== null"
          class="change"
          :class="{ good: change < 0, warn: change > 0, zero: change === 0 }"
          >{{ formatCtDiff(change) }}</span
        >
        <span v-if="sinceText">{{ sinceText }}</span>
      </span>
    </span>
  </component>
</template>

<style scoped>
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 56px;
  padding: 8px 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  text-align: left;
  font: inherit;
}

.row.clickable {
  padding: 8px 10px;
  margin: 0 -10px;
  width: calc(100% + 20px);
  border-radius: var(--radius-card);
  cursor: pointer;
}

.row.clickable:hover {
  background: var(--surface-2);
}

.row.selected {
  background: var(--accent-soft);
}

.row.closed .main,
.row.closed .side {
  opacity: 0.6;
}

.rank {
  flex: none;
  width: 22px;
  font-size: 12px;
  color: var(--ink-3);
}

.main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}

.name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  font-weight: 600;
}

.name-text {
  overflow-wrap: anywhere;
}

.fav {
  margin-right: 5px;
  vertical-align: -1px;
  color: var(--favorite);
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0 8px;
  font-size: 12px;
  color: var(--ink-3);
}

.side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  flex: none;
}

.side-sub {
  display: flex;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-3);
  white-space: nowrap;
}

.change.zero {
  color: var(--ink-3);
}
</style>
