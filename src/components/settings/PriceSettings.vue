<script setup lang="ts">
/**
 * What belongs to the prices (SPEC-v2 9.8): state of the poller, the stations at the commute, the places
 * it asks at. One box each.
 */
import { computed, reactive, ref } from 'vue'
import type { FieldError } from '@shared/base'
import type { QueryPoint, RouteStation, StationInfo } from '../../../server/shared/api.ts'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import BoxCard from '@/components/ui/BoxCard.vue'
import FormField from '@/components/ui/FormField.vue'
import FormSheet from '@/components/ui/FormSheet.vue'
import LoadState from '@/components/ui/LoadState.vue'
import SearchField from '@/components/ui/SearchField.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'
import { useAsync } from '@/composables/useAsync'
import { useHasHover } from '@/composables/useMediaQuery'
import { useMutation } from '@/composables/useMutation'
import { priceApi } from '@/data/priceApi'
import { currentPosition, useNearby } from '@/data/useNearby'
import { parseCoordinate } from '@/domain/parse'
import { matchesSearch, stationAddressLine } from '@/domain/stations'
import { t, tn } from '@/i18n'
import { compareText, formatNumber } from '@/i18n/format'
import { clock, timestamp } from '@/lib/format'
import { failureText, usePriceStore } from '@/stores/prices'
import { useUiStore } from '@/stores/ui'

const prices = usePriceStore()
const ui = useUiStore()
const { run } = useMutation({ parallel: true })

/* ---- Poller ---- */

void prices.loadPoller(true)
const poller = computed(() => prices.poller.data)
const lastRun = computed(() => poller.value?.runs[0] ?? null)

/* ---- Stations at the commute ---- */

const stations = useAsync(async () => (await priceApi.routeStations()).routeStations)
const nameOf = (station: RouteStation) => station.name ?? `#${station.stationId}`

async function reloadStations() {
  prices.invalidate()
  await stations.run()
}

async function removeStation(station: RouteStation) {
  const { stationId } = station
  if ((await run(() => priceApi.deleteRouteStation(stationId))) === null) return
  void reloadStations()
  ui.undoToast(t('settings.routeRemoved', { name: nameOf(station) }), async () => {
    const back = await run(() => priceApi.putRouteStation(stationId, { restore: true }))
    void reloadStations()
    return back
  })
}

const adding = ref(false)
const search = ref('')
const nearby = useNearby()
const hasHover = useHasHover()
function openAdding() {
  search.value = ''
  nearby.reset()
  void prices.loadStations()
  adding.value = true
}

const taken = computed(() => new Set(stations.data.value?.map((s) => s.stationId)))
const choices = computed(() => [
  {
    title: t('station.nearby'),
    list: (nearby.result.value?.stations ?? []).filter((s) => !taken.value.has(s.id)),
  },
  {
    title: t('station.others'),
    list: (prices.stations.data ?? [])
      .filter((s) => !taken.value.has(s.id))
      .filter((s) => matchesSearch(search.value, [s.name, s.address, s.city]))
      .sort((a, b) => compareText(a.name, b.name)),
  },
])

async function addStation({ id, name, lat, lon }: StationInfo) {
  const added = await run(() => priceApi.putRouteStation(id, { name, lat, lon }))
  if (!added) return
  adding.value = false
  const key = added.createdQueryPoint ? 'settings.routeAddedPoint' : 'settings.routeAdded'
  ui.toast(t(key, { name }), { kind: 'success', timeoutMs: 6000 })
  void reloadStations()
  if (added.createdQueryPoint) void points.run()
}

/* ---- Places the poller asks at ---- */

const points = useAsync(async () => (await priceApi.queryPoints()).queryPoints)
const coordinate = (value: number) => formatNumber(value, 5)

async function setActive(point: QueryPoint, active: boolean) {
  await run(() => priceApi.updateQueryPoint(point.id, { active }))
  // Also after a failure, or the box would show what was not stored.
  await points.run()
}

async function removePoint({ id, label, lat, lon, active }: QueryPoint) {
  if ((await run(() => priceApi.deleteQueryPoint(id))) === null) return
  void points.run()
  ui.undoToast(
    t('settings.pointDeleted', { name: label }),
    async () => {
      const back = await run(() => priceApi.createQueryPoint({ label, lat, lon, active }))
      void points.run()
      return back
    },
    'deleted',
  )
}

