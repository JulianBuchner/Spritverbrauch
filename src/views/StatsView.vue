<script setup lang="ts">
/** Statistics of the car (SPEC-v2 9.6): one value over time, where I fuel, paid and best price, prices. */
import { computed, ref } from 'vue'
import BarChart from '@/components/charts/BarChart.vue'
import LineChart, { type Point } from '@/components/charts/LineChart.vue'
import FilterBar from '@/components/filter/FilterBar.vue'
import PeriodFilter from '@/components/filter/PeriodFilter.vue'
import RoutePrices from '@/components/stats/RoutePrices.vue'
import BoxCard from '@/components/ui/BoxCard.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadState from '@/components/ui/LoadState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'
import { useToday } from '@/composables/useNow'
import { useQueryFilter } from '@/composables/useQueryFilter'
import { fuelOf, useEntryBestDiffs } from '@/data/usePriceData'
import {
  entriesSince,
  GRAPH_METRICS,
  graphPoints,
  periodStart,
  type GraphMetric,
  type StatPeriod,
} from '@/domain/graph'
import { extraCents } from '@/domain/prices'
import { stationUsage } from '@/domain/stations'
import { t, tn } from '@/i18n'
import { formatNumber } from '@/i18n/format'
import { ctDiff, day, km, liters, lPer100, money, moneyPer100, moneyPerLiter } from '@/lib/format'
import { toDay } from '@/lib/days'
import type { Period } from '@/lib/period'
import { useAppStore } from '@/stores/app'
import { failureText, usePriceStore } from '@/stores/prices'

const store = useAppStore()
const prices = usePriceStore()
const today = useToday()

/* ---- Period of the page ---- */

const PERIODS = ['months12', 'thisYear', 'all'] as const
/** What the domain calls them (SPEC-v2 9.6). */
const STAT_PERIOD: Partial<Record<Period, StatPeriod>> = {
  ...{ months12: '12m', thisYear: 'year', all: 'all' },
}
const { values, changed, reset } = useQueryFilter({ period: 'months12' })
const period = computed({
  get: (): Period =>
    (PERIODS as readonly string[]).includes(values.period) ? (values.period as Period) : 'months12',
  set: (next) => (values.period = next),
})
const entries = computed(() =>
  entriesSince(store.activeEntries, periodStart(STAT_PERIOD[period.value]!, today.value)),
)

/* ---- One value over time ---- */

/** `room`: least space around values that never come near 0, in their own unit. */
const METRICS: Record<GraphMetric, { format: (value: number) => string; room?: number }> = {
  tripKm: { format: km },
  liters: { format: liters },
  cost: { format: money },
  consumption: { format: lPer100, room: 0.2 },
  costPer100Km: { format: moneyPer100, room: 20 },
  costPerLiter: { format: moneyPerLiter, room: 1 },
}
const metric = computed({
  get: () => store.graphMetric,
  set: (value) => store.setGraphMetric(value),
})
const points = computed(() =>
  graphPoints(entries.value, metric.value).map(({ dateMs, value }): Point => [dateMs, value]),
)
const known = computed(() => points.value.filter(([, value]) => value !== null).length)

/* ---- Where I fuel ---- */

const MOST = 10
const measure = ref<'count' | 'quantity'>('count')
const usage = computed(() => stationUsage(entries.value))
const ranking = computed(() => {
  const rows = usage.value.stations
    .map(({ name, count, quantity }) => ({
      name,
      value: measure.value === 'count' ? count : quantity,
    }))
    .sort((a, b) => b.value - a.value)
  const rest = rows.slice(MOST).reduce((sum, row) => sum + row.value, 0)
  return [
    ...rows.slice(0, MOST).map((row) => ({ ...row, color: undefined })),
    // Grey, it is no station.
    ...(rest ? [{ name: t('stats.others'), value: rest, color: null }] : []),
  ]
})

/* ---- Paid and best price ---- */

const fuel = computed(
  () => (store.activeCar ? fuelOf(store.activeCar.energyTypes[0]) : null) ?? 'DIE',
)
const history = computed(() => prices.historyOf(fuel.value))
const diffs = useEntryBestDiffs(entries)
const compared = computed(() =>
  entries.value
    .flatMap((entry) => {
      const diff = diffs.value.get(entry.id)
      return diff == null ? [] : [{ entry, diff }]
    })
    .sort((a, b) =>
      `${a.entry.date}${a.entry.time}`.localeCompare(`${b.entry.date}${b.entry.time}`),
    ),
)
const extra = computed(() =>
  extraCents(
    compared.value.map(({ entry, diff }) => ({ diffMilli: diff, quantity: entry.quantity })),
  ),
)
</script>

