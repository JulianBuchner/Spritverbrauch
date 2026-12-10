<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { ChevronRight, MapPin, X } from 'lucide-vue-next'
import { entryInstant, isValidTime } from '../../server/shared/time.ts'
import {
  formatLPer100,
  formatMinPrice,
  formatCtDiff,
  formatPriceMilli,
  todayLocalDate,
} from '../domain/format'
import {
  costCentsToInput,
  litersToInput,
  parseCostInput,
  parseLitersInput,
  parseTripKmInput,
} from '../domain/parse'
import { newId } from '../domain/id'
import { ENERGY } from '../domain/energy'
import { matchingStations, paidMilli, stationPreselection } from '../domain/prices'
import { reportedPrice } from '../domain/priceHistory'
import { entryStationOf, recentStations, stationKey } from '../domain/stations'
import type { Entry, EntrySource, EntryStation, EnergyType } from '../domain/types'
import { useAppStore } from '../store/app'
import { usePriceStore } from '../store/prices'
import { useAppHistory } from '../navigation/useAppHistory'
import { fuelOf } from '../composables/usePriceData'
import { strings } from '../strings'
import PageLayout from '../components/shell/PageLayout.vue'
import UiDialog from '../components/ui/UiDialog.vue'
import UiSegmented from '../components/ui/UiSegmented.vue'
import UiToggle from '../components/ui/UiToggle.vue'
import StationPicker from '../components/StationPicker.vue'

// Entry form (SPEC-v2 9.3) for /entry/new (?station=<id>) and /entry/:id.
const store = useAppStore()
const prices = usePriceStore()
const history = useAppHistory()
const route = useRoute()

const routeId = typeof route.params.id === 'string' ? route.params.id : null
const edited = routeId ? (store.database.entries.find((e) => e.id === routeId) ?? null) : null
const isEdit = edited !== null

const activeCars = computed(() => store.carsByPosition.filter((car) => !car.archived))

// Unreachable through the UI (unknown id, or no car to book on): leave like back.
if ((routeId && !edited) || (!edited && activeCars.value.length === 0)) {
  void history.leavePage()
}

function initialCarId(): string {
  if (edited) return edited.carId
  const active = store.activeCar
  if (active && !active.archived) return active.id
  return store.defaultCarId ?? activeCars.value[0]?.id ?? ''
}