const pointOpen = ref(false)
const form = reactive({ label: '', lat: '', lon: '' })
const errors = ref<Record<string, FieldError>>({})
const locating = ref(false)
const noPosition = ref(false)
const { busy: saving, run: save } = useMutation()

function openPoint() {
  Object.assign(form, { label: '', lat: '', lon: '' })
  errors.value = {}
  noPosition.value = false
  pointOpen.value = true
}

async function fillPosition() {
  locating.value = true
  noPosition.value = false
  try {
    const { coords } = await currentPosition()
    form.lat = coordinate(coords.latitude)
    form.lon = coordinate(coords.longitude)
  } catch {
    noPosition.value = true
  } finally {
    locating.value = false
  }
}

async function savePoint() {
  const label = form.label.trim()
  const lat = parseCoordinate(form.lat, 'lat')
  const lon = parseCoordinate(form.lon, 'lon')
  if (!label || lat === null || lon === null) {
    errors.value = {
      ...(label ? {} : { label: 'required' as const }),
      ...(lat === null ? { lat: 'latitude' as const } : {}),
      ...(lon === null ? { lon: 'longitude' as const } : {}),
    }
    return
  }
  if (!(await save(() => priceApi.createQueryPoint({ label, lat, lon })))) return
  pointOpen.value = false
  void points.run()
}
</script>

