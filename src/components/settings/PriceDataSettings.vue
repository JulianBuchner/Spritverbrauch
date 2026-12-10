<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import { LocateFixed, Plus, Search, Trash2 } from 'lucide-vue-next'
import type { QueryPoint, RouteStation, StationInfo } from '../../../server/shared/api.ts'
import { priceApi } from '../../api/prices'
import { formatClock, formatTimestamp } from '../../domain/format'
import { parseCoordinate } from '../../domain/parse'
import { matchesSearch, stationAddressLine } from '../../domain/stations'
import { usePriceStore } from '../../store/prices'
import { useAppStore } from '../../store/app'
import { useAppHistory } from '../../navigation/useAppHistory'
import { currentPosition, useNearby } from '../../composables/useNearby'
import { strings } from '../../strings'
import ErrorCard from '../ui/ErrorCard.vue'
import UiDialog from '../ui/UiDialog.vue'
import UiToggle from '../ui/UiToggle.vue'

// "Preisdaten" in the settings (SPEC-v2 9.8): poller status, commute
// stations, query points.
const prices = usePriceStore()
const store = useAppStore()
const history = useAppHistory()

const routeStations = shallowRef<RouteStation[] | null>(null)
const queryPoints = shallowRef<QueryPoint[] | null>(null)
const listError = ref(false)

async function loadLists() {
  listError.value = false
  try {
    const [route, points] = await Promise.all([priceApi.routeStations(), priceApi.queryPoints()])
    routeStations.value = route.routeStations
    queryPoints.value = points.queryPoints
  } catch {
    listError.value = true
  }
}

onMounted(() => {
  void prices.loadPoller(true)
  void loadLists()
})

const poller = computed(() => prices.poller.data)
const lastRun = computed(() => poller.value?.runs[0] ?? null)

function failed() {
  store.showSnackbar(strings.priceDataSaveError)
}

// ---- commute stations ------------------------------------------------------------
async function removeRouteStation(station: RouteStation) {
  try {
    await priceApi.deleteRouteStation(station.stationId)
  } catch {
    failed()
    return
  }
  store.showSnackbar(strings.routeStationRemoved(station.name ?? String(station.stationId)))
  prices.invalidate()
  await loadLists()
}

const addStationOpen = history.overlayModel('add-route-station')
const stationQuery = ref('')
const nearby = useNearby()

function openAddStation() {
  stationQuery.value = ''
  nearby.reset()
  void prices.loadStations()
  addStationOpen.value = true
}

const candidates = computed<StationInfo[]>(() => {
  const onRoute = new Set((routeStations.value ?? []).map((s) => s.stationId))
  return (prices.stations.data ?? [])
    .filter((s) => !onRoute.has(s.id))
    .filter((s) => matchesSearch(stationQuery.value, [s.name, s.address, s.city]))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
})
const nearbyCandidates = computed(() => {
  const onRoute = new Set((routeStations.value ?? []).map((s) => s.stationId))
  return (nearby.result.value?.stations ?? []).filter((s) => !onRoute.has(s.id))
})

async function addRouteStation(station: StationInfo) {
  let createdPoint: boolean
  try {
    const answer = await priceApi.putRouteStation(station.id, {
      name: station.name,
      lat: station.lat,
      lon: station.lon,
    })
    createdPoint = answer.createdQueryPoint !== null
  } catch {
    failed()
    return
  }
  addStationOpen.value = false
  store.showSnackbar(
    createdPoint
      ? strings.routeStationAddedWithPoint(station.name)
      : strings.routeStationAdded(station.name),
    { timeoutMs: 6000 },
  )
  prices.invalidate()
  await loadLists()
}

// ---- query points ------------------------------------------------------------------
async function setActive(point: QueryPoint, active: boolean) {
  try {
    await priceApi.updateQueryPoint(point.id, { active })
  } catch {
    failed()
  }
  await loadLists()
}

const deletePointOpen = history.overlayModel('delete-query-point')
const pointToDelete = ref<QueryPoint | null>(null)

function askDeletePoint(point: QueryPoint) {
  pointToDelete.value = point
  deletePointOpen.value = true
}

async function confirmDeletePoint() {
  const point = pointToDelete.value
  deletePointOpen.value = false
  if (!point) return
  try {
    await priceApi.deleteQueryPoint(point.id)
  } catch {
    failed()
  }
  await loadLists()
}

const addPointOpen = history.overlayModel('add-query-point')
const pointLabel = ref('')
const pointLat = ref('')
const pointLon = ref('')
const pointAttempted = ref(false)
const locating = ref(false)
const locationFailed = ref(false)

function openAddPoint() {
  pointLabel.value = ''
  pointLat.value = ''
  pointLon.value = ''
  pointAttempted.value = false
  locationFailed.value = false
  addPointOpen.value = true
}

const coordText = (value: number) => value.toFixed(5).replace('.', ',')

