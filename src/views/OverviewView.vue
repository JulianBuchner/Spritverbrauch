<script setup lang="ts">
/** Overview (SPEC-v2 9.1): key figures of the car, the cheapest stations at the commute, the last entries. */
import { computed, ref } from 'vue'
import CarSheet from '@/components/cars/CarSheet.vue'
import BestDiff from '@/components/entry/BestDiff.vue'
import StationRow from '@/components/prices/StationRow.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BoxCard from '@/components/ui/BoxCard.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadState from '@/components/ui/LoadState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'
import StatTile from '@/components/ui/StatTile.vue'
import { useBackup } from '@/composables/useBackup'
import { useIsTablet } from '@/composables/useMediaQuery'
import { useNow, useToday } from '@/composables/useNow'
import { fuelOf, useEntryBestDiffs } from '@/data/usePriceData'
import { noonHint, sortByDisplayPrice } from '@/domain/priceHistory'
import { homeStation } from '@/domain/stations'
import { carAverages, carSums, entryMetrics, sortEntriesForDisplay } from '@/domain/stats'
import type { Entry } from '@/domain/types'
import { t } from '@/i18n'
import {
  day,
  km,
  lPer100,
  money,
  moneyPer100,
  moneyPerLiter,
  quantity,
  stand,
  withUnit,
} from '@/lib/format'
import { useAppStore } from '@/stores/app'
import { failureText, usePriceStore } from '@/stores/prices'

const store = useAppStore()
const prices = usePriceStore()
const { startImport } = useBackup()
const now = useNow()
const today = useToday()
const isTablet = useIsTablet()
const adding = ref(false)

const car = computed(() => store.activeCar)
const entries = computed(() => store.activeEntries)
const sums = computed(() => carSums(entries.value))
const averages = computed(() => carAverages(entries.value))

/* ---- Cheapest stations ---- */

const SHOWN = 4
const fuel = computed(() => (car.value ? fuelOf(car.value.energyTypes[0]) : null) ?? 'DIE')
const current = computed(() => prices.currentOf(fuel.value))
void prices.loadCurrent(fuel.value)

const asOf = computed(() => current.value.data?.asOf ?? null)
const cheapest = computed(() =>
  sortByDisplayPrice(
    (current.value.data?.stations ?? []).filter((s) => s.onRoute && s.price.kind !== 'none'),
  ).slice(0, SHOWN),
)
const home = computed(() => homeStation(store.database.entries, today.value))

/* ---- Last entries ---- */

const recent = computed(() => sortEntriesForDisplay(entries.value).slice(0, 5))
const diffs = useEntryBestDiffs(recent)
const when = ({ date, time }: Entry) =>
  time ? `${day(date, today.value)} · ${time}` : day(date, today.value)
const where = ({ station, source }: Entry) =>
  station?.name ?? (source === 'canister' ? t('log.canister') : '–')
</script>

