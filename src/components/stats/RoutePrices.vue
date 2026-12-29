<script setup lang="ts">
/**
 * Prices at the commute over time (SPEC-v2 9.6), with a period and a choice of stations of its own. At
 * most four lines: more are hard to follow (DESIGN.md of App-Design).
 */
import { computed, ref, watch } from 'vue'
import type { FuelType } from '../../../server/shared/api.ts'
import { viennaToInstant } from '../../../server/shared/time.ts'
import { seriesVar } from '@/charts/series'
import LineChart from '@/components/charts/LineChart.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BoxCard from '@/components/ui/BoxCard.vue'
import BusyArea from '@/components/ui/BusyArea.vue'
import ChipSelect from '@/components/ui/ChipSelect.vue'
import LoadState from '@/components/ui/LoadState.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'
import { useNow, useToday } from '@/composables/useNow'
import { routeIdsOf } from '@/data/usePriceData'
import { priceFrameStart, type PriceFrame } from '@/domain/graph'
import { cheapestDurations, priceSteps, sortByDisplayPrice } from '@/domain/priceHistory'
import { distinctStationLabels, homeStation } from '@/domain/stations'
import { t } from '@/i18n'
import { price as exactPrice, pricePerLiter, timestamp } from '@/lib/format'
import { useAppStore } from '@/stores/app'
import { failureText, usePriceStore } from '@/stores/prices'

const props = defineProps<{ fuel: FuelType }>()

const MAX_LINES = 4

const store = useAppStore()
const prices = usePriceStore()
const now = useNow()
const today = useToday()

/* ---- Period ---- */

const FRAMES = [
  ['today', 'today'],
  ['7d', 'days7'],
  ['30d', 'days30'],
  ['12m', 'months12'],
  ['all', 'all'],
] as const
const frame = ref<PriceFrame>('7d')
const frames = computed(() =>
  FRAMES.map(([value, name]) => ({ value: value as PriceFrame, label: t(`period.${name}`) })),
)
/** Changes once a day, so that nothing is loaded again every minute. */
const from = computed(() => {
  const start = priceFrameStart(frame.value, today.value)
  if (start === null) return 0
  const [year, month, day] = start.split('-').map(Number)
  return viennaToInstant(year, month, day, 0, 0)
})

const history = computed(() => prices.historyOf(props.fuel))
function load(force = false) {
  void prices.loadCurrent(props.fuel, force)
  void prices.ensureHistory(props.fuel, from.value, force)
}
watch([() => props.fuel, from], () => load(), { immediate: true })
/** A longer period than before is on its way. */
const busy = computed(
  () =>
    history.value.status === 'loading' &&
    !!history.value.data &&
    history.value.data.from > from.value,
)

/* ---- Stations ---- */

const stations = computed(() => prices.currentOf(props.fuel).data?.stations ?? [])
const names = computed(() => distinctStationLabels(stations.value))
const routeIds = computed(() => routeIdsOf(props.fuel))

/** From the first price there is, or a long period would start with nothing. */
const range = computed(() => {
  const byStation = history.value.data?.byStation
  const starts = routeIds.value.flatMap((id) =>
    (byStation?.get(id) ?? []).map((change) => Date.parse(change.validFrom)),
  )
  if (!byStation || !starts.length) return null
  // One after the other: a long history has more values than a call may have arguments.
  const first = starts.reduce((a, b) => Math.min(a, b))
  return { byStation, from: Math.max(from.value, first), to: now.value }
})
const lines = computed(() => {
  if (!range.value) return new Map()
  const { byStation, from: start, to } = range.value
  return new Map(
    routeIds.value
      .map((id) => [id, priceSteps(byStation.get(id) ?? [], start, to)] as const)
      .filter(([, points]) => points.length),
  )
})
/** Cheapest first, like in the list of prices. */
const choices = computed(() =>
  sortByDisplayPrice(stations.value.filter((s) => lines.value.has(s.id))),
)