<template>
  <BoxCard :title="t('settings.poller')">
    <LoadState
      :ready="!!poller"
      :error="failureText(prices.poller)"
      @retry="prices.loadPoller(true)"
    >
      <template #loading><SkeletonBlock :count="3" /></template>
      <dl v-if="poller" class="pairs facts">
        <div>
          <dt>{{ t('settings.pollerState') }}</dt>
          <dd>{{ t(poller.enabled ? 'settings.on' : 'settings.off') }}</dd>
        </div>
        <div>
          <dt>{{ t('settings.lastRun') }}</dt>
          <dd v-if="!lastRun" class="muted">{{ t('settings.noRun') }}</dd>
          <dd v-else>
            {{ timestamp(lastRun.startedAt) }}
            <span class="muted small block">
              {{
                t('settings.runResult', {
                  ok: lastRun.okRequests,
                  all: lastRun.requests,
                  changes: tn('settings.changes', lastRun.priceChanges),
                })
              }}
            </span>
            <span v-if="lastRun.error" class="field-error block">
              {{ t('settings.runError', { error: lastRun.error }) }}
            </span>
          </dd>
        </div>
        <div v-if="poller.nextRunAt">
          <dt>{{ t('settings.nextRun') }}</dt>
          <dd class="tabular">{{ clock(poller.nextRunAt) }}</dd>
        </div>
        <div>
          <dt>{{ t('settings.withPrice') }}</dt>
          <dd class="tabular">{{ formatNumber(poller.stationsWithCurrentPrice) }}</dd>
        </div>
      </dl>
    </LoadState>
  </BoxCard>

  <BoxCard :title="t('settings.route')">
    <template #action>
      <button
        type="button"
        class="btn btn-icon btn-ghost"
        :aria-label="t('settings.routeAdd')"
        :title="t('settings.routeAdd')"
        @click="openAdding"
      >
        <AppIcon name="plus" />
      </button>
    </template>
    <LoadState
      :ready="!!stations.data.value"
      :error="stations.error.value"
      :empty="!stations.data.value?.length"
      @retry="stations.run()"
    >
      <template #empty>
        <p class="muted small">{{ t('prices.noStations') }}</p>
      </template>
      <ul class="list list-divided" role="list">
        <li v-for="station in stations.data.value" :key="station.stationId" class="list-row">
          <span class="list-row-main">
            <span class="list-row-title">{{ nameOf(station) }}</span>
            <span class="list-row-sub">
              {{
                station.name
                  ? stationAddressLine(station.address, station.city)
                  : t('settings.routeUnseen')
              }}
            </span>
          </span>
          <button
            type="button"
            class="btn btn-icon btn-ghost remove"
            :aria-label="t('chips.remove', { name: nameOf(station) })"
            @click="removeStation(station)"
          >
            <AppIcon name="trash" />
          </button>
        </li>
      </ul>
    </LoadState>
  </BoxCard>

  <BoxCard :title="t('settings.points')" :subtitle="t('settings.pointsHint')">
    <template #action>
      <button
        type="button"
        class="btn btn-icon btn-ghost"
        :aria-label="t('settings.pointAdd')"
        :title="t('settings.pointAdd')"
        @click="openPoint"
      >
        <AppIcon name="plus" />
      </button>
    </template>
    <LoadState :ready="!!points.data.value" :error="points.error.value" @retry="points.run()">
      <ul class="list list-divided" role="list">
        <li v-for="point in points.data.value" :key="point.id" class="list-row">
          <span class="list-row-main">
            <span class="list-row-title">{{ point.label }}</span>
            <span class="list-row-sub tabular">
              {{ coordinate(point.lat) }} · {{ coordinate(point.lon) }}
            </span>
          </span>
          <label class="checkbox small">
            <input
              type="checkbox"
              :checked="point.active"
              :aria-label="`${point.label}: ${t('settings.pointActive')}`"
              @change="setActive(point, ($event.target as HTMLInputElement).checked)"
            />
            {{ t('settings.pointActive') }}
          </label>
          <button
            type="button"
            class="btn btn-icon btn-ghost remove"
            :aria-label="t('chips.remove', { name: point.label })"
            @click="removePoint(point)"
          >
            <AppIcon name="trash" />
          </button>
        </li>
      </ul>
    </LoadState>
  </BoxCard>

  <BaseSheet :open="adding" :title="t('settings.routeAdd')" @close="adding = false">
    <!-- With a finger the list comes first: the search field would open the keyboard over it. -->
    <div class="tools" tabindex="-1" :autofocus="!hasHover || undefined">
      <SearchField
        v-model="search"
        class="grow"
        :label="t('station.search')"
        :placeholder="t('station.search')"
      />
      <button
        type="button"
        class="btn btn-icon btn-secondary"
        :aria-label="t('nearby.find')"
        :title="t('nearby.find')"
        :disabled="nearby.busy.value"
        @click="nearby.locate('DIE')"
      >
        <AppIcon name="locate" />
      </button>
    </div>
    <p v-if="nearby.message.value" class="muted small" role="status">{{ nearby.message.value }}</p>
    <LoadState
      :ready="!!prices.stations.data"
      :error="failureText(prices.stations)"
      :empty="choices.every(({ list }) => !list.length)"
      @retry="prices.loadStations(true)"
    >
      <template #empty>
        <p class="muted small">{{ t('station.none') }}</p>
      </template>
      <template v-for="{ title, list } in choices" :key="title">
        <section v-if="list.length">
          <h3 class="label">{{ title }}</h3>
          <ul class="list list-divided" role="list">
            <li v-for="station in list" :key="station.id">
              <button type="button" class="list-row pick-row" @click="addStation(station)">
                <span class="list-row-main">
                  <span class="list-row-title">{{ station.name }}</span>
                  <span class="list-row-sub">
                    {{ stationAddressLine(station.address, station.city) }}
                  </span>
                </span>
              </button>
            </li>
          </ul>
        </section>
      </template>
    </LoadState>
  </BaseSheet>

  <FormSheet
    :open="pointOpen"
    :title="t('settings.pointAdd')"
    :dirty="!!(form.label || form.lat || form.lon)"
    :busy="saving"
    :errors="errors"
    @close="pointOpen = false"
    @save="savePoint"
  >
    <FormField v-slot="f" class="is-wide" :label="t('settings.pointLabel')" :error="errors.label">
      <input v-bind="f" v-model="form.label" class="input" maxlength="100" autocomplete="off" />
    </FormField>
    <FormField v-slot="f" :label="t('settings.latitude')" :error="errors.lat">
      <input v-bind="f" v-model="form.lat" class="input" inputmode="decimal" autocomplete="off" />
    </FormField>
    <FormField v-slot="f" :label="t('settings.longitude')" :error="errors.lon">
      <input v-bind="f" v-model="form.lon" class="input" inputmode="decimal" autocomplete="off" />
    </FormField>
    <div class="is-wide stack-sm">
      <button type="button" class="btn" :disabled="locating" @click="fillPosition">
        <AppIcon name="locate" />
        {{ t(locating ? 'nearby.locating' : 'settings.useLocation') }}
      </button>
      <p v-if="noPosition" class="muted small" role="status">{{ t('nearby.denied') }}</p>
    </div>
  </FormSheet>
</template>

<style scoped>
.facts {
  grid-template-columns: minmax(0, 1fr);
}

.block {
  display: block;
}

.tools {
  display: flex;
  gap: var(--space-2);
}

/* The icon, not its touch area, ends with the box. */
.remove {
  margin-right: -12px;
}

.checkbox {
  flex: none;
  color: var(--muted);
}
</style>
