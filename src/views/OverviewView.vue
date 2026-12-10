<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { Clock } from 'lucide-vue-next'
import { carAverages, carSums, entryMetrics, sortEntriesForDisplay } from '../domain/stats'
import {
  formatCentsPerLiter,
  formatClock,
  formatEntryDate,
  formatLiters,
  formatLPer100,
  formatMoney,
} from '../domain/format'
import { ENERGY } from '../domain/energy'
import { homeStation } from '../domain/stations'
import { noonHint, sortByDisplayPrice } from '../domain/priceHistory'
import { useAppStore } from '../store/app'
import { usePriceStore } from '../store/prices'
import { useAppHistory } from '../navigation/useAppHistory'
import { useBackup } from '../composables/useBackup'
import { useNow, useToday } from '../composables/useNow'
import { fuelOf, useEntryBestDiffs } from '../composables/usePriceData'
import { TABLE, useMedia } from '../composables/useMedia'
import { strings } from '../strings'
import PageLayout from '../components/shell/PageLayout.vue'
import MetricValue from '../components/MetricValue.vue'
import BestDiff from '../components/BestDiff.vue'
import ErrorCard from '../components/ui/ErrorCard.vue'
import StationPriceRow from '../components/prices/StationPriceRow.vue'
import CarDialog from '../components/CarDialog.vue'

// Overview (SPEC-v2 9.1): key figures, cheapest commute stations, last entries.
const store = useAppStore()
const prices = usePriceStore()
const history = useAppHistory()
const { startImport } = useBackup()
const now = useNow()
const today = useToday()
const tableLayout = useMedia(TABLE)
const addCarOpen = history.overlayModel('add-car')

const car = computed(() => store.activeCar)
const entries = computed(() => store.database.entries.filter((e) => e.carId === car.value?.id))
const sums = computed(() => carSums(entries.value))
const averages = computed(() => carAverages(entries.value))
const recent = computed(() => sortEntriesForDisplay(entries.value).slice(0, 5))
const diffs = useEntryBestDiffs(recent)

const fuel = computed(() => (car.value ? fuelOf(car.value.energyTypes[0]) : null) ?? 'DIE')
const current = computed(() => prices.currentOf(fuel.value))
const fuelLabel = computed(() => (car.value ? ENERGY[car.value.energyTypes[0]].label : ''))

onMounted(() => void prices.loadCurrent(fuel.value))

const routeWithPrice = computed(() =>
  (current.value.data?.stations ?? []).filter((s) => s.onRoute && s.price.kind !== 'none'),
)
const cheapest = computed(() => sortByDisplayPrice(routeWithPrice.value).slice(0, 4))
const home = computed(() => homeStation(store.database.entries, today.value))
const asOf = computed(() => current.value.data?.asOf ?? null)
const hasPriceData = computed(() => routeWithPrice.value.length > 0 && asOf.value !== null)
const noonText = computed(() =>
  noonHint(now.value) === 'today' ? strings.noonHintToday : strings.noonHintTomorrow,
)
const priceError = computed(() =>
  current.value.error?.status === 0 ? strings.pricesOffline : strings.pricesLoadError,
)

function entryWhen(date: string, time: string | null): string {
  const day = formatEntryDate(date, today.value)
  return time ? `${day} · ${time}` : day
}
</script>

