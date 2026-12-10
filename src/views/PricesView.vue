<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Clock, LocateFixed, TriangleAlert } from 'lucide-vue-next'
import type { FuelType, StationWithPrice } from '../../server/shared/api.ts'
import { ENERGY } from '../domain/energy'
import { formatClock, formatLiters, formatMoney, formatPriceMilli, formatTimestamp, sinceLabel } from '../domain/format'
import { extraCents } from '../domain/prices'
import {
  nearbyAsStation,
  noonHint,
  sortByDisplayPrice,
  stepPoints,
  viennaDayStart,
} from '../domain/priceHistory'
import { homeStation, usualQuantity } from '../domain/stations'
import type { EnergyType } from '../domain/types'
import { useAppStore } from '../store/app'
import { usePriceStore } from '../store/prices'
import { useAppHistory } from '../navigation/useAppHistory'
import { useNow, useToday } from '../composables/useNow'
import { useNearby } from '../composables/useNearby'
import { DESKTOP, WIDE, useMedia } from '../composables/useMedia'
import { fuelOf } from '../composables/usePriceData'
import { strings } from '../strings'
import PageLayout from '../components/shell/PageLayout.vue'
import ErrorCard from '../components/ui/ErrorCard.vue'
import UiDialog from '../components/ui/UiDialog.vue'
import UiSegmented from '../components/ui/UiSegmented.vue'
import EChart from '../components/charts/EChart.vue'
import { baseTooltip, priceAxis, seriesPrices, timeAxis, useChartColors } from '../components/charts/chartTheme'
import PriceValue from '../components/prices/PriceValue.vue'
import StationPriceRow from '../components/prices/StationPriceRow.vue'
import StationDetails from '../components/prices/StationDetails.vue'
import PriceMap from '../components/prices/PriceMap.vue'

// Prices along the commute (SPEC-v2 9.5): hero, list, map, details, nearby.
// Phones switch "Liste | Karte" (?view=map, replaces the history entry);
// from 1024 px list and map stand side by side, from 1280 px the details get
// their own middle column.
const store = useAppStore()
const prices = usePriceStore()
const history = useAppHistory()
const route = useRoute()
const now = useNow()
const today = useToday()
const desktop = useMedia(DESKTOP)
const wide = useMedia(WIDE)
const colors = useChartColors()
const nearby = useNearby()

// ---- fuel ------------------------------------------------------------------------
// Diesel by default; a switch only when an active car uses another energy type
// that the poller also polls (SPEC-v2 9.5).
const fuel = ref<FuelType>('DIE')
const fuelOptions = computed(() => {
  const polled = prices.poller.data?.fuelTypes ?? ['DIE']
  const used = new Set<EnergyType>(
    store.database.cars.filter((car) => !car.archived).flatMap((car) => car.energyTypes),
  )
  const options = new Map<FuelType, string>([['DIE', ENERGY.diesel.label]])
  for (const type of used) {
    const f = fuelOf(type)
    if (f && polled.includes(f)) options.set(f, ENERGY[type].label)
  }
  return [...options].map(([value, label]) => ({ value, label }))
})
const fuelLabel = computed(
  () => fuelOptions.value.find((option) => option.value === fuel.value)?.label ?? '',
)

// ---- data ------------------------------------------------------------------------
const current = computed(() => prices.currentOf(fuel.value))
const historyFrom = computed(() => viennaDayStart(now.value, 30))
const historyData = computed(() => prices.historyOf(fuel.value).data)

function load(force = false) {
  void prices.loadCurrent(fuel.value, force)
  void prices.ensureHistory(fuel.value, historyFrom.value, force)
}
onMounted(() => {
  load()
  void prices.loadPoller()
})
watch(fuel, () => {
  nearby.reset()
  load()
})

const routeStations = computed(() =>
  sortByDisplayPrice((current.value.data?.stations ?? []).filter((s) => s.onRoute)),
)
const exactOnRoute = computed(() => routeStations.value.filter((s) => s.price.kind === 'exact'))
const cheapest = computed(() => exactOnRoute.value[0] ?? null)
const cheapestIds = computed(() => {
  const best = cheapest.value?.price
  if (!best || best.kind !== 'exact') return []
  return exactOnRoute.value
    .filter((s) => s.price.kind === 'exact' && s.price.priceMilli === best.priceMilli)
    .map((s) => s.id)
})
const asOf = computed(() => current.value.data?.asOf ?? null)
const stale = computed(() => asOf.value !== null && now.value - Date.parse(asOf.value) > 2 * 3600_000)
const priceError = computed(() =>
  current.value.error?.status === 0 ? strings.pricesOffline : strings.pricesLoadError,
)

