<script setup lang="ts">
/**
 * Prices at the commute (SPEC-v2 9.5): the map fills the window, the list stands beside it. On phones
 * the list comes first, because the prices are read before the drive; `?view=map` shows the map.
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FuelType, StationWithPrice } from '../../server/shared/api.ts'
import LineChart from '@/components/charts/LineChart.vue'
import PriceMap from '@/components/prices/PriceMap.vue'
import PriceValue from '@/components/prices/PriceValue.vue'
import StationDetails from '@/components/prices/StationDetails.vue'
import StationRow from '@/components/prices/StationRow.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AreaPanel from '@/components/ui/AreaPanel.vue'
import AreaView from '@/components/ui/AreaView.vue'
import LoadState from '@/components/ui/LoadState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'
import { useIsDesktop } from '@/composables/useMediaQuery'
import { useNow, useToday } from '@/composables/useNow'
import { useNearby } from '@/data/useNearby'
import { fuelOf } from '@/data/usePriceData'
import {
  nearbyAsStation,
  noonHint,
  priceSteps,
  sortByDisplayPrice,
  viennaDayStart,
} from '@/domain/priceHistory'
import { extraCents } from '@/domain/prices'
import { homeStation, stationAddressLine, usualQuantity } from '@/domain/stations'
import { t } from '@/i18n'
import { formatNumber } from '@/i18n/format'
import {
  clock,
  liters,
  moment,
  money,
  price as exactPrice,
  pricePerLiter,
  stand,
  timestamp,
} from '@/lib/format'
import { useAppStore } from '@/stores/app'
import { failureText, usePriceStore } from '@/stores/prices'

const store = useAppStore()
const prices = usePriceStore()
const route = useRoute()
const router = useRouter()
const now = useNow()
const today = useToday()
const isDesktop = useIsDesktop()
const nearby = useNearby()

/* ---- Fuel ---- */

// Diesel; a switch only if a car in use needs another one that the poller asks for too.
const fuel = ref<FuelType>('DIE')
const fuels = computed(() => {
  const polled = prices.poller.data?.fuelTypes ?? ['DIE']
  const options = new Map([['DIE' as FuelType, t('energy.diesel')]])
  for (const type of store.database.cars.filter((c) => !c.archived).flatMap((c) => c.energyTypes)) {
    const code = fuelOf(type)
    if (code && polled.includes(code)) options.set(code, t(`energy.${type}`))
  }
  return [...options].map(([value, label]) => ({ value, label }))
})

/* ---- Data ---- */

const current = computed(() => prices.currentOf(fuel.value))
const historyFrom = computed(() => viennaDayStart(now.value, 30))
const changes = computed(() => prices.historyOf(fuel.value).data?.byStation ?? null)

function load(force = false) {
  void prices.loadCurrent(fuel.value, force)
  void prices.ensureHistory(fuel.value, historyFrom.value, force)
}
load()
void prices.loadPoller()
watch(fuel, () => {
  nearby.reset()
  load()
})

const stations = computed(() =>
  sortByDisplayPrice((current.value.data?.stations ?? []).filter((s) => s.onRoute)),
)
const exact = computed(() => stations.value.filter((s) => s.price.kind === 'exact'))
const milliOf = (station: StationWithPrice | null | undefined) =>
  station?.price.kind === 'exact' ? station.price.priceMilli : null
const best = computed(() => exact.value[0] ?? null)
const cheapestIds = computed(() =>
  exact.value.filter((s) => milliOf(s) === milliOf(best.value)).map((s) => s.id),
)

const asOf = computed(() => current.value.data?.asOf ?? null)
const isStale = computed(
  () => asOf.value !== null && now.value - Date.parse(asOf.value) > 2 * 3_600_000,
)

/* ---- Cheapest now, compared with my usual station (SPEC-v2 7.7, 7.8) ---- */

const homeId = computed(
  () => homeStation(store.database.entries, today.value)?.station.econtrolId ?? null,
)
const home = computed(() => stations.value.find((s) => s.id === homeId.value) ?? null)

