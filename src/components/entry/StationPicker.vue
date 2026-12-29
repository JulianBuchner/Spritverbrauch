<script setup lang="ts">
/**
 * Choice of the station for an entry (SPEC-v2 9.4): my own stations first, then those at the commute,
 * with a search word all known ones, on request those nearby. A free name is a second view of the same
 * sheet.
 */
import { computed, ref, watch } from 'vue'
import type { FuelType, PriceView, StationInfo } from '../../../server/shared/api.ts'
import AppIcon from '@/components/ui/AppIcon.vue'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import FormField from '@/components/ui/FormField.vue'
import SearchField from '@/components/ui/SearchField.vue'
import { useHasHover } from '@/composables/useMediaQuery'
import { useNearby } from '@/data/useNearby'
import { nearbyAsStation } from '@/domain/priceHistory'
import { entryStationOf, matchesSearch, myStations, stationKey } from '@/domain/stations'
import type { EntryStation } from '@/domain/types'
import { t } from '@/i18n'
import { formatNumber } from '@/i18n/format'
import { useAppStore } from '@/stores/app'
import { usePriceStore } from '@/stores/prices'
import PriceValue from '../prices/PriceValue.vue'

const props = defineProps<{ open: boolean; fuel: FuelType }>()
const emit = defineEmits<{ close: []; pick: [station: EntryStation] }>()

const store = useAppStore()
const prices = usePriceStore()
const nearby = useNearby()
const hasHover = useHasHover()

const search = ref('')
const isFree = ref(false)
const name = ref('')
const address = ref('')
const tried = ref(false)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    search.value = ''
    isFree.value = false
    name.value = ''
    address.value = ''
    tried.value = false
    nearby.reset()
    void prices.loadCurrent(props.fuel)
  },
)

interface Row {
  key: string
  station: EntryStation
  /** "12× getankt" or the distance. */
  note: string | null
  price: PriceView | null
}

const known = computed(() => prices.currentOf(props.fuel).data?.stations ?? [])
const priceOf = computed(() => new Map(known.value.map((s) => [s.id, s.price])))

const mine = computed<Row[]>(() =>
  myStations(store.database.entries).map(({ key, station, count }) => ({
    key,
    station,
    note: t('station.used', { count }),
    price: station.econtrolId === null ? null : (priceOf.value.get(station.econtrolId) ?? null),
  })),
)

function rowsOf(stations: readonly StationInfo[], taken: readonly Row[]): Row[] {
  const keys = new Set(taken.map((row) => row.key))
  return stations
    .map((s) => ({
      key: stationKey(entryStationOf(s)),
      station: entryStationOf(s),
      note: null,
      price: priceOf.value.get(s.id) ?? null,
    }))
    .filter((row) => !keys.has(row.key))
    .sort((a, b) => a.station.name.localeCompare(b.station.name, 'de'))
}
const route = computed(() =>
  rowsOf(
    known.value.filter((s) => s.onRoute),
    mine.value,
  ),
)
const others = computed(() =>
  rowsOf(
    known.value.filter((s) => !s.onRoute),
    [...mine.value, ...route.value],
  ),
)
const live = computed<Row[]>(() => {
  const { result } = nearby
  return (result.value?.stations ?? []).map((s) => ({
    key: `live:${s.id}`,
    station: entryStationOf(s),
    note: s.distanceKm === null ? null : t('unit.km', { value: formatNumber(s.distanceKm, 1) }),
    price: nearbyAsStation(s, result.value!.fetchedAt).price,
  }))
})

const sections = computed(() => {
  const hits = (rows: Row[]) =>
    rows.filter(({ station }) => matchesSearch(search.value, [station.name, station.address]))
  return [
    { title: t('station.nearby'), rows: hits(live.value) },
    { title: t('station.mine'), rows: hits(mine.value) },
    { title: t('station.route'), rows: hits(route.value) },
    { title: t('station.others'), rows: search.value.trim() ? hits(others.value) : [] },
  ].filter(({ rows }) => rows.length)
})

const isFavorite = ({ econtrolId }: EntryStation) =>
  econtrolId !== null && store.favoriteStationIds.has(econtrolId)

function pick(station: EntryStation) {
  emit('pick', station)
  emit('close')
}

function useFree() {
  tried.value = true
  if (!name.value.trim()) return
  pick({ econtrolId: null, name: name.value.trim(), address: address.value.trim() || null })
}
</script>

<template>
  <BaseSheet
    :open="open"
    :title="t(isFree ? 'station.enter' : 'entry.chooseStation')"
    @close="emit('close')"
  >
    <template v-if="!isFree">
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
          @click="nearby.locate(fuel)"
        >
          <AppIcon name="locate" />
        </button>
      </div>
      <p v-if="nearby.message.value" class="muted small" role="status">
        {{ nearby.message.value }}
      </p>

      <section v-for="section in sections" :key="section.title">
        <h3 class="label">{{ section.title }}</h3>
        <ul class="list list-divided" role="list">
          <li v-for="row in section.rows" :key="row.key">
            <button type="button" class="list-row pick-row" @click="pick(row.station)">
              <span class="list-row-main">
                <span class="row name">
                  <AppIcon v-if="isFavorite(row.station)" name="star-filled" :size="14" />
                  <span class="list-row-title">{{ row.station.name }}</span>
                </span>
                <span class="list-row-sub">
                  {{ [row.note, row.station.address].filter(Boolean).join(' · ') }}
                </span>
              </span>
              <PriceValue v-if="row.price && row.price.kind !== 'none'" :price="row.price" />
            </button>
          </li>
        </ul>
      </section>
      <p v-if="!sections.length" class="muted small">{{ t('station.none') }}</p>
      <button type="button" class="btn" @click="isFree = true">
        <AppIcon name="edit" />
        {{ t('station.enter') }}
      </button>
    </template>

    <form v-else id="free-station" class="stack-lg" novalidate @submit.prevent="useFree">
      <FormField
        v-slot="f"
        :label="t('station.name')"
        :error="tried && !name.trim() ? 'required' : undefined"
      >
        <input v-bind="f" v-model="name" class="input" autocomplete="off" />
      </FormField>
      <FormField v-slot="f" :label="t('station.address')">
        <input v-bind="f" v-model="address" class="input" autocomplete="off" />
      </FormField>
    </form>
    <template v-if="isFree" #footer>
      <button type="button" class="btn" @click="isFree = false">{{ t('station.toList') }}</button>
      <button type="submit" form="free-station" class="btn btn-primary">
        {{ t('station.use') }}
      </button>
    </template>
  </BaseSheet>
</template>

<style scoped>
.tools {
  display: flex;
  gap: var(--space-2);
}

.name .icon {
  flex: none;
  color: var(--accent-ink);
}
</style>