/** My usual station, the favourites, then those that were the cheapest the longest. */
const standard = computed(() => {
  if (!range.value) return []
  const { byStation, from: start, to } = range.value
  const homeId = homeStation(store.database.entries, today.value)?.station.econtrolId
  const cheapest = [...cheapestDurations(byStation, routeIds.value, start, to)]
    .filter(([, ms]) => ms > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)
  const ids = [...(homeId == null ? [] : [homeId]), ...store.favoriteStationIds, ...cheapest]
  return [...new Set(ids)].filter((id) => lines.value.has(id)).slice(0, MAX_LINES)
})

/**
 * Station → number of its colour, which it keeps while others come and go; the one chosen first stands
 * first. Null = the standard.
 */
const chosen = ref<Map<number, number> | null>(null)
const slots = computed(() => {
  const all = chosen.value ?? new Map(standard.value.map((id, i) => [id, i + 1]))
  return new Map([...all].filter(([id]) => lines.value.has(id)))
})

/** One more than there may be takes the place of the one chosen first. */
function toggle(id: number) {
  const next = new Map(slots.value)
  if (!next.delete(id)) {
    if (next.size >= MAX_LINES) next.delete([...next.keys()][0])
    const used = new Set(next.values())
    const free = Array.from({ length: MAX_LINES }, (_, i) => i + 1).find((slot) => !used.has(slot))
    if (free) next.set(id, free)
  }
  chosen.value = next
}

const shown = computed(() =>
  [...slots.value]
    .sort((a, b) => a[1] - b[1])
    .map(([id, slot]) => ({
      name: names.value.get(id) ?? String(id),
      points: lines.value.get(id)!,
      slot,
    })),
)
</script>

<template>
  <BoxCard :title="t('stats.route')" :subtitle="t('stats.routeHint', { count: MAX_LINES })">
    <template #action>
      <button v-if="chosen" type="button" class="btn btn-ghost" @click="chosen = null">
        {{ t('stats.routeDefault') }}
      </button>
    </template>
    <ChipSelect
      :model-value="frame"
      :options="frames"
      :label="t('stats.routePeriod')"
      @update:model-value="$event && (frame = $event)"
    />
    <LoadState
      :ready="!!history.data"
      :error="failureText(history)"
      :empty="!lines.size"
      @retry="load(true)"
    >
      <template #loading><SkeletonBlock kind="chart" /></template>
      <template #empty>
        <p class="muted small">{{ t('stats.routeEmpty') }}</p>
      </template>
      <BusyArea v-if="shown.length" class="chart" :busy="busy">
        <LineChart
          steps
          :title="t('stats.route')"
          :lines="shown"
          :height="280"
          :format="pricePerLiter"
          :axis-format="exactPrice"
          :time-name="(time) => timestamp(new Date(time).toISOString())"
          :from-zero="false"
          :room="10"
        />
      </BusyArea>
      <p v-else class="muted small none">{{ t('stats.routeNone') }}</p>
      <div class="chip-row" role="group" :aria-label="t('stats.routeStations')">
        <button
          v-for="station in choices"
          :key="station.id"
          type="button"
          class="chip station"
          :aria-pressed="slots.has(station.id)"
          @click="toggle(station.id)"
        >
          <span
            class="dot"
            :style="slots.has(station.id) ? { background: seriesVar(slots.get(station.id)!) } : {}"
          ></span>
          <AppIcon v-if="store.favoriteStationIds.has(station.id)" name="star-filled" :size="13" />
          <span class="ellipsis">{{ names.get(station.id) }}</span>
        </button>
      </div>
    </LoadState>
  </BoxCard>
</template>

<style scoped>
.chart {
  display: flex;
  flex-direction: column;
}

.none {
  padding: var(--space-7) 0;
  text-align: center;
}

/* The colour of the line says more than the accent. */
.station[aria-pressed='true'] {
  border-color: var(--muted);
  background: var(--raised);
  color: var(--text);
}

.dot {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 3px;
  background: var(--track);
}

.station .icon {
  flex: none;
  color: var(--accent-ink);
}
</style>