// ---- home station and savings (7.7, 7.8) -------------------------------------------
const home = computed(() => homeStation(store.database.entries, today.value))
const homeId = computed(() => home.value?.station.econtrolId ?? null)
const homeOnList = computed(() => routeStations.value.find((s) => s.id === homeId.value) ?? null)
const quantity = computed(() =>
  usualQuantity(store.database.entries.filter((e) => e.carId === store.activeCarId)),
)
const savings = computed(() => {
  const best = cheapest.value?.price
  const homePrice = homeOnList.value?.price
  if (!best || best.kind !== 'exact' || !homePrice || homePrice.kind !== 'exact') return null
  const diff = homePrice.priceMilli - best.priceMilli
  if (diff <= 0) return null
  const ct = `${Math.trunc(diff / 10)},${diff % 10}`
  return {
    below: strings.belowHome(ct),
    money:
      quantity.value === null
        ? null
        : strings.savingsAt(
            formatMoney(extraCents([{ diffMilli: diff, quantity: quantity.value }])),
            formatLiters(quantity.value),
          ),
  }
})

const heroChange = computed(() => {
  const price = cheapest.value?.price
  if (!price || price.kind !== 'exact' || !price.validFrom) return null
  const label = sinceLabel(price.validFrom, now.value)
  const when =
    label.kind === 'time'
      ? strings.atClock(label.text)
      : label.kind === 'yesterday'
        ? strings.yesterday
        : strings.onDate(label.text)
  if (price.previousMilli === null || price.previousMilli === price.priceMilli) return strings.priceSince(when)
  return price.previousMilli > price.priceMilli ? strings.priceLowered(when) : strings.priceRaised(when)
})

// ---- hero chart: today as a step line (cheapest solid, home dashed) ---------------
const dayStart = computed(() => viennaDayStart(now.value))
const heroSeries = computed(() => {
  const data = historyData.value
  const top = cheapest.value
  if (!data || !top) return []
  const series: { data: unknown[]; [key: string]: unknown }[] = [
    {
      type: 'line',
      name: top.name,
      data: stepPoints(data.byStation.get(top.id) ?? [], dayStart.value, now.value),
      showSymbol: false,
      connectNulls: false,
      lineStyle: { color: colors.value.accent, width: 2 },
      itemStyle: { color: colors.value.accent },
    },
  ]
  const homeStationRow = homeOnList.value
  if (homeStationRow && homeStationRow.id !== top.id) {
    series.push({
      type: 'line',
      name: homeStationRow.name,
      data: stepPoints(data.byStation.get(homeStationRow.id) ?? [], dayStart.value, now.value),
      showSymbol: false,
      connectNulls: false,
      lineStyle: { color: colors.value.ink2, width: 1.5, type: 'dashed' },
      itemStyle: { color: colors.value.ink2 },
    })
  }
  return series
})
const heroOption = computed(() => ({
  animation: false,
  grid: { left: 44, right: 8, top: 8, bottom: 22 },
  tooltip: {
    ...baseTooltip(colors.value),
    valueFormatter: (value: unknown) => (typeof value === 'number' ? formatPriceMilli(value) : '–'),
  },
  xAxis: timeAxis(colors.value, dayStart.value, now.value, 'clock'),
  yAxis: priceAxis(colors.value, seriesPrices(heroSeries.value), 3),
  series: heroSeries.value,
}))
const heroSummary = computed(() => {
  const top = cheapest.value
  if (!top) return ''
  const homeRow = homeOnList.value
  return homeRow && homeRow.id !== top.id
    ? `${strings.todayChart(top.name)}; ${strings.todayChartHome(homeRow.name)}`
    : strings.todayChart(top.name)
})
const hasHeroChart = computed(() => heroSeries.value.some((s) => s.data.length > 0))

const noonText = computed(() =>
  noonHint(now.value) === 'today' ? strings.noonHintToday : strings.noonHintTomorrow,
)

// ---- nearby ------------------------------------------------------------------------
const liveStations = computed<StationWithPrice[]>(() => {
  const result = nearby.result.value
  if (!result) return []
  return sortByDisplayPrice(result.stations.map((s) => nearbyAsStation(s, result.fetchedAt)))
})
const liveDistance = computed(
  () => new Map((nearby.result.value?.stations ?? []).map((s) => [s.id, s.distanceKm])),
)
const nearbyMessage = computed(() => {
  switch (nearby.status.value) {
    case 'locating':
    case 'loading':
      return strings.locating
    case 'denied':
      return strings.locationDenied
    case 'error':
      return strings.nearbyError
    case 'tooMany':
      return strings.nearbyTooMany
    case 'ok':
      return liveStations.value.length === 0 ? strings.nearbyEmpty : null
    default:
      return null
  }
})