const savings = computed(() => {
  const [own, low] = [milliOf(home.value), milliOf(best.value)]
  if (own === null || low === null || own <= low) return null
  const diffMilli = own - low
  const usual = usualQuantity(store.activeEntries)
  return {
    below: t('prices.belowHome', { value: formatNumber(diffMilli / 10, 1) }),
    money:
      usual === null
        ? null
        : t('prices.savings', {
            money: money(extraCents([{ diffMilli, quantity: usual }])),
            quantity: liters(usual),
          }),
  }
})

const changed = computed(() => {
  const price = best.value?.price
  if (price?.kind !== 'exact' || !price.validFrom) return null
  const when = moment(price.validFrom, now.value)
  if (price.previousMilli === null || price.previousMilli === price.priceMilli) {
    return t('prices.since', { when })
  }
  return t(price.previousMilli > price.priceMilli ? 'prices.lowered' : 'prices.raised', { when })
})

const dayStart = computed(() => viennaDayStart(now.value))
const todayLines = computed(() => {
  const usual = home.value && home.value.id !== best.value?.id ? [home.value] : []
  return [...(best.value ? [best.value] : []), ...usual]
    .map(({ id, name }) => ({
      name,
      points: priceSteps(changes.value?.get(id) ?? [], dayStart.value, now.value),
    }))
    .filter(({ points }) => points.length)
})

/* ---- Nearby ---- */

const live = computed(() => {
  const { value } = nearby.result
  return value
    ? sortByDisplayPrice(value.stations.map((s) => nearbyAsStation(s, value.fetchedAt)))
    : []
})
const distances = computed(
  () => new Map((nearby.result.value?.stations ?? []).map((s) => [s.id, s.distanceKm])),
)

/* ---- List or map, and the picked station ---- */

const shown = computed({
  get: () => (route.query.view === 'map' ? 'area' : 'list'),
  set: (view: 'area' | 'list') =>
    void router.replace({ query: view === 'area' ? { view: 'map' } : {} }),
})

const pickedId = ref<number | null>(null)
const picked = computed(() => {
  if (pickedId.value === null) return null
  const isPicked = (s: StationWithPrice) => s.id === pickedId.value
  const known = current.value.data?.stations.find(isPicked)
  const near = known ? undefined : live.value.find(isPicked)
  return known || near ? { station: (known ?? near)!, live: !known } : null
})

const map = ref<InstanceType<typeof PriceMap> | null>(null)
</script>

