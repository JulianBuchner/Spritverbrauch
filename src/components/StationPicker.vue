<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { LocateFixed, PencilLine, Search, Star } from 'lucide-vue-next'
import type { FuelType, PriceView, StationInfo, StationWithPrice } from '../../server/shared/api.ts'
import { formatMinPrice, formatPriceMilli } from '../domain/format'
import {
  entryStationOf,
  matchesSearch,
  myStations,
  stationAddressLine,
  stationKey,
} from '../domain/stations'
import type { EntryStation } from '../domain/types'
import { useAppStore } from '../store/app'
import { usePriceStore } from '../store/prices'
import { useNearby } from '../composables/useNearby'
import { strings } from '../strings'
import UiDialog from './ui/UiDialog.vue'

// Station picker (SPEC-v2 9.4): sheet on phones, 480 px dialog from 1024 px.
// "Andere Tankstelle eingeben" is a second view inside the same overlay.
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ fuel: FuelType }>()
const emit = defineEmits<{ pick: [station: EntryStation] }>()

const store = useAppStore()
const prices = usePriceStore()
const nearby = useNearby()

const query = ref('')
const mode = ref<'list' | 'manual'>('list')
const manualName = ref('')
const manualAddress = ref('')
const manualAttempted = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  query.value = ''
  mode.value = 'list'
  manualName.value = ''
  manualAddress.value = ''
  manualAttempted.value = false
  nearby.reset()
  void prices.loadCurrent(props.fuel)
})

const known = computed<StationWithPrice[]>(() => prices.currentOf(props.fuel).data?.stations ?? [])
const knownById = computed(() => new Map(known.value.map((s) => [s.id, s])))

function priceText(price: PriceView | undefined): string | null {
  if (!price || price.kind === 'none') return null
  return price.kind === 'exact' ? formatPriceMilli(price.priceMilli) : formatMinPrice(price.minMilli)
}

interface Row {
  key: string
  name: string
  address: string | null
  meta: string | null
  price: string | null
  station: EntryStation
}

function rowOfKnown(s: StationInfo, meta: string | null = null): Row {
  const station = entryStationOf(s)
  return {
    key: stationKey(station),
    name: s.name,
    address: station.address,
    meta,
    price: priceText(knownById.value.get(s.id)?.price),
    station,
  }
}

const mine = computed<Row[]>(() =>
  myStations(store.database.entries).map((used) => ({
    key: used.key,
    name: used.station.name,
    address: used.station.address,
    meta: strings.timesFueled(used.count),
    price:
      used.station.econtrolId === null
        ? null
        : priceText(knownById.value.get(used.station.econtrolId)?.price),
    station: used.station,
  })),
)

const route = computed<Row[]>(() => {
  const taken = new Set(mine.value.map((row) => row.key))
  return known.value
    .filter((s) => s.onRoute)
    .map((s) => rowOfKnown(s))
    .filter((row) => !taken.has(row.key))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
})

const others = computed<Row[]>(() => {
  const taken = new Set([...mine.value, ...route.value].map((row) => row.key))
  return known.value
    .filter((s) => !s.onRoute)
    .map((s) => rowOfKnown(s))
    .filter((row) => !taken.has(row.key))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
})

const nearbyRows = computed<Row[]>(() =>
  (nearby.result.value?.stations ?? []).map((s) => {
    const station = entryStationOf(s)
    return {
      key: `near:${s.id}`,
      name: s.name,
      address: stationAddressLine(s.address, s.city),
      meta: s.distanceKm === null ? null : strings.distanceKm(s.distanceKm),
      price:
        s.priceMilli !== null
          ? formatPriceMilli(s.priceMilli)
          : s.minPriceMilli !== null
            ? formatMinPrice(s.minPriceMilli)
            : null,
      station,
    }
  }),
)

function filtered(rows: Row[]): Row[] {
  return rows.filter((row) => matchesSearch(query.value, [row.name, row.address]))
}

const sections = computed(() => {
  const list: { title: string; rows: Row[] }[] = [
    { title: strings.sectionNearby, rows: filtered(nearbyRows.value) },
    { title: strings.sectionMine, rows: filtered(mine.value) },
    { title: strings.sectionRoute, rows: filtered(route.value) },
  ]
  if (query.value.trim() !== '') list.push({ title: strings.sectionOther, rows: filtered(others.value) })
  return list.filter((section) => section.rows.length > 0)
})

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
      return nearbyRows.value.length === 0 ? strings.nearbyEmpty : null
    default:
      return null
  }
})