// ---- view and selection ------------------------------------------------------------
const view = computed<'list' | 'map'>(() => (route.query.view === 'map' ? 'map' : 'list'))
const viewModel = computed({
  get: () => view.value,
  set: (value: 'list' | 'map') => {
    void history.openPage(value === 'map' ? '/prices?view=map' : '/prices')
  },
})
const viewOptions = [
  { value: 'list' as const, label: strings.viewList },
  { value: 'map' as const, label: strings.viewMap },
]

const detailsOpen = history.overlayModel('station-details')
const selectedId = ref<number | null>(null)
const selected = computed<{ station: StationWithPrice; live: boolean } | null>(() => {
  if (!detailsOpen.value || selectedId.value === null) return null
  const stored = current.value.data?.stations.find((s) => s.id === selectedId.value)
  if (stored) return { station: stored, live: false }
  const live = liveStations.value.find((s) => s.id === selectedId.value)
  return live ? { station: live, live: true } : null
})

function select(id: number) {
  selectedId.value = id
  detailsOpen.value = true
}

// Phones and 1024-1279 px show the details over the content; from 1280 px
// they are a column of the page.
const detailsAsSheet = computed(() => !desktop.value)
</script>

<template>
  <PageLayout :title="strings.pricesTitle" :subtitle="fuelLabel" fill>
    <!-- Desktop: the tools sit in the page header, so the list keeps the height. -->
    <template v-if="desktop" #actions>
      <UiSegmented
        v-if="fuelOptions.length > 1"
        v-model="fuel"
        :options="fuelOptions"
        :label="strings.fuelToggle"
      />
      <button type="button" class="btn" @click="nearby.locate(fuel)">
        <LocateFixed :size="16" />{{ strings.nearMe }}
      </button>
    </template>

    <div class="prices" :class="{ desktop, 'with-details': wide && selected }">
      <div v-if="!desktop" class="toolbar">
        <UiSegmented
          v-if="fuelOptions.length > 1"
          v-model="fuel"
          :options="fuelOptions"
          :label="strings.fuelToggle"
        />
        <UiSegmented v-model="viewModel" :options="viewOptions" :label="strings.viewToggle" />
        <button type="button" class="btn" @click="nearby.locate(fuel)">
          <LocateFixed :size="16" />{{ strings.nearMe }}
        </button>
      </div>

      <div v-if="desktop || view === 'list'" class="list-col">
        <ErrorCard
          v-if="current.status === 'error' && !current.data"
          :message="priceError"
          @retry="load(true)"
        />
        <template v-else-if="!current.data">
          <div class="card"><div class="skeleton" style="height: 180px" /></div>
          <div class="card"><div class="skeleton" style="height: 320px" /></div>
        </template>
        <template v-else>
          <p v-if="stale && asOf" class="card warn-card">
            <TriangleAlert :size="18" />{{ strings.staleWarning(formatTimestamp(asOf)) }}
          </p>
          <p v-if="routeStations.length === 0" class="card hint">{{ strings.noRouteStations }}</p>
          <p v-else-if="!asOf" class="card hint">{{ strings.noPriceData }}</p>

          <section v-if="cheapest" class="card hero">
            <p class="hero-label">{{ strings.cheapestNow }}</p>
            <div class="hero-main">
              <div class="hero-text">
                <h2 class="hero-name">{{ cheapest.name }}</h2>
                <p class="muted">{{ [cheapest.address, cheapest.city].filter(Boolean).join(', ') }}</p>
                <p v-if="heroChange" class="hint">{{ heroChange }}</p>
              </div>
              <PriceValue :price="cheapest.price" large accent />
            </div>
            <EChart v-if="hasHeroChart" :option="heroOption" :summary="heroSummary" :height="desktop ? 120 : 150" />
            <p v-if="savings" class="hero-savings">
              <span class="good">{{ savings.below }}</span>
              <template v-if="savings.money"> · {{ savings.money }}</template>
            </p>
          </section>
          <p v-else-if="routeStations.length > 0 && asOf" class="card hint">{{ strings.noExactPrice }}</p>

          <p v-if="asOf" class="noon hint"><Clock :size="14" />{{ noonText }}</p>

          <section v-if="nearbyMessage || liveStations.length > 0" class="card list-card nearby-card">
            <h2 class="card-title">{{ strings.sectionNearby }}</h2>
            <p v-if="nearbyMessage" class="hint">{{ nearbyMessage }}</p>
            <div class="rows">
              <StationPriceRow
                v-for="station in liveStations"
                :key="`live-${station.id}`"
                :station="station"
                :now="now"
                live
                :distance-km="liveDistance.get(station.id) ?? null"
                :selected="selected?.station.id === station.id"
                clickable
                @select="select(station.id)"
              />
            </div>
          </section>

          <section v-if="routeStations.length > 0" class="card list-card route-card">
            <h2 class="card-title">{{ strings.allRouteStations }}</h2>
            <div class="rows">
              <StationPriceRow
                v-for="station in routeStations"
                :key="station.id"
                :station="station"
                :now="now"
                :home="station.id === homeId"
                :selected="selected?.station.id === station.id"
                clickable
                @select="select(station.id)"
              />
            </div>
          </section>

          <p v-if="asOf" class="hint footer">{{ strings.sourceFooter(formatClock(asOf)) }}</p>
        </template>
      </div>

      <aside v-if="wide && selected" class="details-col card" :aria-label="strings.stationDetails">
        <StationDetails
          :station="selected.station"
          :live="selected.live"
          :now="now"
          :changes="historyData?.byStation.get(selected.station.id) ?? []"
          :history-from="historyFrom"
        />
      </aside>

      <div v-if="desktop || view === 'map'" class="map-col">
        <PriceMap
          :stations="routeStations"
          :live="liveStations"
          :cheapest-ids="cheapestIds"
          :selected-id="selected?.station.id ?? null"
          @select="select"
        />
        <div v-if="desktop && !wide && selected" class="map-panel card">
          <StationDetails
            :station="selected.station"
            :live="selected.live"
            :now="now"
            :changes="historyData?.byStation.get(selected.station.id) ?? []"
            :history-from="historyFrom"
          />
        </div>
      </div>
    </div>
  </PageLayout>

  <UiDialog
    v-if="detailsAsSheet"
    :open="detailsOpen && selected !== null"
    sheet
    :title="strings.stationDetails"
    @update:open="detailsOpen = $event"
  >
    <StationDetails
      v-if="selected"
      :station="selected.station"
      :live="selected.live"
      :now="now"
      :changes="historyData?.byStation.get(selected.station.id) ?? []"
      :history-from="historyFrom"
    />
  </UiDialog>
