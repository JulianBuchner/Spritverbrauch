<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FuelType } from '../../server/shared/api.ts'
import { viennaToInstant } from '../../server/shared/time.ts'
import {
  entriesSince,
  GRAPH_METRICS,
  graphPoints,
  periodStart,
  PRICE_FRAMES,
  priceFrameStart,
  STAT_PERIODS,
} from '../domain/graph'
import type { GraphMetric, PriceFrame, StatPeriod } from '../domain/graph'
import {
  formatCentsPer100,
  formatCentsPerLiter,
  formatCtDiff,
  formatEntryDate,
  formatKm,
  formatLiters,
  formatLPer100,
  formatMoney,
  formatPriceMilli,
} from '../domain/format'
import { extraCents } from '../domain/prices'
import { cheapestDurations, sortByDisplayPrice, stepPoints } from '../domain/priceHistory'
import { distinctStationLabels, homeStation, stationUsage } from '../domain/stations'
import { useAppStore } from '../store/app'
import { usePriceStore } from '../store/prices'
import { useNow, useToday } from '../composables/useNow'
import { fuelOf, routeIdsOf, useEntryBestDiffs } from '../composables/usePriceData'
import { strings } from '../strings'
import PageLayout from '../components/shell/PageLayout.vue'
import UiSegmented from '../components/ui/UiSegmented.vue'
import EChart from '../components/charts/EChart.vue'
import ErrorCard from '../components/ui/ErrorCard.vue'
import { Star } from 'lucide-vue-next'
import {
  baseTooltip,
  CHART_FONT,
  CHART_MONO,
  priceAxis,
  SERIES_DASH,
  SERIES_SLOTS,
  seriesDashed,
  seriesPrices,
  timeAxis,
  useChartColors,
} from '../components/charts/chartTheme'

// Statistics (SPEC-v2 9.6) for the active car: history of the six v1
// metrics, where I fuel, commute prices, paid vs. best price.
const store = useAppStore()
const prices = usePriceStore()
const colors = useChartColors()
const today = useToday()
const now = useNow()

const period = ref<StatPeriod>('12m')
const periodLabels: Record<StatPeriod, string> = {
  '12m': strings.period12m,
  year: strings.periodYear,
  all: strings.periodAll,
}
const fromDate = computed(() => periodStart(period.value, today.value))

const carEntries = computed(() =>
  store.database.entries.filter((entry) => entry.carId === store.activeCarId),
)
const entries = computed(() => entriesSince(carEntries.value, fromDate.value))

// ---- 1. history of a metric (v1 9.4 rules, gaps instead of zeros) --------------------
const METRIC_CONFIG: Record<GraphMetric, { title: string; unit: string; format: (v: number | null) => string }> = {
  tripKm: { title: strings.metricTripKm, unit: 'km', format: formatKm },
  liters: { title: strings.metricLiters, unit: 'l', format: formatLiters },
  cost: { title: strings.metricCost, unit: '€', format: formatMoney },
  consumption: { title: strings.metricConsumption, unit: 'l/100km', format: formatLPer100 },
  costPer100Km: { title: strings.metricCostPer100Km, unit: '€/100km', format: formatCentsPer100 },
  costPerLiter: { title: strings.metricCostPerLiter, unit: '€/l', format: formatCentsPerLiter },
}
const metric = computed({
  get: () => store.graphMetric,
  set: (value: GraphMetric) => store.setGraphMetric(value),
})
const metricOptions = GRAPH_METRICS.map((value) => ({ value, label: METRIC_CONFIG[value].title }))
const points = computed(() => graphPoints(entries.value, metric.value))
const plotted = computed(() => points.value.filter((p) => p.value !== null))
const historyOption = computed(() => {
  const config = METRIC_CONFIG[metric.value]
  const c = colors.value
  return {
    animation: false,
    grid: { left: 56, right: 12, top: 12, bottom: 28 },
    tooltip: {
      ...baseTooltip(c),
      valueFormatter: (value: unknown) =>
        typeof value === 'number' ? `${config.format(value)}${config.unit}` : '–',
    },
    xAxis: timeAxis(c),
    yAxis: {
      type: 'value',
      scale: true,
      axisLabel: {
        color: c.ink3,
        fontFamily: CHART_MONO,
        fontSize: 11,
        formatter: (value: number) => config.format(value),
      },
      splitLine: { lineStyle: { color: c.border } },
    },
    series: [
      {
        type: 'line',
        name: config.title,
        data: points.value.map((p) => [p.dateMs, p.value]),
        connectNulls: false,
        showSymbol: points.value.length <= 40,
        symbolSize: 5,
        lineStyle: { color: c.accent, width: 2 },
        itemStyle: { color: c.accent },
      },
    ],
  }
})
const historySummary = computed(() => {
  const values = plotted.value.map((p) => p.value as number)
  if (values.length === 0) return strings.summaryEmpty
  const config = METRIC_CONFIG[metric.value]
  return strings.summaryHistory(
    config.title,
    values.length,
    `${config.format(Math.min(...values))}${config.unit}`,
    `${config.format(Math.max(...values))}${config.unit}`,
  )
})