function pick(station: EntryStation) {
  emit('pick', station)
  open.value = false
}

function pickManual() {
  manualAttempted.value = true
  const name = manualName.value.trim()
  if (name === '') return
  const address = manualAddress.value.trim()
  pick({ econtrolId: null, name, address: address === '' ? null : address })
}
</script>

<template>
  <UiDialog v-model:open="open" :title="strings.pickerTitle" sheet full-height :width="480">
    <template v-if="mode === 'list'">
      <div class="picker-tools">
        <label class="search">
          <Search :size="16" class="search-icon" />
          <input
            v-model="query"
            class="input search-input"
            type="search"
            :placeholder="strings.searchPlaceholder"
            :aria-label="strings.searchPlaceholder"
          />
        </label>
        <button type="button" class="btn" @click="nearby.locate(fuel)">
          <LocateFixed :size="16" />{{ strings.nearMe }}
        </button>
      </div>
      <p v-if="nearbyMessage" class="hint picker-note">{{ nearbyMessage }}</p>

      <section v-for="section in sections" :key="section.title" class="picker-section">
        <h3 class="picker-section-title">{{ section.title }}</h3>
        <div class="rows">
          <button
            v-for="row in section.rows"
            :key="row.key"
            type="button"
            class="picker-row"
            @click="pick(row.station)"
          >
            <span class="picker-row-main">
              <span class="picker-row-name"
                ><Star
                  v-if="row.station.econtrolId !== null && store.favoriteStationIds.has(row.station.econtrolId)"
                  class="fav"
                  :size="13"
                  fill="currentColor"
                  :aria-label="strings.favorite"
                  role="img"
                />{{ row.name }}</span
              >
              <span v-if="row.address || row.meta" class="hint">
                <template v-if="row.meta">{{ row.meta }}</template>
                <template v-if="row.meta && row.address"> · </template>
                <template v-if="row.address">{{ row.address }}</template>
              </span>
            </span>
            <span v-if="row.price" class="num picker-row-price">{{ row.price }}</span>
          </button>
        </div>
      </section>
      <p v-if="sections.length === 0" class="hint picker-note">{{ strings.noStationsFound }}</p>

      <button type="button" class="btn btn-ghost manual-switch" @click="mode = 'manual'">
        <PencilLine :size="16" />{{ strings.enterOtherStation }}
      </button>
    </template>

    <form v-else class="manual" @submit.prevent="pickManual">
      <label class="field">
        {{ strings.otherStationName }}
        <input
          v-model="manualName"
          class="input"
          autofocus
          :aria-invalid="manualAttempted && manualName.trim() === ''"
        />
        <span v-if="manualAttempted && manualName.trim() === ''" class="field-error">
          {{ strings.errorRequired }}
        </span>
      </label>
      <label class="field">
        {{ strings.otherStationAddress }}
        <input v-model="manualAddress" class="input" />
      </label>
      <div class="manual-actions">
        <button type="button" class="btn" @click="mode = 'list'">{{ strings.backToList }}</button>
        <button type="submit" class="btn btn-primary">{{ strings.useStation }}</button>
      </div>
    </form>
  </UiDialog>
</template>

<style scoped>
.picker-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  position: sticky;
  top: -8px;
  z-index: 1;
  padding: 8px 0;
  margin-top: -8px;
  background: var(--surface);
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

.picker-note {
  margin: 4px 0 8px;
}

.picker-section {
  margin-top: 12px;
}

.picker-section-title {
  font-family: var(--font-text);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: 2px;
}

.picker-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 52px;
  padding: 8px 4px;
  border: 0;
  background: transparent;
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}

.picker-row:hover {
  background: var(--surface-2);
}

.picker-row-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}

.picker-row-name {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.fav {
  margin-right: 5px;
  vertical-align: -1px;
  color: var(--favorite);
}

.picker-row-price {
  flex: none;
  font-weight: 600;
}

.manual-switch {
  margin-top: 12px;
  color: var(--accent-text);
}

.manual {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.manual-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}
</style>
