<script setup lang="ts">
/**
 * Entry form (SPEC-v2 9.3), new (`?station=<id>` from "Hier getankt") or for an existing entry. Narrow
 * and centred. Saving and going back lead to the page it was opened from.
 */
import { computed, nextTick, reactive, ref, shallowRef, watch } from 'vue'
import type { FieldError } from '@shared/base'
import { entryInstant, isValidTime } from '../../server/shared/time.ts'
import BestDiff from '@/components/entry/BestDiff.vue'
import StationPicker from '@/components/entry/StationPicker.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import FormField from '@/components/ui/FormField.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { useUnsavedGuard } from '@/composables/useUnsavedGuard'
import { fuelOf } from '@/data/usePriceData'
import { ENERGY } from '@/domain/energy'
import { todayLocalDate } from '@/domain/format'
import { newId } from '@/domain/id'
import {
  costCentsToInput,
  litersToInput,
  parseCostInput,
  parseLitersInput,
  parseTripKmInput,
} from '@/domain/parse'
import { reportedPrice } from '@/domain/priceHistory'
import { matchingStations, paidMilli, stationPreselection } from '@/domain/prices'
import { entryStationOf, recentStations, stationKey } from '@/domain/stations'
import type { Entry, EntrySource, EntryStation } from '@/domain/types'
import { t } from '@/i18n'
import { lPer100, minPrice, pricePerLiter, typed } from '@/lib/format'
import { leaveForm } from '@/navigation/appHistory'
import { goBack } from '@/router'
import { useAppStore } from '@/stores/app'
import { usePriceStore } from '@/stores/prices'
import { useUiStore } from '@/stores/ui'

const props = defineProps<{
  id?: string
  /** E-Control id of the station to start with. */
  stationId?: number | null
}>()

const store = useAppStore()
const prices = usePriceStore()
const ui = useUiStore()

/** As it was when the form opened: a change from another device must not overwrite the typing. */
const entry = props.id ? (store.database.entries.find((e) => e.id === props.id) ?? null) : null

const activeCars = computed(() => store.carsByPosition.filter((car) => !car.archived))
/** An entry of an archived car keeps its car. */
const carOptions = computed(() =>
  store.carsByPosition.filter((car) => !car.archived || car.id === entry?.carId),
)

function firstCarId(): string {
  if (entry) return entry.carId
  const { activeCar } = store
  if (activeCar && !activeCar.archived) return activeCar.id
  return store.defaultCarId ?? activeCars.value[0]?.id ?? ''
}

