<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ENERGY, UI_DRIVETRAINS, UI_ENERGY_TYPES } from '../domain/energy'
import type { Car, Drivetrain, EnergyType } from '../domain/types'
import { useAppStore } from '../store/app'
import type { CarFields } from '../store/app'
import { strings } from '../strings'
import UiDialog from './ui/UiDialog.vue'
import UiSegmented from './ui/UiSegmented.vue'
import UiToggle from './ui/UiToggle.vue'

// Create/edit dialog for a car (SPEC-v2 9.7). Changing the energy type of a
// car with entries asks a follow-up question as a second step in the same
// dialog (SPEC-v2 4.1, 9.0: one overlay).
const props = defineProps<{ car: Car | null }>()
const open = defineModel<boolean>('open', { required: true })

const store = useAppStore()

const name = ref('')
const drivetrain = ref<Drivetrain>('ice')
const energyType = ref<EnergyType>('diesel')
const isDefault = ref(false)
const archived = ref(false)
const showValidation = ref(false)
const step = ref<'form' | 'energy'>('form')

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = props.car?.name ?? ''
  drivetrain.value = props.car?.drivetrain ?? 'ice'
  energyType.value = props.car?.energyTypes[0] ?? 'diesel'
  isDefault.value = props.car?.isDefault ?? false
  archived.value = props.car?.archived ?? false
  showValidation.value = false
  step.value = 'form'
})

// An archived car cannot be the default (SPEC-v2 4).
watch(archived, (value) => {
  if (value) isDefault.value = false
})

// The v2 UI offers only some drivetrains and energy types; a car that has
// another one (imported) keeps it as an extra option.
const drivetrainOptions = computed(() => {
  const values = new Set<Drivetrain>([...UI_DRIVETRAINS, ...(props.car ? [props.car.drivetrain] : [])])
  return [...values].map((value) => ({ value, label: strings.drivetrainLabel[value] }))
})
const energyOptions = computed(() => {
  const values = new Set<EnergyType>([...UI_ENERGY_TYPES, ...(props.car ? [props.car.energyTypes[0]] : [])])
  return [...values].map((value) => ({ value, label: ENERGY[value].label }))
})

const nameError = computed(() =>
  showValidation.value && name.value.trim().length === 0 ? strings.carNameRequired : null,
)
const entryCount = computed(() => (props.car ? store.entryCountOfCar(props.car.id) : 0))

function fields(): CarFields {
  const rest = props.car ? props.car.energyTypes.filter((type) => type !== energyType.value) : []
  return {
    name: name.value.trim(),
    drivetrain: drivetrain.value,
    // v2: the main energy type is the first; further ones (never set by the v2 UI) stay.
    energyTypes: [energyType.value, ...rest],
    isDefault: isDefault.value,
    archived: archived.value,
  }
}

function save() {
  if (name.value.trim().length === 0) {
    showValidation.value = true
    return
  }
  if (!props.car) {
    store.addCar(fields())
    open.value = false
    return
  }
  if (energyType.value !== props.car.energyTypes[0] && entryCount.value > 0) {
    step.value = 'energy'
    return
  }
  store.updateCar(props.car.id, fields())
  open.value = false
}

function finish(convertEntries: boolean) {
  if (props.car) store.updateCar(props.car.id, fields(), convertEntries)
  open.value = false
}
</script>

<template>
  <UiDialog
    v-model:open="open"
    :title="step === 'energy' ? strings.energyChangeTitle : car ? strings.editCar : strings.addCar"
  >
    <form v-if="step === 'form'" id="car-form" class="car-form" novalidate @submit.prevent="save">
      <label class="field">
        {{ strings.carName }}
        <input v-model="name" class="input" autofocus :aria-invalid="nameError !== null" />
        <span v-if="nameError" class="field-error">{{ nameError }}</span>
      </label>
      <div class="field">
        {{ strings.fieldDrivetrain }}
        <UiSegmented v-model="drivetrain" :options="drivetrainOptions" :label="strings.fieldDrivetrain" class="full" />
      </div>
      <div class="field">
        {{ strings.fieldEnergyTypes }}
        <UiSegmented v-model="energyType" :options="energyOptions" :label="strings.fieldEnergyTypes" class="full" />
      </div>
      <div>
        <UiToggle v-model="isDefault" :label="strings.defaultCar" :class="{ disabled: archived }" />
        <UiToggle v-model="archived" :label="strings.fieldArchived" :hint="strings.archivedHint" />
      </div>
    </form>
    <p v-else>{{ strings.energyChangeQuestion(entryCount, ENERGY[energyType].label) }}</p>

    <template #actions>
      <template v-if="step === 'form'">
        <button type="button" class="btn" @click="open = false">{{ strings.cancel }}</button>
        <button type="submit" form="car-form" class="btn btn-primary">{{ strings.save }}</button>
      </template>
      <div v-else class="energy-actions">
        <button type="button" class="btn btn-primary" @click="finish(true)">
          {{ strings.energyChangeAll(entryCount) }}
        </button>
        <button type="button" class="btn" @click="finish(false)">{{ strings.energyChangeNewOnly }}</button>
      </div>
    </template>
  </UiDialog>
</template>

<style scoped>
.car-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.full {
  display: flex;
  width: 100%;
}

.disabled {
  opacity: 0.5;
  pointer-events: none;
}

.energy-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.energy-actions .btn {
  white-space: normal;
}
</style>