<template>
  <div class="page page-fill">
    <PageHeader :title="t('prices.title')">
      <template v-if="isDesktop || fuels.length > 1" #actions>
        <SegmentedControl
          v-if="fuels.length > 1"
          v-model="fuel"
          :label="t('prices.fuel')"
          :options="fuels"
        />
        <button
          v-if="isDesktop"
          type="button"
          class="btn"
          :disabled="nearby.busy.value"
          @click="nearby.locate(fuel)"
        >
          <AppIcon name="locate" />
          {{ t('nearby.find') }}
        </button>
      </template>
    </PageHeader>

    <LoadState :ready="!!current.data" :error="failureText(current)" @retry="load(true)">
      <AreaView
        v-model:shown="shown"
        list-first
        :area-label="t('prices.map')"
        :list-label="t('prices.list')"
      >
        <template #beside>
          <button
            type="button"
            class="btn btn-icon btn-secondary"
            :aria-label="t('nearby.find')"
            :title="t('nearby.find')"
            :disabled="nearby.busy.value"
            @click="nearby.locate(fuel)"
          >
            <AppIcon name="locate" />
          </button>
        </template>

        <template #list>
          <div class="stack-lg">
            <p v-if="isStale" class="stale small" role="status">
              <AppIcon name="alert" :size="18" />
              {{ t('prices.stale', { when: timestamp(asOf!) }) }}
            </p>
            <p v-if="!stations.length" class="muted">
              {{ t('prices.noStations') }}
              <RouterLink to="/einstellungen">{{ t('settings.title') }}</RouterLink>
            </p>
            <p v-else-if="!asOf" class="muted">{{ t('prices.noData') }}</p>

            <section v-if="best" class="stack-sm">
              <h2 class="label">{{ t('prices.now') }}</h2>
              <div class="best">
                <div class="grow">
                  <p class="display">{{ best.name }}</p>
                  <p class="muted small">{{ stationAddressLine(best.address, best.city) }}</p>
                  <p v-if="changed" class="muted small">{{ changed }}</p>
                </div>
                <PriceValue :price="best.price" large />
              </div>
              <p v-if="savings" class="small">
                <span class="good">{{ savings.below }}</span>
                <template v-if="savings.money"> · {{ savings.money }}</template>
              </p>
              <LineChart
                v-if="todayLines.length"
                steps
                :title="t('prices.today')"
                :lines="todayLines"
                :height="130"
                :format="pricePerLiter"
                :axis-format="exactPrice"
                :time-name="(time) => clock(new Date(time).toISOString())"
                :from-zero="false"
                :room="10"
              />
            </section>
            <p v-else-if="stations.length && asOf" class="muted small">
              {{ t('prices.noExact') }}
            </p>

            <p v-if="asOf" class="muted small noon">
              <AppIcon name="clock" :size="16" />
              {{ t(noonHint(now) === 'today' ? 'prices.noonToday' : 'prices.noonTomorrow') }}
            </p>

            <section v-if="nearby.message.value || live.length">
              <h2 class="label">{{ t('station.nearby') }}</h2>
              <p v-if="nearby.message.value" class="muted small" role="status">
                {{ nearby.message.value }}
              </p>
              <ul class="list list-divided" role="list">
                <li v-for="station in live" :key="station.id">
                  <StationRow
                    :station="station"
                    :now="now"
                    :distance-km="distances.get(station.id)"
                    pickable
                    :picked="station.id === pickedId"
                    @click="pickedId = station.id"
                  />
                </li>
              </ul>
            </section>

            <section v-if="stations.length">
              <h2 class="label">{{ t('prices.all') }}</h2>
              <ul class="list list-divided" role="list">
                <li v-for="station in stations" :key="station.id">
                  <StationRow
                    :station="station"
                    :now="now"
                    :home="station.id === homeId"
                    pickable
                    :picked="station.id === pickedId"
                    @click="pickedId = station.id"
                  />
                </li>
              </ul>
            </section>
            <p v-if="asOf" class="muted xsmall">
              {{ t('prices.asOf', { when: stand(asOf, now) }) }}
            </p>
          </div>
        </template>

        <PriceMap
          ref="map"
          :stations="stations"
          :live="live"
          :cheapest-ids="cheapestIds"
          :picked="picked ? pickedId : null"
          @pick="pickedId = $event"
        />
        <template #tools>
          <button
            type="button"
            class="btn btn-icon"
            :aria-label="t('area.zoomIn')"
            :title="t('area.zoomIn')"
            @click="map?.zoom(1)"
          >
            <AppIcon name="plus" />
          </button>
          <button
            type="button"
            class="btn btn-icon"
            :aria-label="t('area.zoomOut')"
            :title="t('area.zoomOut')"
            @click="map?.zoom(-1)"
          >
            <AppIcon name="minus" />
          </button>
          <button
            type="button"
            class="btn btn-icon"
            :aria-label="t('area.fit')"
            :title="t('area.fit')"
            @click="map?.fit()"
          >
            <AppIcon name="fit" />
          </button>
        </template>
        <template #panel>
          <AreaPanel :open="!!picked" :title="picked?.station.name ?? ''" @close="pickedId = null">
            <StationDetails
              v-if="picked"
              :key="picked.station.id"
              :station="picked.station"
              :live="picked.live"
              :now="now"
              :changes="changes?.get(picked.station.id) ?? []"
              :history-from="historyFrom"
            />
          </AreaPanel>
        </template>
      </AreaView>
      <template #loading><SkeletonBlock /></template>
    </LoadState>
  </div>
</template>

<style scoped>
.best {
  display: flex;
  align-items: flex-end;
  gap: var(--space-3);
}

.best .display {
  font-size: var(--fs-xl);
}

.stale,
.noon {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
}

.stale {
  color: var(--warning-ink);
}

.stale .icon,
.noon .icon {
  flex: none;
  margin-top: 1px;
}

.good {
  color: var(--success-ink);
}
</style>