function timeNow(): string {
  const now = new Date()
  return [now.getHours(), now.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
}

const form = reactive({
  carId: firstCarId(),
  date: entry?.date ?? todayLocalDate(),
  time: entry ? (entry.time ?? '') : timeNow(),
  source: entry?.source ?? ('station' as EntrySource),
  km: entry ? String(entry.tripKm) : '',
  quantity: entry ? typed(litersToInput(entry.quantity)) : '',
  cost: entry ? typed(costCentsToInput(entry.costCents)) : '',
  isFull: entry?.isFull ?? true,
  countInStats: entry?.countInStats ?? true,
  note: entry?.note ?? '',
})
const car = computed(() => store.database.cars.find((c) => c.id === form.carId) ?? null)
const energy = ref(entry?.energyType ?? car.value?.energyTypes[0] ?? 'diesel')
// Another car brings its own energy type.
watch(
  () => form.carId,
  () => {
    if (car.value) energy.value = car.value.energyTypes[0]
  },
)
const unit = computed(() => ENERGY[energy.value].unit)
const fuel = computed(() => fuelOf(energy.value))

/* ---- What was typed ---- */

const tripKm = computed(() => parseTripKmInput(form.km))
const amount = computed(() => parseLitersInput(form.quantity))
const costCents = computed(() => parseCostInput(form.cost))
const time = computed(() => (isValidTime(form.time) ? form.time : null))

const tried = ref(false)
const errorOf = (text: string, value: number | null, wrong: FieldError) =>
  !tried.value || value !== null ? undefined : text.trim() ? wrong : 'required'
const errors = computed(() => ({
  date: tried.value && !form.date ? ('required' as const) : undefined,
  km: errorOf(form.km, tripKm.value, 'whole_number'),
  quantity: errorOf(form.quantity, amount.value, 'number'),
  cost: errorOf(form.cost, costCents.value, 'number'),
}))

/* ---- Suggestions for "In Statistik aufnehmen" ---- */

/** Why it was switched off just now. */
const hint = ref<'zero' | 'canister' | null>(null)
const zeroSeen = new Set<string>()

/** A 0 suggests it once per field, when the field is left (v1 9.3). */
function onLeave(field: 'km' | 'quantity' | 'cost') {
  const value = { km: tripKm, quantity: amount, cost: costCents }[field].value
  if (value !== 0 || zeroSeen.has(field)) return
  zeroSeen.add(field)
  if (!form.countInStats) return
  form.countInStats = false
  hint.value = 'zero'
}

/** A canister does it once, at the first change (SPEC-v2 9.3). */
let canisterSeen = entry !== null
watch(
  () => form.source,
  (source) => {
    if (source !== 'canister' || canisterSeen) return
    canisterSeen = true
    if (!form.countInStats) return
    form.countInStats = false
    hint.value = 'canister'
  },
)

/* ---- Prices of the moment ---- */

const instant = computed(() => (form.date ? entryInstant(form.date, time.value) : null))
const paid = computed(() =>
  amount.value !== null && costCents.value !== null
    ? paidMilli(costCents.value, amount.value)
    : null,
)
const current = computed(() => (fuel.value ? prices.currentOf(fuel.value).data : null))
const changes = computed(() =>
  fuel.value ? (prices.historyOf(fuel.value).data?.byStation ?? null) : null,
)
watch(
  [fuel, instant],
  ([type, at]) => {
    if (!type) return
    void prices.loadCurrent(type)
    if (at !== null) void prices.ensureHistory(type, at)
  },
  { immediate: true },
)

/* ---- Station (SPEC-v2 7.5) ---- */

/** Shallow, because `plain` below compares it with the station of the address itself. */
const chosen = shallowRef<EntryStation | null>(entry?.station ?? null)
const lastUsed = computed(() =>
  entry ? null : (recentStations(store.database.entries, 1)[0]?.station ?? null),
)
const matches = computed<EntryStation[]>(() => {
  if (!changes.value || instant.value === null || paid.value === null || !current.value) return []
  const byId = new Map(current.value.stations.map((s) => [s.id, s]))
  return matchingStations(changes.value, changes.value.keys(), instant.value, paid.value).flatMap(
    (id) => {
      const found = byId.get(id)
      return found ? [entryStationOf(found)] : []
    },
  )
})
const preselection = computed(() =>
  stationPreselection({
    userChoice: chosen.value,
    lastUsed: lastUsed.value,
    matches: matches.value,
  }),
)
const station = computed(() => preselection.value.station)
const suggestions = computed(() => {
  const several = preselection.value.suggestions
  return several.length
    ? { label: t('entry.stationMatches'), stations: several }
    : {
        label: t('entry.recentStations'),
        stations: recentStations(store.database.entries, 3).map((used) => used.station),
      }
})

// The station of the address counts as chosen. It comes with the prices, so it is no unsaved input.
let given: EntryStation | null = null
if (!entry && props.stationId) {
  watch(
    current,
    (data) => {
      const found = given ? null : data?.stations.find((s) => s.id === props.stationId)
      if (found) chosen.value = given = entryStationOf(found)
    },
    { immediate: true },
  )
}

const picking = ref(false)

/* ---- Calculated ---- */

const consumption = computed(() =>
  tripKm.value && amount.value !== null ? (amount.value / tripKm.value) * 100 : null,
)
const reported = computed(() => {
  const id = station.value?.econtrolId ?? null
  if (form.source !== 'station' || id === null || instant.value === null) return null
  const view = current.value?.stations.find((s) => s.id === id)?.price ?? null
  return reportedPrice(changes.value?.get(id) ?? [], instant.value, paid.value, view)
})

/* ---- Saving ---- */

const plain = () =>
  JSON.stringify([form, energy.value, chosen.value === given ? null : chosen.value])
const initial = ref(plain())
useUnsavedGuard(() => plain() !== initial.value)

const formEl = ref<HTMLFormElement | null>(null)

async function save() {
  tried.value = true
  if (
    tripKm.value === null ||
    amount.value === null ||
    costCents.value === null ||
    !form.date ||
    !car.value
  ) {
    await nextTick()
    formEl.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  const saved: Entry = {
    id: entry?.id ?? newId(),
    carId: form.carId,
    date: form.date,
    time: time.value,
    energyType: energy.value,
    source: form.source,
    station: form.source === 'station' ? station.value : null,
    tripKm: tripKm.value,
    quantity: amount.value,
    costCents: costCents.value,
    isFull: form.isFull,
    countInStats: form.countInStats,
    note: form.note,
  }
  if (entry) store.updateEntry(saved)
  else store.addEntry(saved)
  initial.value = plain()
  ui.toast(t('common.saved'), { kind: 'success' })
  // A car chosen in the form becomes the one on show (v1 9.3).
  await leaveForm(form.carId)
}

async function remove() {
  initial.value = plain()
  await leaveForm()
  store.deleteEntry(entry!.id)
}
</script>

<template>
  <div class="page page-narrow">
    <PageHeader :title="t(id ? 'entry.edit' : 'entry.new')" />

    <EmptyState v-if="id && !entry" icon="list" :title="t('error.not_found')">
      <RouterLink class="btn btn-primary" to="/log">{{ t('nav.log') }}</RouterLink>
    </EmptyState>
    <EmptyState
      v-else-if="!entry && !activeCars.length"
      icon="car"
      :title="t('cars.none')"
      :text="t('cars.noneText')"
    >
      <RouterLink class="btn btn-primary" to="/einstellungen">
        {{ t('settings.title') }}
      </RouterLink>
    </EmptyState>

    <form v-else ref="formEl" class="form" novalidate @submit.prevent="save">
      <div class="form-fields">
        <FormField
          v-if="activeCars.length > 1 || (entry && carOptions.length > 1)"
          v-slot="f"
          class="is-wide"
          :label="t('nav.car')"
        >
          <select v-bind="f" v-model="form.carId" class="select">
            <option v-for="option in carOptions" :key="option.id" :value="option.id">
              {{ option.name }}
            </option>
          </select>
        </FormField>

        <div class="is-wide pair">
          <FormField v-slot="f" :label="t('entry.date')" :error="errors.date">
            <input v-bind="f" v-model="form.date" class="input" type="date" required />
          </FormField>
          <FormField v-slot="f" :label="t('entry.time')">
            <div class="time">
              <input v-bind="f" v-model="form.time" class="input" type="time" />
              <button
                v-if="form.time"
                type="button"
                class="btn btn-icon btn-ghost"
                :aria-label="t('entry.clearTime')"
                :title="t('entry.clearTime')"
                @click="form.time = ''"
              >
                <AppIcon name="close" :size="18" />
              </button>
            </div>
          </FormField>
        </div>

        <FormField class="is-wide" group :label="t('entry.source')">
          <SegmentedControl
            v-model="form.source"
            :label="t('entry.source')"
            :options="[
              { value: 'station', label: t('entry.station'), icon: 'fuel' },
              { value: 'canister', label: t('log.canister') },
            ]"
          />
        </FormField>

        <FormField
          v-if="form.source === 'station'"
          class="is-wide"
          group
          :label="t('entry.station')"
        >
          <button type="button" class="input station" @click="picking = true">
            <AppIcon name="pin" />
            <span class="list-row-main">
              <template v-if="station">
                <span class="list-row-title">{{ station.name }}</span>
                <span v-if="station.address" class="list-row-sub">{{ station.address }}</span>
              </template>
              <span v-else class="muted">{{ t('entry.chooseStation') }}</span>
            </span>
            <AppIcon name="chevron-right" :size="18" />
          </button>
          <p v-if="preselection.reason === 'match'" class="small good">
            {{ t('entry.stationMatch') }}
          </p>
          <div v-if="suggestions.stations.length" class="row-wrap">
            <span class="muted small">{{ suggestions.label }}</span>
            <button
              v-for="s in suggestions.stations"
              :key="stationKey(s)"
              type="button"
              class="chip"
              :aria-pressed="!!station && stationKey(station) === stationKey(s)"
              @click="chosen = s"
            >
              <span class="ellipsis">{{ s.name }}</span>
            </button>
          </div>
        </FormField>

        <FormField
          v-if="car && car.energyTypes.length > 1"
          v-slot="f"
          class="is-wide"
          :label="t('entry.kind')"
        >
          <select v-bind="f" v-model="energy" class="select">
            <option v-for="type in car.energyTypes" :key="type" :value="type">
              {{ t(`energy.${type}`) }}
            </option>
          </select>
        </FormField>

        <div class="is-wide triple">
          <FormField v-slot="f" :label="t('entry.km')" :error="errors.km">
            <input
              v-bind="f"
              v-model="form.km"
              class="input tabular"
              inputmode="numeric"
              autocomplete="off"
              @blur="onLeave('km')"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="unit === 'l' ? t('entry.liters') : unit"
            :error="errors.quantity"
          >
            <input
              v-bind="f"
              v-model="form.quantity"
              class="input tabular"
              inputmode="decimal"
              autocomplete="off"
              @blur="onLeave('quantity')"
            />
          </FormField>
          <FormField v-slot="f" :label="t('entry.cost')" :error="errors.cost">
            <input
              v-bind="f"
              v-model="form.cost"
              class="input tabular"
              inputmode="decimal"
              autocomplete="off"
              @blur="onLeave('cost')"
            />
          </FormField>
        </div>

        <!-- Calculated while typing. -->
        <dl class="is-wide pairs">
          <div>
            <dt>{{ t('entry.paid') }}</dt>
            <dd class="tabular">{{ pricePerLiter(paid) }}</dd>
          </div>
          <div v-if="form.source === 'station' && fuel">
            <dt>{{ time ? t('entry.reportedAt', { time }) : t('entry.reported') }}</dt>
            <dd v-if="!time" class="muted">{{ t('entry.needsTime') }}</dd>
            <dd v-else-if="!reported || reported.kind === 'none'" class="muted">
              {{ t('entry.noPrice') }}
            </dd>
            <dd v-else-if="reported.kind === 'min'" class="tabular muted">
              {{ minPrice(reported.minMilli) }}
            </dd>
            <dd v-else class="tabular">
              {{ pricePerLiter(reported.priceMilli) }}
              <span v-if="reported.fits" class="good">· {{ t('entry.fits') }}</span>
              <template v-else-if="reported.diffMilli !== null">
                · <BestDiff :diff="reported.diffMilli" />
              </template>
            </dd>
          </div>
          <div>
            <dt>{{ t('entry.consumption') }}</dt>
            <dd class="tabular">{{ lPer100(consumption) }}</dd>
          </div>
        </dl>

        <div class="is-wide">
          <label class="checkbox">
            <input v-model="form.isFull" type="checkbox" />
            {{ t('entry.isFull') }}
          </label>
          <br />
          <label class="checkbox">
            <input v-model="form.countInStats" type="checkbox" />
            {{ t('entry.countInStats') }}
          </label>
          <p v-if="hint" class="muted small" role="status">
            {{ t(hint === 'zero' ? 'entry.zeroHint' : 'entry.canisterHint') }}
          </p>
        </div>

        <FormField v-slot="f" class="is-wide" :label="t('entry.note')">
          <textarea v-bind="f" v-model="form.note" class="textarea" />
        </FormField>
      </div>

      <div class="form-actions">
        <button v-if="entry" type="button" class="btn btn-danger-ghost delete" @click="remove">
          <AppIcon name="trash" />
          {{ t('common.delete') }}
        </button>
        <button type="button" class="btn" @click="goBack('/log')">{{ t('common.cancel') }}</button>
        <button type="submit" class="btn btn-primary">{{ t('common.save') }}</button>
      </div>
    </form>

    <StationPicker
      v-if="fuel"
      :open="picking"
      :fuel="fuel"
      @close="picking = false"
      @pick="chosen = $event"
    />
  </div>
</template>

<style scoped>
.pair,
.triple {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4);
}

/* Three short numbers stand side by side on phones too (SPEC-v2 9.3). */
.triple {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: start;
}

.triple :deep(.label) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 639.98px) {
  .triple {
    gap: var(--space-2);
  }
}

.time {
  position: relative;
}

.time .btn {
  position: absolute;
  inset: 0 0 0 auto;
  color: var(--muted);
}

/* The browser's own clock button would lie below the cross. */
.time:has(.btn) .input {
  padding-right: 44px;
}

.station {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: 56px;
  text-align: left;
}

.station .icon {
  flex: none;
  color: var(--muted);
}

.good {
  color: var(--success-ink);
}

.delete {
  margin-right: auto;
}
</style>