<template>
  <PageLayout :title="strings.overviewTitle" :subtitle="car?.name ?? null" fab>
    <div class="page-body with-fab">
      <div v-if="!car" class="card empty">
        <p>{{ strings.emptyNoCarsHint }}</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-primary" @click="addCarOpen = true">
            {{ strings.addCar }}
          </button>
          <button type="button" class="btn" @click="startImport">{{ strings.importEntries }}</button>
        </div>
      </div>

      <template v-else>
        <section :aria-label="strings.overviewTitle" class="kpis">
          <div class="card kpi">
            <span class="kpi-label">{{ strings.kpiConsumption }}</span>
            <MetricValue :value="averages.litersPer100Km" unit="l/100km" format="lPer100" size="lg" />
          </div>
          <div class="card kpi">
            <span class="kpi-label">{{ strings.kpiCostPer100 }}</span>
            <MetricValue :value="averages.centsPer100Km" unit="€/100km" format="centsPer100" size="lg" />
          </div>
          <div class="card kpi">
            <span class="kpi-label">{{ strings.kpiPricePerUnit }}</span>
            <MetricValue :value="averages.centsPerLiter" unit="€/l" format="centsPerLiter" size="lg" />
          </div>
          <div class="card kpi">
            <span class="kpi-label">{{ strings.kpiDistance }}</span>
            <MetricValue :value="sums.km" unit="km" format="km" size="lg" />
            <span class="kpi-sub">{{ strings.kpiTotalCost(formatMoney(sums.cents)) }}</span>
          </div>
        </section>
        <p v-if="averages.includedCount < averages.totalCount" class="hint">
          {{ strings.sampleHint(averages.includedCount, averages.totalCount) }}
        </p>

        <section class="card">
          <div class="card-head">
            <div>
              <h2>{{ strings.cheapestTitle }}</h2>
              <p class="card-sub">{{ fuelLabel }}</p>
            </div>
            <a href="#/prices" @click.prevent="history.openPage('/prices')">{{ strings.allPrices }}</a>
          </div>
          <ErrorCard
            v-if="current.status === 'error' && !current.data"
            :message="priceError"
            @retry="prices.loadCurrent(fuel, true)"
          />
          <div v-else-if="!current.data" class="rows" aria-busy="true">
            <div v-for="n in 4" :key="n" class="skeleton-row"><div class="skeleton" /></div>
          </div>
          <p v-else-if="!hasPriceData" class="hint">{{ strings.noPriceData }}</p>
          <template v-else>
            <div class="rows">
              <StationPriceRow
                v-for="(station, index) in cheapest"
                :key="station.id"
                :station="station"
                :rank="index + 1"
                :home="home?.station.econtrolId === station.id"
                :now="now"
              />
            </div>
            <p class="noon hint"><Clock :size="14" />{{ noonText }}</p>
            <p v-if="asOf" class="hint">{{ strings.asOf(formatClock(asOf)) }}</p>
          </template>
        </section>

        <section class="card">
          <div class="card-head">
            <h2>{{ strings.recentEntries }}</h2>
            <a href="#/log" @click.prevent="history.openPage('/log')">{{ strings.toLog }}</a>
          </div>
          <p v-if="recent.length === 0" class="hint">{{ strings.emptyNoEntriesHint }}</p>
          <div v-else-if="tableLayout" class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>{{ strings.colDate }}</th>
                  <th>{{ strings.colStation }}</th>
                  <th class="r">{{ strings.colQuantity }}</th>
                  <th class="r">{{ strings.colPricePerUnit }}</th>
                  <th class="r">{{ strings.colCost }}</th>
                  <th class="r">{{ strings.colConsumption }}</th>
                  <th class="r">{{ strings.colVsBest }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="entry in recent" :key="entry.id">
                  <td class="nowrap">{{ entryWhen(entry.date, entry.time) }}</td>
                  <td>
                    {{ entry.station?.name ?? (entry.source === 'canister' ? strings.canister : '–') }}
                  </td>
                  <td class="r num">{{ formatLiters(entry.quantity) }}<span class="unit">l</span></td>
                  <td class="r num">{{ formatCentsPerLiter(entryMetrics(entry).centsPerLiter) }}</td>
                  <td class="r num">{{ formatMoney(entry.costCents) }}<span class="unit">€</span></td>
                  <td class="r num">{{ formatLPer100(entryMetrics(entry).litersPer100Km) }}</td>
                  <td class="r nowrap"><BestDiff :diff="diffs.get(entry.id) ?? null" /></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-else class="rows">
            <div v-for="entry in recent" :key="entry.id" class="entry-row">
              <div class="entry-row-main">
                <span class="entry-row-when">{{ entryWhen(entry.date, entry.time) }}</span>
                <span class="hint">
                  {{ entry.station?.name ?? (entry.source === 'canister' ? strings.canister : '–') }}
                </span>
              </div>
              <div class="entry-row-side">
                <span class="num strong">{{ formatMoney(entry.costCents) }}<span class="unit">€</span></span>
                <span class="hint num">
                  {{ formatLiters(entry.quantity) }}l ·
                  {{ formatCentsPerLiter(entryMetrics(entry).centsPerLiter) }}€/l
                </span>
                <span class="small"><BestDiff :diff="diffs.get(entry.id) ?? null" /></span>
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>
  </PageLayout>
  <CarDialog v-model:open="addCarOpen" :car="null" />
</template>

<style scoped>
.kpis {
  display: flex;
  flex-wrap: wrap;
  gap: var(--card-gap);
}

.kpi {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 200px;
}

@media (max-width: 639px) {
  .kpi {
    flex-basis: calc(50% - var(--card-gap));
    padding: 12px 14px;
  }
}

.kpi-label {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ink-2);
}

.kpi-sub {
  font-size: 12px;
  color: var(--ink-3);
}

.empty {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.empty-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.skeleton-row {
  padding: 14px 0;
}

.skeleton-row .skeleton {
  height: 20px;
}

.noon {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 10px 0 2px;
  color: var(--ink-2);
}

.table-wrap {
  overflow-x: auto;
}

.nowrap {
  white-space: nowrap;
}

.unit {
  font-family: var(--font-text);
  font-size: 0.85em;
  color: var(--ink-2);
}

.entry-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
}

.entry-row-main,
.entry-row-side {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.entry-row-side {
  align-items: flex-end;
  text-align: right;
}

.entry-row-when {
  font-weight: 600;
}

.strong {
  font-weight: 600;
  font-size: 15px;
}

.small {
  font-size: 12px;
}
</style>