function nowHHMM(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const carId = ref(initialCarId())
const car = computed(() => store.database.cars.find((c) => c.id === carId.value) ?? null)
const date = ref(edited?.date ?? todayLocalDate())
const time = ref(edited ? (edited.time ?? '') : nowHHMM())
const source = ref<EntrySource>(edited?.source ?? 'station')
const energyType = ref<EnergyType>(edited?.energyType ?? car.value?.energyTypes[0] ?? 'diesel')
const kmInput = ref(edited ? String(edited.tripKm) : '')
const quantityInput = ref(edited ? litersToInput(edited.quantity) : '')
const costInput = ref(edited ? costCentsToInput(edited.costCents) : '')
const isFull = ref(edited?.isFull ?? true)
const countInStats = ref(edited?.countInStats ?? true)
const note = ref(edited?.note ?? '')

// The car field lists active cars; an edited entry of an archived car keeps its car.
const carOptions = computed(() =>
  store.carsByPosition.filter((c) => !c.archived || c.id === edited?.carId),
)
const showCarField = computed(() => activeCars.value.length > 1)

// A new car brings its main energy type (an edited entry keeps its own until the car changes).
watch(carId, () => {
  if (car.value) energyType.value = car.value.energyTypes[0]
})
const showEnergyField = computed(() => (car.value?.energyTypes.length ?? 0) > 1)
const unit = computed(() => ENERGY[energyType.value].unit)
const fuel = computed(() => fuelOf(energyType.value))

// ---- parsing and validation (v1 9.3) -------------------------------------------
const parsedKm = computed(() => parseTripKmInput(kmInput.value))
const parsedQuantity = computed(() => parseLitersInput(quantityInput.value))
const parsedCost = computed(() => parseCostInput(costInput.value))
const timeValue = computed(() => (isValidTime(time.value) ? time.value : null))
const attempted = ref(false)

function fieldError(raw: string, parsed: number | null, invalid: string): string | null {
  if (!attempted.value || parsed !== null) return null
  return raw.trim() === '' ? strings.errorRequired : invalid
}
const kmError = computed(() => fieldError(kmInput.value, parsedKm.value, strings.errorInteger))
const quantityError = computed(() =>
  fieldError(quantityInput.value, parsedQuantity.value, strings.errorDecimal),
)
const costError = computed(() => fieldError(costInput.value, parsedCost.value, strings.errorDecimal))
const dateError = computed(() => (attempted.value && date.value === '' ? strings.errorDate : null))

// A zero suggests countInStats = false once per field, on blur (v1 9.3).
const zeroHintShown = ref(false)
const zeroSuggestionUsed = { km: false, quantity: false, cost: false }
function suggestExcludeOnBlur(field: keyof typeof zeroSuggestionUsed) {
  const parsed = { km: parsedKm, quantity: parsedQuantity, cost: parsedCost }[field]
  if (parsed.value !== 0 || zeroSuggestionUsed[field]) return
  zeroSuggestionUsed[field] = true
  if (!countInStats.value) return
  countInStats.value = false
  zeroHintShown.value = true
}

// Canister switches countInStats off once, on the first change (SPEC-v2 9.3).
const canisterSuggestionUsed = ref(isEdit)
const canisterHintShown = ref(false)
watch(source, (value) => {
  if (value !== 'canister' || canisterSuggestionUsed.value) return
  canisterSuggestionUsed.value = true
  if (countInStats.value) {
    countInStats.value = false
    canisterHintShown.value = true
  }
})

// ---- price data ------------------------------------------------------------------
const instant = computed(() => (date.value ? entryInstant(date.value, timeValue.value) : null))
const paid = computed(() =>
  parsedQuantity.value !== null && parsedCost.value !== null
    ? paidMilli(parsedCost.value, parsedQuantity.value)
    : null,
)
const current = computed(() => (fuel.value ? prices.currentOf(fuel.value).data : null))
const historyData = computed(() => (fuel.value ? prices.historyOf(fuel.value).data : null))

watch(
  [fuel, instant],
  ([f, t]) => {
    if (!f) return
    void prices.loadCurrent(f)
    if (t !== null) void prices.ensureHistory(f, t)
  },
  { immediate: true },
)

// ---- station (7.5) ---------------------------------------------------------------
const userStation = ref<EntryStation | null>(edited?.station ?? null)
const lastUsed = computed(() =>
  isEdit ? null : (recentStations(store.database.entries, 1)[0]?.station ?? null),
)
const matches = computed<EntryStation[]>(() => {
  const data = historyData.value
  const t = instant.value
  if (!data || t === null || paid.value === null || !current.value) return []
  const byId = new Map(current.value.stations.map((s) => [s.id, s]))
  return matchingStations(data.byStation, data.byStation.keys(), t, paid.value)
    .map((id) => byId.get(id))
    .filter((s) => s !== undefined)
    .map((s) => entryStationOf(s))
})
const preselection = computed(() =>
  stationPreselection({ userChoice: userStation.value, lastUsed: lastUsed.value, matches: matches.value }),
)
const station = computed(() => preselection.value.station)
const chips = computed(() => {
  if (preselection.value.suggestions.length > 0) {
    return { label: strings.stationSuggestions, stations: preselection.value.suggestions }
  }
  return {
    label: strings.recentStationsLabel,
    stations: recentStations(store.database.entries, 3).map((used) => used.station),
  }
})

// ?station=<econtrolId> from "Hier getankt" is the user's choice (7.5).
// It arrives with the price data, so it does not count as an unsaved change.
const stationParam = typeof route.query.station === 'string' ? Number(route.query.station) : NaN
let paramStation: EntryStation | null = null
if (!isEdit && Number.isInteger(stationParam)) {
  const stopParamWatch = watch(
    current,
    (data) => {
      const found = data?.stations.find((s) => s.id === stationParam)
      if (found && paramStation === null) {
        paramStation = entryStationOf(found)
        userStation.value = paramStation
        queueMicrotask(() => stopParamWatch())
      }
    },
    { immediate: true },
  )
}

const pickerOpen = history.overlayModel('station-picker')
function onPick(picked: EntryStation) {
  userStation.value = picked
}

// ---- computed section ------------------------------------------------------------
const consumption = computed(() =>
  parsedKm.value && parsedQuantity.value !== null ? (parsedQuantity.value / parsedKm.value) * 100 : null,
)
const reported = computed(() => {
  const st = station.value
  const t = instant.value
  if (source.value !== 'station' || !st || st.econtrolId === null || t === null) return null
  const changes = historyData.value?.byStation.get(st.econtrolId) ?? []
  const view = current.value?.stations.find((s) => s.id === st.econtrolId)?.price ?? null
  return reportedPrice(changes, t, paid.value, view)
})

// ---- dirty tracking, save, leave ---------------------------------------------------
const saved = ref(false)
function snapshot(): string {
  return JSON.stringify([
    carId.value,
    date.value,
    time.value,
    source.value,
    userStation.value === paramStation ? null : userStation.value,
    kmInput.value,
    quantityInput.value,
    costInput.value,
    isFull.value,
    countInStats.value,
    note.value,
  ])
}
const initialSnapshot = snapshot()
const isDirty = computed(() => !saved.value && snapshot() !== initialSnapshot)

function save() {
  attempted.value = true
  if (
    parsedKm.value === null ||
    parsedQuantity.value === null ||
    parsedCost.value === null ||
    date.value === '' ||
    !car.value
  ) {
    return
  }
  const entry: Entry = {
    id: edited?.id ?? newId(),
    carId: carId.value,
    date: date.value,
    time: timeValue.value,
    energyType: energyType.value,
    source: source.value,
    station: source.value === 'station' ? station.value : null,
    tripKm: parsedKm.value,
    quantity: parsedQuantity.value,
    costCents: parsedCost.value,
    isFull: isFull.value,
    countInStats: countInStats.value,
    note: note.value,
  }
  if (isEdit) store.updateEntry(entry)
  else store.addEntry(entry)
  saved.value = true
  // Leaves like back; a car chosen in the form becomes the active car (v1 9.3).
  void history.leavePage(carId.value)
}

const leaveDialogOpen = history.overlayModel('discard-entry')
const confirmedLeave = ref(false)
onBeforeRouteLeave(() => {
  if (!isDirty.value || confirmedLeave.value) return true
  leaveDialogOpen.value = true
  return false
})
function discardAndLeave() {
  confirmedLeave.value = true
  void history.leavePage()
}

const sourceOptions = [
  { value: 'station' as const, label: strings.sourceStation },
  { value: 'canister' as const, label: strings.sourceCanister },
]

onMounted(() => {
  // Phones: the browser keeps the page scrolled from the list.
  window.scrollTo(0, 0)
})
</script>

<template>
  <PageLayout :title="isEdit ? strings.entryFormTitleEdit : strings.entryFormTitleNew" back>
    <form class="page-body form" novalidate @submit.prevent="save">
      <label v-if="showCarField" class="field">
        {{ strings.fieldCar }}
        <select v-model="carId" class="input">
          <option v-for="option in carOptions" :key="option.id" :value="option.id">
            {{ option.name }}
          </option>
        </select>
      </label>

      <div class="row-2">
        <label class="field">
          {{ strings.fieldDate }}
          <input v-model="date" class="input" type="date" required :aria-invalid="dateError !== null" />
          <span v-if="dateError" class="field-error">{{ dateError }}</span>
        </label>
        <label class="field">
          {{ strings.fieldTime }}
          <span class="time-wrap">
            <input v-model="time" class="input" type="time" />
            <button
              v-if="time !== ''"
              type="button"
              class="icon-btn time-clear"
              :aria-label="strings.clearTime"
              @click="time = ''"
            >
              <X :size="16" />
            </button>
          </span>
        </label>
      </div>

      <div class="field">
        {{ strings.fieldSource }}
        <UiSegmented v-model="source" :options="sourceOptions" :label="strings.fieldSource" class="full" />
        <span v-if="canisterHintShown" class="hint">{{ strings.canisterHint }}</span>
      </div>

      <div v-if="source === 'station'" class="field">
        {{ strings.fieldStation }}
        <button type="button" class="station-field" @click="pickerOpen = true">
          <MapPin :size="18" class="station-icon" />
          <span class="station-text">
            <template v-if="station">
              <span class="station-name">{{ station.name }}</span>
              <span v-if="station.address" class="hint">{{ station.address }}</span>
            </template>
            <span v-else class="muted">{{ strings.chooseStation }}</span>
          </span>
          <ChevronRight :size="18" class="station-icon" />
        </button>
        <span v-if="preselection.reason === 'match'" class="hint good">{{ strings.stationMatchHint }}</span>
        <span v-if="chips.stations.length > 0" class="chips">
          <span class="hint">{{ chips.label }}</span>
          <button
            v-for="chip in chips.stations"
            :key="stationKey(chip)"
            type="button"
            class="chip"
            :aria-pressed="station !== null && stationKey(station) === stationKey(chip)"
            @click="userStation = chip"
          >
            {{ chip.name }}
          </button>
        </span>
      </div>

      <label v-if="showEnergyField && car" class="field">
        {{ strings.fieldEnergyType }}
        <select v-model="energyType" class="input">
          <option v-for="type in car.energyTypes" :key="type" :value="type">
            {{ ENERGY[type].label }}
          </option>
        </select>
      </label>

      <div class="row-3">
        <label class="field">
          {{ strings.fieldTripKm }}
          <input
            v-model="kmInput"
            class="input num"
            inputmode="numeric"
            :aria-invalid="kmError !== null"
            @blur="suggestExcludeOnBlur('km')"
          />
          <span v-if="kmError" class="field-error">{{ kmError }}</span>
        </label>
        <label class="field">
          {{ strings.fieldQuantity(unit) }}
          <input
            v-model="quantityInput"
            class="input num"
            inputmode="decimal"
            :aria-invalid="quantityError !== null"
            @blur="suggestExcludeOnBlur('quantity')"
          />
          <span v-if="quantityError" class="field-error">{{ quantityError }}</span>
        </label>
        <label class="field">
          {{ strings.fieldCost }}
          <input
            v-model="costInput"
            class="input num"
            inputmode="decimal"
            :aria-invalid="costError !== null"
            @blur="suggestExcludeOnBlur('cost')"
          />
          <span v-if="costError" class="field-error">{{ costError }}</span>
        </label>
      </div>

      <div class="card toggles">
        <UiToggle v-model="isFull" :label="strings.fieldIsFull" />
        <UiToggle v-model="countInStats" :label="strings.fieldCountInStats" />
        <p v-if="zeroHintShown" class="hint">{{ strings.zeroValueHint }}</p>
      </div>

      <label class="field">
        {{ strings.fieldNote }}
        <textarea v-model="note" class="input" rows="2" />
      </label>

      <section class="card computed">
        <h2 class="computed-title">{{ strings.computedTitle }}</h2>
        <div class="computed-row">
          <span class="muted">{{ strings.paidPerUnit }}</span>
          <span class="num">{{ formatPriceMilli(paid) }}<span class="unit">€/{{ unit }}</span></span>
        </div>
        <div v-if="source === 'station' && fuel" class="computed-row">
          <span class="muted">
            {{ timeValue ? strings.reportedAt(timeValue) : strings.reportedNoTime }}
          </span>
          <span v-if="!timeValue" class="hint">{{ strings.reportedNeedsTime }}</span>
          <span v-else-if="!reported || reported.kind === 'none'" class="hint">
            {{ strings.noPriceKnown }}
          </span>
          <span v-else-if="reported.kind === 'min'" class="num dim">
            {{ formatMinPrice(reported.minMilli) }}
          </span>
          <span v-else class="num">
            {{ formatPriceMilli(reported.priceMilli) }}
            <span v-if="reported.fits" class="good">· {{ strings.priceFits }}</span>
            <span
              v-else-if="reported.diffMilli !== null"
              :class="reported.diffMilli > 0 ? 'warn' : 'good'"
              >· {{ formatCtDiff(reported.diffMilli) }}</span
            >
          </span>
        </div>
        <div class="computed-row">
          <span class="muted">{{ strings.consumptionOfFill }}</span>
          <span class="num">{{ formatLPer100(consumption) }}<span class="unit">l/100km</span></span>
        </div>
      </section>

      <div class="save-bar">
        <button type="submit" class="btn btn-primary btn-block">{{ strings.save }}</button>
      </div>
    </form>
  </PageLayout>

  <StationPicker v-if="fuel" v-model:open="pickerOpen" :fuel="fuel" @pick="onPick" />

  <UiDialog v-model:open="leaveDialogOpen" :title="strings.discardTitle" no-close>
    <p>{{ strings.discardMessage }}</p>
    <template #actions>
      <button type="button" class="btn" @click="leaveDialogOpen = false">{{ strings.cancel }}</button>
      <button type="button" class="btn btn-danger" @click="discardAndLeave">{{ strings.discard }}</button>
    </template>
  </UiDialog>
</template>

<style scoped>
/* 640 px of content; the save button below has the same width. */
.form {
  max-width: calc(640px + 2 * var(--page-pad));
  gap: 16px;
  padding-bottom: 104px;
}

.row-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.row-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.time-wrap {
  position: relative;
  display: block;
}

.time-clear {
  position: absolute;
  right: 0;
  top: 0;
  color: var(--ink-3);
}

.full {
  display: flex;
  width: 100%;
}

.station-field {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 52px;
  padding: 6px 10px;
  border-radius: var(--radius-card);
  border: 1px solid var(--border-strong);
  background: var(--input);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}

.station-icon {
  flex: none;
  color: var(--ink-3);
}

.station-text {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  font-size: 14px;
}

.station-name {
  font-weight: 600;
  color: var(--ink);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
}

.toggles {
  display: flex;
  flex-direction: column;
  padding: 4px 14px;
}

.computed {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.computed-title {
  font-size: 13px;
  color: var(--ink-2);
}

.computed-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 12px;
}

.unit {
  font-family: var(--font-text);
  font-size: 0.85em;
  color: var(--ink-2);
}

.dim {
  color: var(--ink-3);
}

.save-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 15;
  padding: 12px var(--page-pad) calc(12px + env(safe-area-inset-bottom));
  background: linear-gradient(transparent, var(--bg) 30%);
}

.save-bar .btn-block {
  max-width: 640px;
}

@media (min-width: 1024px) {
  .save-bar {
    left: var(--sidebar-width);
  }
}
</style>