// ---- 2. where I fuel ----------------------------------------------------------------
const measure = ref<'count' | 'quantity'>('count')
const measureOptions = [
  { value: 'count' as const, label: strings.stationsByCount },
  { value: 'quantity' as const, label: strings.stationsByQuantity },
]
const usage = computed(() => stationUsage(entries.value))
const usageRows = computed(() =>
  [...usage.value.stations].sort((a, b) =>
    measure.value === 'count' ? b.count - a.count || b.quantity - a.quantity : b.quantity - a.quantity,
  ),
)
const stationsOption = computed(() => {
  const c = colors.value
  const rows = [...usageRows.value].reverse()
  return {
    animation: false,
    grid: { left: 8, right: 48, top: 4, bottom: 4, containLabel: true },
    tooltip: { ...baseTooltip(c), axisPointer: { type: 'shadow' } },
    xAxis: { type: 'value', show: false },
    yAxis: {
      type: 'category',
      data: rows.map((r) => r.name),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: c.ink2, fontFamily: CHART_FONT, fontSize: 12, width: 140, overflow: 'truncate' },
    },
    series: [
      {
        type: 'bar',
        data: rows.map((r) => (measure.value === 'count' ? r.count : r.quantity)),
        barMaxWidth: 18,
        itemStyle: { color: c.accent, borderRadius: [0, 4, 4, 0] },
        label: {
          show: true,
          position: 'right',
          color: c.ink2,
          fontFamily: CHART_MONO,
          fontSize: 11,
          formatter: (p: { value: number }) =>
            measure.value === 'count' ? String(p.value) : `${formatLiters(p.value)}l`,
        },
      },
    ],
  }
})
const stationsSummary = computed(() =>
  usageRows.value.length === 0
    ? strings.summaryEmpty
    : strings.summaryStations(
        usageRows.value
          .map((r) => `${r.name} ${r.count}× (${formatLiters(r.quantity)}l)`)
          .join(', '),
      ),
)