</template>

<style scoped>
.prices {
  display: flex;
  flex-direction: column;
  gap: var(--card-gap);
  padding: 12px var(--page-pad) 32px;
  min-width: 0;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.list-col {
  display: flex;
  flex-direction: column;
  gap: var(--card-gap);
  min-width: 0;
}

.map-col {
  position: relative;
  height: calc(100dvh - var(--header-height) - 120px);
  min-height: 360px;
}

.card-title {
  margin-bottom: 4px;
}

.warn-card {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--warn);
}

.hero {
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-radius: var(--radius-sheet);
}

.hero-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--accent-text);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.hero-main {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px 16px;
}

.hero-text {
  min-width: 0;
}

.hero-name {
  font-size: 20px;
  overflow-wrap: anywhere;
}

.hero-savings {
  font-size: 13px;
}

.noon {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ink-2);
}

.footer {
  padding-bottom: 8px;
}

/* From 1024 px: list | map, from 1280 px with details: list | details | map. */
.prices.desktop {
  display: grid;
  grid-template-columns: minmax(340px, 420px) minmax(0, 1fr);
  align-items: start;
  padding-top: 0;
}

.prices.desktop.with-details {
  grid-template-columns: minmax(320px, 400px) minmax(300px, 360px) minmax(0, 1fr);
}

.prices.desktop .map-col {
  position: sticky;
  top: 16px;
  height: calc(100dvh - 140px);
}

.details-col {
  position: sticky;
  top: 16px;
  max-height: calc(100dvh - 140px);
  overflow-y: auto;
}

/*
 * Desktop with enough height (Julian, 10.12.2026): the page fills the window and
 * does not scroll. Map and details take the full height; in the list column only
 * the station lists scroll, hero and hints stay. Should the fixed parts ever be
 * higher than the column, the column itself scrolls. Lower windows keep the
 * scrolling page above.
 */
@media (min-width: 1024px) and (min-height: 700px) {
  .prices.desktop {
    flex: 1 1 auto;
    min-height: 0;
    grid-template-rows: minmax(0, 1fr);
    align-items: stretch;
    padding-bottom: 24px;
  }

  .prices.desktop .list-col {
    min-height: 0;
    overflow-y: auto;
  }

  .prices.desktop .list-card {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .prices.desktop .list-card .card-title {
    flex: none;
  }

  /* The row hover reaches 10 px past the text: room for it inside the scroll area. */
  .prices.desktop .list-card .rows {
    flex: 1 1 auto;
    min-height: 0;
    margin: 0 -10px;
    padding: 0 10px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .prices.desktop .route-card {
    min-height: 160px;
  }

  .prices.desktop .nearby-card {
    max-height: 45%;
  }

  .prices.desktop .map-col,
  .prices.desktop .details-col {
    position: static;
    height: auto;
    max-height: none;
    min-height: 0;
  }
}

.map-panel {
  position: absolute;
  top: 12px;
  right: 12px;
  bottom: 12px;
  width: min(360px, calc(100% - 24px));
  overflow-y: auto;
  z-index: 500;
  box-shadow: var(--shadow);
}
</style>