<template>
  <div class="page overview">
    <PageHeader :title="t('nav.overview')" :subtitle="car?.name" />

    <EmptyState v-if="!car" icon="car" :title="t('cars.none')" :text="t('cars.noneText')">
      <button type="button" class="btn btn-primary" @click="adding = true">
        {{ t('cars.new') }}
      </button>
      <button type="button" class="btn" @click="startImport">{{ t('settings.import') }}</button>
    </EmptyState>

    <template v-else>
      <div class="stat-grid">
        <StatTile
          :label="t('overview.average')"
          v-bind="withUnit(lPer100(averages.litersPer100Km))"
          :hint="
            averages.includedCount < averages.totalCount
              ? t('overview.sample', {
                  included: averages.includedCount,
                  total: averages.totalCount,
                })
              : undefined
          "
        />
        <StatTile
          :label="t('overview.costPer100')"
          v-bind="withUnit(moneyPer100(averages.centsPer100Km))"
        />
        <StatTile
          :label="t('overview.pricePerLiter')"
          v-bind="withUnit(moneyPerLiter(averages.centsPerLiter))"
        />
        <StatTile
          :label="t('overview.distance')"
          v-bind="withUnit(km(sums.km))"
          :hint="t('overview.totalCost', { value: money(sums.cents) })"
        />
      </div>

      <div class="boxes">
        <BoxCard
          class="cheapest"
          :title="t('overview.cheapest')"
          :subtitle="asOf ? t('prices.asOf', { when: stand(asOf, now) }) : undefined"
        >
          <template #action>
            <RouterLink to="/prices">{{ t('overview.allPrices') }}</RouterLink>
          </template>
          <LoadState
            :ready="!!current.data"
            :error="failureText(current)"
            :empty="!cheapest.length || !asOf"
            @retry="prices.loadCurrent(fuel, true)"
          >
            <template #loading><SkeletonBlock :count="SHOWN" /></template>
            <template #empty>
              <p class="muted small">{{ t('prices.noData') }}</p>
            </template>
            <ul class="list stations" role="list">
              <li v-for="station in cheapest" :key="station.id">
                <StationRow
                  :station="station"
                  :now="now"
                  :home="home?.station.econtrolId === station.id"
                />
              </li>
            </ul>
            <p class="muted small noon">
              <AppIcon name="clock" :size="16" />
              {{ t(noonHint(now) === 'today' ? 'prices.noonToday' : 'prices.noonTomorrow') }}
            </p>
          </LoadState>
        </BoxCard>

        <BoxCard :title="t('overview.recent')">
          <template #action>
            <RouterLink v-if="recent.length" to="/log">{{ t('overview.toLog') }}</RouterLink>
          </template>
          <p v-if="!recent.length" class="muted small">{{ t('log.emptyText') }}</p>
          <div v-else-if="isTablet" class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>{{ t('entry.date') }}</th>
                  <th>{{ t('entry.station') }}</th>
                  <th class="is-num">{{ t('entry.quantity') }}</th>
                  <th class="is-num">{{ t('entry.price') }}</th>
                  <th class="is-num">{{ t('entry.use') }}</th>
                  <th class="is-num">{{ t('entry.vsBest') }}</th>
                  <th class="is-num">{{ t('entry.amount') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="entry in recent" :key="entry.id">
                  <td>
                    <RouterLink :to="`/entry/${entry.id}`">{{ when(entry) }}</RouterLink>
                  </td>
                  <td class="where">{{ where(entry) }}</td>
                  <td class="is-num">{{ quantity(entry.quantity, entry.energyType) }}</td>
                  <td class="is-num">{{ moneyPerLiter(entryMetrics(entry).centsPerLiter) }}</td>
                  <td class="is-num">{{ lPer100(entryMetrics(entry).litersPer100Km) }}</td>
                  <td class="is-num"><BestDiff :diff="diffs.get(entry.id) ?? null" /></td>
                  <td class="is-num">{{ money(entry.costCents) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul v-else class="list list-divided" role="list">
            <li v-for="entry in recent" :key="entry.id">
              <RouterLink class="list-row" :to="`/entry/${entry.id}`">
                <span class="list-row-main">
                  <span class="list-row-title">{{ when(entry) }}</span>
                  <span class="list-row-sub">{{ where(entry) }}</span>
                </span>
                <span class="list-row-end tabular">
                  <strong>{{ money(entry.costCents) }}</strong>
                  <span>
                    {{ quantity(entry.quantity, entry.energyType) }} ·
                    {{ moneyPerLiter(entryMetrics(entry).centsPerLiter) }}
                  </span>
                  <BestDiff v-if="diffs.get(entry.id) != null" :diff="diffs.get(entry.id)!" named />
                </span>
              </RouterLink>
            </li>
          </ul>
        </BoxCard>
      </div>
    </template>

    <CarSheet :open="adding" :car="null" @close="adding = false" />
  </div>
</template>

<style scoped>
.overview {
  gap: var(--space-4);
}

.boxes {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}

.cheapest {
  container-type: inline-size;
}

.list-row-end strong {
  color: var(--text);
  font-size: var(--fs-md);
}

.noon {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.noon .icon {
  flex: none;
}

.where {
  overflow: hidden;
  max-width: 240px;
  text-overflow: ellipsis;
}

/* Side by side as soon as the whole table fits: it needs about 900 px. */
@media (min-width: 1680px) {
  .boxes {
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  }
}

/* A row with a name and a value is at most about 720 px wide, more space is a second column. */
@container (min-width: 760px) {
  .stations {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: var(--space-7);
  }
}
</style>