// ---- 3. price history at the commute ------------------------------------------------
// Own time frame and station choice (Julian, 10.12.2026; extends SPEC-v2 9.6): chips for
// the frame, chips for the stations instead of the legend. At most six lines: more are
// not told apart reliably (palette check over all pairs, see --series-* in tokens.css).
const fuel = computed<FuelType>(
  () => (store.activeCar ? fuelOf(store.activeCar.energyTypes[0]) : null) ?? 'DIE',
)
const priceFrame = ref<PriceFrame>('7d')
const priceFrameLabels: Record<PriceFrame, string> = {
  today: strings.priceFrameToday,
  '7d': strings.priceFrame7d,
  '30d': strings.priceFrame30d,
  '12m': strings.period12m,
  all: strings.periodAll,
}
// Depends on the day only, so the history is not fetched again every minute.
const priceFrom = computed(() => {
  const start = priceFrameStart(priceFrame.value, today.value)
  if (start === null) return 0
  const [y, m, d] = start.split('-').map(Number)
  return viennaToInstant(y, m, d, 0, 0)
})
function loadPrices(force = false) {
  void prices.loadCurrent(fuel.value, force)
  void prices.ensureHistory(fuel.value, priceFrom.value, force)
}
watch([fuel, priceFrom], () => loadPrices(), { immediate: true })
const priceHistory = computed(() => prices.historyOf(fuel.value).data)
// Charts 3 and 4 need the price history; without it an empty-state text would mislead.
const priceError = computed(() => {
  const history = prices.historyOf(fuel.value)
  if (history.status !== 'error' || history.data) return null
  return history.error?.status === 0 ? strings.pricesOffline : strings.pricesLoadError
})
const routeIds = computed(() => routeIdsOf(fuel.value))
const currentStations = computed(() => prices.currentOf(fuel.value).data?.stations ?? [])
const stationLabels = computed(() => distinctStationLabels(currentStations.value))
const priceRange = computed(() => {
  const data = priceHistory.value
  if (!data) return null
  let first = Infinity
  for (const id of routeIds.value) {
    for (const change of data.byStation.get(id) ?? []) first = Math.min(first, Date.parse(change.validFrom))
  }
  if (first === Infinity) return null
  return { from: Math.max(priceFrom.value, first), to: now.value }
})
// Every commute station with prices in the frame, as step lines.
const priceSeries = computed(() => {
  const range = priceRange.value
  const data = priceHistory.value
  if (!range || !data) return []
  return routeIds.value
    .map((id) => ({
      id,
      name: stationLabels.value.get(id) ?? `#${id}`,
      data: stepPoints(data.byStation.get(id) ?? [], range.from, range.to),
    }))
    .filter((s) => s.data.length > 0)
})
const available = computed(() => new Set(priceSeries.value.map((s) => s.id)))
// Chips in the order of the price list (cheapest first).
const chipStations = computed(() =>
  sortByDisplayPrice(currentStations.value.filter((s) => available.value.has(s.id))).map((s) => ({
    id: s.id,
    label: stationLabels.value.get(s.id) ?? s.name,
    favorite: store.favoriteStationIds.has(s.id),
  })),
)

const homeId = computed(() => homeStation(store.database.entries, today.value)?.station.econtrolId ?? null)
// Default: home station, favourites, then the three that were the cheapest the longest.
const defaultSelected = computed<number[]>(() => {
  const range = priceRange.value
  const data = priceHistory.value
  if (!range || !data) return []
  const durations = cheapestDurations(data.byStation, routeIds.value, range.from, range.to)
  const cheapest = [...durations]
    .filter(([, ms]) => ms > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => id)
  const ordered = [
    ...(homeId.value !== null ? [homeId.value] : []),
    ...(store.database.settings.favoriteStationIds ?? []),
    ...cheapest,
  ]
  return [...new Set(ordered)].filter((id) => available.value.has(id)).slice(0, SERIES_SLOTS)
})
// Station id -> colour slot. A station keeps its colour while it is chosen; null = default.
const chosenSlots = ref<Map<number, number> | null>(null)
const slots = computed(() => {
  const source = chosenSlots.value ?? new Map(defaultSelected.value.map((id, slot) => [id, slot]))
  return new Map([...source].filter(([id]) => available.value.has(id)))
})
const linesFull = computed(() => slots.value.size >= SERIES_SLOTS)
function toggleStation(id: number) {
  const next = new Map(slots.value)
  if (next.has(id)) {
    next.delete(id)
  } else {
    if (next.size >= SERIES_SLOTS) return
    const used = new Set(next.values())
    let slot = 0
    while (used.has(slot)) slot++
    next.set(id, slot)
  }
  chosenSlots.value = next
}
function chipStroke(id: number): string | undefined {
  const slot = slots.value.get(id)
  return slot === undefined ? undefined : colors.value.series[slot]
}
function chipDash(id: number): string | undefined {
  const slot = slots.value.get(id)
  return slot !== undefined && seriesDashed(slot) ? '4 3' : undefined
}

