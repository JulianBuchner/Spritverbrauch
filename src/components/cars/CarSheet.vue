<script setup lang="ts">
/**
 * Add or change a car (SPEC-v2 9.7). Another energy type for a car with entries asks what happens to
 * them, as a second step in the same sheet (SPEC-v2 4.1).
 */
import { computed, reactive, ref, watch } from 'vue'
import type { FieldError } from '@shared/base'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import FormField from '@/components/ui/FormField.vue'
import FormSheet from '@/components/ui/FormSheet.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { UI_DRIVETRAINS, UI_ENERGY_TYPES } from '@/domain/energy'
import type { Car, Drivetrain, EnergyType } from '@/domain/types'
import { t, tn } from '@/i18n'
import { useAppStore, type CarFields } from '@/stores/app'

const props = defineProps<{ open: boolean; car: Car | null }>()
const emit = defineEmits<{ close: [] }>()

const store = useAppStore()

const start = () => ({
  name: props.car?.name ?? '',
  drivetrain: props.car?.drivetrain ?? ('ice' as Drivetrain),
  energy: props.car?.energyTypes[0] ?? ('diesel' as EnergyType),
  isDefault: props.car?.isDefault ?? false,
  archived: props.car?.archived ?? false,
})
const form = reactive(start())
const errors = ref<Record<string, FieldError>>({})
const initial = ref('')
const asking = ref(false)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    Object.assign(form, start())
    initial.value = JSON.stringify(form)
    errors.value = {}
    asking.value = false
  },
  { immediate: true },
)
watch(
  () => form.name,
  () => (errors.value = {}),
)
// An archived car cannot be the default (SPEC-v2 4).
watch(
  () => form.archived,
  (archived) => archived && (form.isDefault = false),
)

/** The app offers two of each; an imported car that has another one keeps it as a third. */
const drivetrains = computed(() =>
  [...new Set([...UI_DRIVETRAINS, ...(props.car ? [props.car.drivetrain] : [])])].map((value) => ({
    value,
    label: t(`drivetrain.${value}`),
  })),
)
const energies = computed(() =>
  [...new Set([...UI_ENERGY_TYPES, ...(props.car ? [props.car.energyTypes[0]] : [])])].map(
    (value) => ({ value, label: t(`energy.${value}`) }),
  ),
)
const entryCount = computed(() => (props.car ? store.entryCountOfCar(props.car.id) : 0))

const fields = (): CarFields => ({
  name: form.name.trim(),
  drivetrain: form.drivetrain,
  // The first is the main one. Others (never set by this app) stay.
  energyTypes: [
    form.energy,
    ...(props.car?.energyTypes ?? []).slice(1).filter((type) => type !== form.energy),
  ],
  isDefault: form.isDefault,
  archived: form.archived,
})

function save() {
  if (!form.name.trim()) {
    errors.value = { name: 'required' }
    return
  }
  if (props.car && form.energy !== props.car.energyTypes[0] && entryCount.value > 0) {
    asking.value = true
    return
  }
  finish(false)
}

function finish(convertEntries: boolean) {
  if (props.car) store.updateCar(props.car.id, fields(), convertEntries)
  else store.addCar(fields())
  asking.value = false
  emit('close')
}
</script>

<template>
  <FormSheet
    :open="open"
    :title="t(car ? 'cars.edit' : 'cars.new')"
    :dirty="JSON.stringify(form) !== initial"
    :errors="errors"
    @close="emit('close')"
    @save="save"
  >
    <FormField v-slot="f" class="is-wide" :label="t('cars.name')" :error="errors.name">
      <input v-bind="f" v-model="form.name" class="input" autocomplete="off" />
    </FormField>
    <FormField class="is-wide" group :label="t('cars.drivetrain')">
      <SegmentedControl
        v-model="form.drivetrain"
        :label="t('cars.drivetrain')"
        :options="drivetrains"
      />
    </FormField>
    <FormField class="is-wide" group :label="t('cars.energy')">
      <SegmentedControl v-model="form.energy" :label="t('cars.energy')" :options="energies" />
    </FormField>
    <label class="checkbox is-wide">
      <input v-model="form.isDefault" type="checkbox" :disabled="form.archived" />
      {{ t('cars.default') }}
    </label>
    <div class="is-wide">
      <label class="checkbox">
        <input v-model="form.archived" type="checkbox" />
        {{ t('cars.archived') }}
      </label>
      <p class="muted small">{{ t('cars.archivedHint') }}</p>
    </div>
  </FormSheet>

  <!-- Closing it leads back to the form, both buttons save. -->
  <BaseSheet :open="asking" :title="t('cars.energyTitle')" @close="asking = false">
    <p class="text-2">
      {{ tn('cars.energyText', entryCount, { energy: t(`energy.${form.energy}`) }) }}
    </p>
    <template #footer>
      <button type="button" class="btn" @click="finish(false)">{{ t('cars.energyNew') }}</button>
      <button type="button" class="btn btn-primary" @click="finish(true)">
        {{ t('cars.energyAll') }}
      </button>
    </template>
  </BaseSheet>
</template>