async function useLocation() {
  locating.value = true
  locationFailed.value = false
  try {
    const position = await currentPosition()
    pointLat.value = coordText(position.coords.latitude)
    pointLon.value = coordText(position.coords.longitude)
  } catch {
    locationFailed.value = true
  } finally {
    locating.value = false
  }
}

const parsedLat = computed(() => parseCoordinate(pointLat.value, 'lat'))
const parsedLon = computed(() => parseCoordinate(pointLon.value, 'lon'))
const labelError = computed(() =>
  pointAttempted.value && pointLabel.value.trim() === '' ? strings.errorRequired : null,
)
const latError = computed(() => (pointAttempted.value && parsedLat.value === null ? strings.errorLat : null))
const lonError = computed(() => (pointAttempted.value && parsedLon.value === null ? strings.errorLon : null))

async function savePoint() {
  pointAttempted.value = true
  if (pointLabel.value.trim() === '' || parsedLat.value === null || parsedLon.value === null) return
  try {
    await priceApi.createQueryPoint({
      label: pointLabel.value.trim(),
      lat: parsedLat.value,
      lon: parsedLon.value,
    })
  } catch {
    failed()
    return
  }
  addPointOpen.value = false
  await loadLists()
}
</script>

<template>
  <section class="card section">
    <h2>{{ strings.sectionPriceData }}</h2>

    <h3 class="sub">{{ strings.pollerTitle }}</h3>
    <ErrorCard
      v-if="prices.poller.status === 'error' && !poller"
      :message="strings.pollerLoadError"
      @retry="prices.loadPoller(true)"
    />
    <div v-else-if="!poller" class="skeleton" style="height: 72px" />
    <dl v-else class="facts">
      <div>
        <dt>{{ strings.pollerState }}</dt>
        <dd>
          <span class="badge" :class="poller.enabled ? 'badge-good' : 'badge-muted'">
            {{ poller.enabled ? strings.pollerOn : strings.pollerOff }}
          </span>
        </dd>
      </div>
      <div>
        <dt>{{ strings.pollerLastRun }}</dt>
        <dd v-if="lastRun">
          {{ formatTimestamp(lastRun.startedAt) }}<br />
          <span class="hint">
            {{ strings.pollerResult(lastRun.okRequests, lastRun.requests, lastRun.priceChanges) }}
          </span>
          <span v-if="lastRun.error" class="hint danger"><br />{{ strings.pollerRunError(lastRun.error) }}</span>
        </dd>
        <dd v-else class="hint">{{ strings.pollerNoRun }}</dd>
      </div>
      <div v-if="poller.nextRunAt">
        <dt>{{ strings.pollerNextRun }}</dt>
        <dd class="num">{{ formatClock(poller.nextRunAt) }}</dd>
      </div>
      <div>
        <dt>{{ strings.pollerStationsWithPrice }}</dt>
        <dd class="num">{{ poller.stationsWithCurrentPrice }}</dd>
      </div>
    </dl>

    <ErrorCard v-if="listError" :message="strings.priceDataLoadError" @retry="loadLists" />

    <div class="sub-head">
      <h3 class="sub">{{ strings.routeStationsTitle }}</h3>
      <button type="button" class="btn" @click="openAddStation"><Plus :size="16" />{{ strings.add }}</button>
    </div>
    <div v-if="routeStations === null && !listError" class="skeleton" style="height: 120px" />
    <div v-else-if="routeStations" class="rows">
      <div v-for="station in routeStations" :key="station.stationId" class="list-row">
        <span class="list-text">
          <span class="strong">{{ station.name ?? `#${station.stationId}` }}</span>
          <span class="hint">
            {{ station.name ? stationAddressLine(station.address, station.city) : strings.routeStationUnseen }}
          </span>
        </span>
        <button
          type="button"
          class="icon-btn"
          :aria-label="strings.removeRouteStation(station.name ?? String(station.stationId))"
          @click="removeRouteStation(station)"
        >
          <Trash2 :size="18" />
        </button>
      </div>
    </div>

    <div class="sub-head">
      <h3 class="sub">{{ strings.queryPointsTitle }}</h3>
      <button type="button" class="btn" @click="openAddPoint"><Plus :size="16" />{{ strings.add }}</button>
    </div>
    <div v-if="queryPoints === null && !listError" class="skeleton" style="height: 120px" />
    <div v-else-if="queryPoints" class="rows">
      <div v-for="point in queryPoints" :key="point.id" class="list-row">
        <span class="list-text">
          <span class="strong">{{ point.label }}</span>
          <span class="hint mono">{{ coordText(point.lat) }}, {{ coordText(point.lon) }}</span>
        </span>
        <UiToggle
          :model-value="point.active"
          :label="strings.queryPointActive"
          class="point-toggle"
          @update:model-value="setActive(point, $event)"
        />
        <button
          type="button"
          class="icon-btn"
          :aria-label="strings.deleteQueryPoint(point.label)"
          @click="askDeletePoint(point)"
        >
          <Trash2 :size="18" />
        </button>
      </div>
    </div>
  </section>

  <UiDialog v-model:open="addStationOpen" :title="strings.addRouteStationTitle" sheet full-height :width="480">
    <div class="tools">
      <label class="search">
        <Search :size="16" class="search-icon" />
        <input
          v-model="stationQuery"
          class="input search-input"
          type="search"
          :placeholder="strings.searchPlaceholder"
          :aria-label="strings.searchPlaceholder"
        />
      </label>
      <button type="button" class="btn" @click="nearby.locate('DIE')">
        <LocateFixed :size="16" />{{ strings.nearMe }}
      </button>
    </div>
    <p v-if="nearby.status.value === 'locating' || nearby.status.value === 'loading'" class="hint">
      {{ strings.locating }}
    </p>
    <p v-else-if="nearby.status.value === 'denied'" class="hint">{{ strings.locationDenied }}</p>
    <p v-else-if="nearby.status.value === 'error'" class="hint">{{ strings.nearbyError }}</p>
    <p v-else-if="nearby.status.value === 'tooMany'" class="hint">{{ strings.nearbyTooMany }}</p>

    <template v-if="nearbyCandidates.length > 0">
      <h3 class="sub">{{ strings.sectionNearby }}</h3>
      <div class="rows">
        <button
          v-for="station in nearbyCandidates"
          :key="`n${station.id}`"
          type="button"
          class="pick-row"
          @click="addRouteStation(station)"
        >
          <span class="strong">{{ station.name }}</span>
          <span class="hint">
            <template v-if="station.distanceKm !== null">{{ strings.distanceKm(station.distanceKm) }} · </template>
            {{ stationAddressLine(station.address, station.city) }}
          </span>
        </button>
      </div>
    </template>

    <h3 class="sub">{{ strings.sectionOther }}</h3>
    <div v-if="prices.stations.status === 'loading' && !prices.stations.data" class="skeleton" style="height: 120px" />
    <p v-else-if="candidates.length === 0" class="hint">{{ strings.noStationsFound }}</p>
    <div v-else class="rows">
      <button
        v-for="station in candidates"
        :key="station.id"
        type="button"
        class="pick-row"
        @click="addRouteStation(station)"
      >
        <span class="strong">{{ station.name }}</span>
        <span class="hint">{{ stationAddressLine(station.address, station.city) }}</span>
      </button>
    </div>
  </UiDialog>

  <UiDialog v-model:open="addPointOpen" :title="strings.addQueryPoint">
    <form id="point-form" class="point-form" novalidate @submit.prevent="savePoint">
      <label class="field">
        {{ strings.fieldLabel }}
        <input v-model="pointLabel" class="input" autofocus :aria-invalid="labelError !== null" />
        <span v-if="labelError" class="field-error">{{ labelError }}</span>
      </label>
      <div class="coords">
        <label class="field">
          {{ strings.fieldLat }}
          <input v-model="pointLat" class="input num" inputmode="decimal" :aria-invalid="latError !== null" />
          <span v-if="latError" class="field-error">{{ latError }}</span>
        </label>
        <label class="field">
          {{ strings.fieldLon }}
          <input v-model="pointLon" class="input num" inputmode="decimal" :aria-invalid="lonError !== null" />
          <span v-if="lonError" class="field-error">{{ lonError }}</span>
        </label>
      </div>
      <button type="button" class="btn" :disabled="locating" @click="useLocation">
        <LocateFixed :size="16" />{{ locating ? strings.locating : strings.useCurrentLocation }}
      </button>
      <p v-if="locationFailed" class="hint">{{ strings.locationDenied }}</p>
    </form>
    <template #actions>
      <button type="button" class="btn" @click="addPointOpen = false">{{ strings.cancel }}</button>
      <button type="submit" form="point-form" class="btn btn-primary">{{ strings.save }}</button>
    </template>
  </UiDialog>

  <UiDialog
    v-model:open="deletePointOpen"
    :title="pointToDelete ? strings.deleteQueryPointTitle(pointToDelete.label) : ''"
    no-close
  >
    <template #actions>
      <button type="button" class="btn" @click="deletePointOpen = false">{{ strings.cancel }}</button>
      <button type="button" class="btn btn-danger" @click="confirmDeletePoint">{{ strings.delete }}</button>
    </template>
  </UiDialog>
</template>

<style scoped>
.section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sub {
  font-family: var(--font-text);
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-2);
  margin-top: 8px;
}

.sub-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
}

.facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px 16px;
  margin: 0;
}

.facts dt {
  font-size: 12px;
  color: var(--ink-3);
}

.facts dd {
  margin: 2px 0 0;
}

.list-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  padding: 4px 0;
}

.list-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}

.strong {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.point-toggle {
  flex: none;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-2);
}

.tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.search {
  position: relative;
  flex: 1 1 200px;
}

.search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--ink-3);
}

.search-input {
  padding-left: 36px;
}

.pick-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  min-height: 52px;
  padding: 8px 4px;
  border: 0;
  background: transparent;
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}

.pick-row:hover {
  background: var(--surface-2);
}

.point-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.coords {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
</style>