const shownSeries = computed(() =>
  priceSeries.value
    .filter((s) => slots.value.has(s.id))
    .sort((a, b) => (slots.value.get(a.id) ?? 0) - (slots.value.get(b.id) ?? 0)),
)
const priceOption = computed(() => {
  const c = colors.value
  const range = priceRange.value
  return {
    animation: false,
    grid: { left: 48, right: 12, top: 12, bottom: 28 },
    tooltip: {
      ...baseTooltip(c),
      valueFormatter: (value: unknown) => (typeof value === 'number' ? formatPriceMilli(value) : '–'),
    },
    xAxis: timeAxis(c, range?.from, range?.to, priceFrame.value === 'today' ? 'clock' : undefined),
    yAxis: priceAxis(c, seriesPrices(shownSeries.value)),
    series: shownSeries.value.map((s) => {
      const slot = slots.value.get(s.id) ?? 0
      const color = c.series[slot]
      return {
        type: 'line',
        name: s.name,
        data: s.data,
        showSymbol: false,
        connectNulls: false,
        lineStyle: { color, width: 2, type: seriesDashed(slot) ? SERIES_DASH : 'solid' },
        itemStyle: { color },
      }
    }),
  }
})
const priceSummary = computed(() => {
  const names = shownSeries.value.map((s) => s.name)
  return names.length === 0
    ? strings.summaryEmpty
    : `${priceFrameLabels[priceFrame.value]}: ${strings.summaryRoutePrices(names.join(', '))}`
})

// ---- 4. paid vs. best price ---------------------------------------------------------
const diffs = useEntryBestDiffs(entries)
const compared = computed(() =>
  [...entries.value]
    .filter((entry) => diffs.value.get(entry.id) != null)
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
    .map((entry) => ({ entry, diff: diffs.value.get(entry.id) as number })),
)
const extra = computed(() =>
  extraCents(compared.value.map(({ entry, diff }) => ({ diffMilli: diff, quantity: entry.quantity }))),
)
const vsBestOption = computed(() => {
  const c = colors.value
  return {
    animation: false,
    grid: { left: 52, right: 12, top: 12, bottom: 28 },
    tooltip: {
      ...baseTooltip(c),
      axisPointer: { type: 'shadow' },
      valueFormatter: (value: unknown) => (typeof value === 'number' ? formatCtDiff(Math.round(value * 10)) : '–'),
    },
    xAxis: {
      type: 'category',
      data: compared.value.map(({ entry }) => `${formatEntryDate(entry.date, today.value)} ${entry.time ?? ''}`),
      axisLine: { lineStyle: { color: c.border } },
      axisTick: { show: false },
      axisLabel: { color: c.ink3, fontFamily: CHART_MONO, fontSize: 11, hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: c.ink3, fontFamily: CHART_MONO, fontSize: 11, formatter: (v: number) => `${v} ct` },
      splitLine: { lineStyle: { color: c.border } },
    },
    series: [
      {
        type: 'bar',
        // Tenths of a cent -> cent for the axis.
        data: compared.value.map(({ diff }) => ({
          value: diff / 10,
          itemStyle: { color: diff > 0 ? c.warn : c.good, borderRadius: 3 },
        })),
        barMaxWidth: 22,
      },
    ],
  }
})
const vsBestSummary = computed(() =>
  strings.summaryVsBest(
    compared.value.length,
    compared.value.filter(({ diff }) => diff > 0).length,
    formatMoney(extra.value),
  ),
)
</script>