<template>
  <div class="page stats">
    <PageHeader :title="t('nav.stats')" :subtitle="store.activeCar?.name" />

    <EmptyState
      v-if="!store.activeCar"
      icon="car"
      :title="t('cars.none')"
      :text="t('cars.noneText')"
    >
      <RouterLink class="btn btn-primary" to="/einstellungen">
        {{ t('settings.title') }}
      </RouterLink>
    </EmptyState>

    <template v-else>
      <FilterBar :changed="changed" @reset="reset">
        <PeriodFilter v-model:period="period" :periods="PERIODS" />
      </FilterBar>

      <div class="boxes">
        <BoxCard class="is-wide" :title="t('stats.history')">
          <template #action>
            <select v-model="metric" class="select metric" :aria-label="t('stats.metric')">
              <option v-for="value in GRAPH_METRICS" :key="value" :value="value">
                {{ t(`metric.${value}`) }}
              </option>
            </select>
          </template>
          <p v-if="known < 2" class="muted small">{{ t('stats.tooFew') }}</p>
          <LineChart
            v-else
            :title="t(`metric.${metric}`)"
            :lines="[{ name: t(`metric.${metric}`), points }]"
            :height="260"
            :format="METRICS[metric].format"
            :time-name="(time) => day(toDay(new Date(time)), today)"
            :from-zero="METRICS[metric].room === undefined"
            :room="METRICS[metric].room"
          />
        </BoxCard>

        <BoxCard :title="t('stats.stations')">
          <template v-if="ranking.length" #action>
            <SegmentedControl
              v-model="measure"
              size="sm"
              :label="t('stats.measure')"
              :options="[
                { value: 'count', label: t('stats.byCount') },
                { value: 'quantity', label: t('stats.byQuantity') },
              ]"
            />
          </template>
          <p v-if="!ranking.length" class="muted small">{{ t('stats.noStations') }}</p>
          <BarChart
            v-else
            kind="rows"
            :title="t('stats.stations')"
            :labels="ranking.map(({ name }) => name)"
            :series="[{ name: t('stats.stations'), values: ranking.map(({ value }) => value) }]"
            :colors="ranking.map(({ color }) => color)"
            :format="measure === 'count' ? (value) => formatNumber(value) : liters"
          />
          <p v-if="usage.withoutStation" class="muted small">
            {{ tn('stats.noStation', usage.withoutStation) }}
          </p>
        </BoxCard>

        <BoxCard
          :title="t('stats.vsBest')"
          :subtitle="compared.length ? t('stats.vsBestHint', { value: money(extra) }) : undefined"
        >
          <LoadState
            :ready="!!history.data"
            :error="failureText(history)"
            :empty="!compared.length"
            @retry="prices.ensureHistory(fuel, 0, true)"
          >
            <template #loading><SkeletonBlock kind="chart" /></template>
            <template #empty>
              <p class="muted small">{{ t('stats.vsBestEmpty') }}</p>
            </template>
            <BarChart
              :title="t('stats.vsBest')"
              :labels="compared.map(({ entry }) => day(entry.date, entry.date))"
              :long-labels="compared.map(({ entry }) => `${day(entry.date, today)}, ${entry.time}`)"
              :series="[{ name: t('stats.vsBest'), values: compared.map(({ diff }) => diff / 10) }]"
              :sides="{
                above: { name: t('stats.above'), kind: 'bad' },
                below: { name: t('stats.below'), kind: 'good' },
              }"
              :format="(ct) => ctDiff(Math.round(ct * 10))"
              :axis-format="(ct) => `${formatNumber(ct, ct % 1 ? 1 : 0)} ct`"
            />
          </LoadState>
        </BoxCard>

        <RoutePrices class="is-wide" :fuel="fuel" />
      </div>
    </template>
  </div>
</template>

<style scoped>
.stats {
  gap: var(--space-4);
}

/* Two rows, both full at every width: 2 | 1 1 | 2, then 2 1 | 1 2, then halves, then one row of six. */
.boxes {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}

.metric {
  width: auto;
  max-width: 100%;
}

/* With the mouse as large as the other controls in the head of a box. */
@media (min-width: 1024px) {
  .metric {
    min-height: var(--chip-h);
    font-size: var(--fs-md);
  }
}

@media (min-width: 1024px) {
  .boxes {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .is-wide {
    grid-column: span 2;
  }
}

@media (min-width: 1360px) {
  .boxes {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (min-width: 2000px) {
  .boxes {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .is-wide {
    grid-column: auto;
  }
}

@media (min-width: 3000px) {
  .boxes {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .is-wide {
    grid-column: span 2;
  }
}
</style>
