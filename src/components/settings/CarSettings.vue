<script setup lang="ts">
/**
 * The cars (SPEC-v2 9.7), a box of the settings. The name opens the log of the car, for an archived one
 * that is the only way there. Archived ones are folded away.
 */
import { computed, ref } from 'vue'
import CarSheet from '@/components/cars/CarSheet.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import BoxCard from '@/components/ui/BoxCard.vue'
import ConfirmSheet from '@/components/ui/ConfirmSheet.vue'
import { carAverages, carSums } from '@/domain/stats'
import type { Car } from '@/domain/types'
import { t, tn } from '@/i18n'
import { km, lPer100, money } from '@/lib/format'
import { openCarPage } from '@/navigation/appHistory'
import { useAppStore } from '@/stores/app'

const store = useAppStore()

const rows = computed(() =>
  store.carsByPosition.map((car) => {
    const entries = store.database.entries.filter((entry) => entry.carId === car.id)
    const sums = carSums(entries)
    return {
      car,
      kind: [
        t(`drivetrain.${car.drivetrain}`),
        t(`energy.${car.energyTypes[0]}`),
        tn('log.entries', entries.length),
      ].join(' · '),
      figures: entries.length
        ? [
            km(sums.km),
            t('cars.average', { value: lPer100(carAverages(entries).litersPer100Km) }),
          ].join(' · ')
        : null,
      costs: money(sums.cents),
    }
  }),
)
const archivedCount = computed(() => rows.value.filter(({ car }) => car.archived).length)
const archiveOpen = ref(false)
const shown = computed(() => [
  ...rows.value.filter(({ car }) => !car.archived),
  ...rows.value.filter(({ car }) => car.archived && archiveOpen.value),
])

const open = ref(false)
const edited = ref<Car | null>(null)
function edit(car: Car | null) {
  edited.value = car
  open.value = true
}

/** A car with entries is asked for first, its entries are easily years of work. */
const toDelete = ref<Car | null>(null)
function remove(car: Car) {
  if (store.entryCountOfCar(car.id) > 0) toDelete.value = car
  else store.deleteCar(car.id)
}
function confirmDelete() {
  if (toDelete.value) store.deleteCar(toDelete.value.id)
  toDelete.value = null
}
</script>

<template>
  <BoxCard :title="t('cars.title')">
    <template #action>
      <button
        type="button"
        class="btn btn-icon btn-ghost"
        :aria-label="t('cars.new')"
        :title="t('cars.new')"
        @click="edit(null)"
      >
        <AppIcon name="plus" />
      </button>
    </template>

    <p v-if="!rows.length" class="muted small">{{ t('cars.noneText') }}</p>
    <ul v-if="shown.length" class="list list-divided" role="list">
      <li v-for="{ car, kind, figures, costs } in shown" :key="car.id" class="list-row">
        <button
          type="button"
          class="list-row-main open"
          :aria-label="t('cars.openLog', { name: car.name })"
          @click="openCarPage(car.id, '/log')"
        >
          <span class="row-wrap">
            <span class="list-row-title name" :class="{ muted: car.archived }">{{ car.name }}</span>
            <span v-if="car.isDefault" class="badge badge-accent">{{ t('cars.isDefault') }}</span>
            <span v-if="car.archived" class="badge">{{ t('cars.archived') }}</span>
          </span>
          <span class="list-row-sub">{{ kind }}</span>
          <span v-if="figures" class="list-row-sub tabular">
            {{ figures }}<span class="costs">{{ ` · ${costs}` }}</span>
          </span>
        </button>
        <span class="actions">
          <button
            type="button"
            class="btn btn-icon btn-ghost"
            :aria-label="t('cars.editName', { name: car.name })"
            :title="t('common.edit')"
            @click="edit(car)"
          >
            <AppIcon name="edit" />
          </button>
          <button
            type="button"
            class="btn btn-icon btn-ghost"
            :aria-label="t('cars.deleteTitle', { name: car.name })"
            :title="t('common.delete')"
            @click="remove(car)"
          >
            <AppIcon name="trash" />
          </button>
        </span>
      </li>
    </ul>

    <button
      v-if="archivedCount"
      type="button"
      class="btn btn-ghost fold"
      :aria-expanded="archiveOpen"
      @click="archiveOpen = !archiveOpen"
    >
      <AppIcon name="archive" />
      {{ t('cars.archivedCount', { count: archivedCount }) }}
      <AppIcon :name="archiveOpen ? 'chevron-up' : 'chevron-down'" :size="18" />
    </button>
  </BoxCard>

  <CarSheet :open="open" :car="edited" @close="open = false" />
  <ConfirmSheet
    :open="!!toDelete"
    danger
    :title="t('cars.deleteTitle', { name: toDelete?.name ?? '' })"
    :text="tn('cars.deleteText', toDelete ? store.entryCountOfCar(toDelete.id) : 0)"
    :confirm-label="t('common.delete')"
    @close="toDelete = null"
    @confirm="confirmDelete"
  />
</template>

<style scoped>
.open {
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
}

.name:not(.muted) {
  color: var(--accent-ink);
}

/* No room for it on a phone; the log of the car has it. */
@media (max-width: 639.98px) {
  .costs {
    display: none;
  }
}

.actions {
  flex: none;
  display: inline-flex;
  /* The icon, not its touch area, ends with the box. */
  margin-right: -12px;
}

.fold {
  align-self: flex-start;
  margin-left: calc(-1 * var(--space-4) - 1px);
  color: var(--muted);
}

@media (hover: hover) {
  .open:hover .name:not(.muted) {
    color: var(--link-hover);
  }
}
</style>