<template>
  <PageLayout :title="strings.statsTitle" :subtitle="store.activeCar?.name ?? null">
    <div class="page-body">
      <div class="chips" role="group" :aria-label="strings.period">
        <button
          v-for="value in STAT_PERIODS"
          :key="value"
          type="button"
          class="chip"
          :aria-pressed="period === value"
          @click="period = value"
        >
          {{ periodLabels[value] }}
        </button>
      </div>

      <p v-if="!store.activeCar" class="card hint">{{ strings.emptyNoCarsHint }}</p>
      <div v-else class="grid-2">
        <section class="card chart-card span-2">
          <div class="card-head">
            <h2>{{ strings.chartHistory }}</h2>
            <label class="metric-select">
              <span class="visually-hidden">{{ strings.metric }}</span>
              <select v-model="metric" class="input">
                <option v-for="option in metricOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </label>
          </div>
          <p v-if="plotted.length < 2" class="hint">{{ strings.graphEmptyHint }}</p>
          <EChart v-else :option="historyOption" :summary="historySummary" :height="260" />
        </section>

        <!-- Full width like the price history below, so neither stands alone in half a row. -->
        <section class="card chart-card span-2">
          <div class="card-head">
            <h2>{{ strings.chartStations }}</h2>
            <UiSegmented v-model="measure" :options="measureOptions" :label="strings.measure" />
          </div>
          <p v-if="usageRows.length === 0" class="hint">{{ strings.stationsEmpty }}</p>
          <EChart
            v-else
            :option="stationsOption"
            :summary="stationsSummary"
            :height="Math.max(120, usageRows.length * 30 + 16)"
          />
          <p v-if="usage.withoutStation > 0" class="hint">{{ strings.withoutStation(usage.withoutStation) }}</p>
        </section>

        <section class="card chart-card span-2">
          <div class="card-head">
            <h2>{{ strings.chartRoutePrices }}</h2>
            <div class="chips" role="group" :aria-label="strings.priceFrame">
              <button
                v-for="value in PRICE_FRAMES"
                :key="value"
                type="button"
                class="chip"
                :aria-pressed="priceFrame === value"
                @click="priceFrame = value"
              >
                {{ priceFrameLabels[value] }}
              </button>
            </div>
          </div>
          <ErrorCard v-if="priceError" :message="priceError" @retry="loadPrices(true)" />
          <p v-else-if="priceSeries.length === 0" class="hint">{{ strings.routePricesEmpty }}</p>
          <template v-else>
            <p class="hint">{{ strings.routePricesHint }}</p>
            <EChart v-if="shownSeries.length > 0" :option="priceOption" :summary="priceSummary" :height="320" />
            <p v-else class="hint none-chosen">{{ strings.routePricesNoneChosen }}</p>
            <div class="station-chips" role="group" :aria-label="strings.routePricesStations">
              <button
                v-for="station in chipStations"
                :key="station.id"
                type="button"
                class="chip station-chip"
                :aria-pressed="slots.has(station.id)"
                :disabled="!slots.has(station.id) && linesFull"
                @click="toggleStation(station.id)"
              >
                <svg class="line-sample" width="18" height="8" viewBox="0 0 18 8" aria-hidden="true">
                  <line
                    x1="2"
                    y1="4"
                    x2="16"
                    y2="4"
                    :stroke="chipStroke(station.id) ?? 'currentColor'"
                    :stroke-dasharray="chipDash(station.id)"
                    stroke-width="2.5"
                    stroke-linecap="round"
                  />
                </svg>
                <Star v-if="station.favorite" class="fav" :size="12" fill="currentColor" :aria-label="strings.favorite" role="img" />
                {{ station.label }}
              </button>
            </div>
            <div class="station-actions">
              <button type="button" class="btn btn-ghost" @click="chosenSlots = null">{{ strings.routePricesDefault }}</button>
              <button type="button" class="btn btn-ghost" @click="chosenSlots = new Map()">{{ strings.routePricesNone }}</button>
              <span v-if="linesFull" class="hint">{{ strings.routePricesMax(SERIES_SLOTS) }}</span>
            </div>
          </template>
        </section>
        <section class="card chart-card span-2">
          <div class="card-head">
            <h2>{{ strings.chartVsBest }}</h2>
          </div>
          <ErrorCard v-if="priceError" :message="priceError" @retry="loadPrices(true)" />
          <p v-else-if="compared.length === 0" class="hint">{{ strings.vsBestEmpty }}</p>
          <template v-else>
            <p class="extra num">{{ strings.extraCost(formatMoney(extra)) }}</p>
            <EChart :option="vsBestOption" :summary="vsBestSummary" :height="220" />
          </template>
        </section>

      </div>
    </div>
  </PageLayout>
</template>

<style scoped>
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chart-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

@media (min-width: 1024px) {
  .span-2 {
    grid-column: 1 / -1;
  }
}

.metric-select .input {
  min-height: 36px;
  padding-right: 8px;
}

.extra {
  font-weight: 600;
}

.station-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.station-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: normal;
  text-align: left;
}

/* Not chosen: grey sample; chosen chips draw it in the station's colour. */
.line-sample {
  flex: none;
  color: var(--border-strong);
}

.station-chip:disabled {
  opacity: 0.45;
  cursor: default;
}

.fav {
  flex: none;
  color: var(--favorite);
}

.station-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

.none-chosen {
  padding: 24px 0;
  text-align: center;
}
</style>
