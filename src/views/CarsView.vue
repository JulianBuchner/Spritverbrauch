<script setup lang="ts">
/**
 * Cars (SPEC-v2 9.7): one topic, so a table without a box, on phones a list. The name opens the log of
 * the car. Archived ones are folded away.
 */
import { computed, ref } from 'vue'
import CarSheet from '@/components/cars/CarSheet.vue'
import PageAction from '@/components/shell/PageAction.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import ConfirmSheet from '@/components/ui/ConfirmSheet.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useIsTablet } from '@/composables/useMediaQuery'
import { carAverages, carSums } from '@/domain/stats'
import type { Car } from '@/domain/types'
import { t, tn } from '@/i18n'
import { formatNumber } from '@/i18n/format'
import { km, lPer100, money } from '@/lib/format'
import { openCarPage } from '@/navigation/appHistory'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const isTablet = useIsTablet()

const rows = computed(() =>
  store.carsByPosition.map((car) => {
    const entries = store.database.entries.filter((entry) => entry.carId === car.id)
    return {
      car,
      count: entries.length,
      sums: carSums(entries),
      average: carAverages(entries).litersPer100Km,
    }
  }),
)
const active = computed(() => rows.value.filter(({ car }) => !car.archived))
const archived = computed(() => rows.value.filter(({ car }) => car.archived))
const archiveOpen = ref(false)
const shown = computed(() => [...active.value, ...(archiveOpen.value ? archived.value : [])])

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
  <div class="page page-table">
    <PageHeader :title="t('nav.cars')">
      <template #actions>
        <PageAction :action="{ label: 'cars.new', icon: 'plus', run: () => edit(null) }" />
      </template>
    </PageHeader>

    <EmptyState v-if="!rows.length" icon="car" :title="t('cars.none')" :text="t('cars.noneText')">
      <button type="button" class="btn btn-primary" @click="edit(null)">
        {{ t('cars.new') }}
      </button>
    </EmptyState>

    <div v-else-if="isTablet" class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>{{ t('cars.name') }}</th>
            <th>{{ t('cars.drivetrain') }}</th>
            <th>{{ t('cars.energy') }}</th>
            <th class="is-num">{{ t('log.entriesShort') }}</th>
            <th class="is-num">{{ t('overview.distance') }}</th>
            <th class="is-num">{{ t('overview.average') }}</th>
            <th class="is-num">{{ t('cars.costs') }}</th>
            <td></td>
          </tr>
        </thead>
        <tbody>
          <tr v-for="{ car, count, sums, average } in shown" :key="car.id">
            <td>
              <button
                type="button"
                class="name"
                :class="{ muted: car.archived }"
                :aria-label="t('cars.openLog', { name: car.name })"
                @click="openCarPage(car.id, '/log')"
              >
                {{ car.name }}
              </button>
              <span v-if="car.isDefault" class="badge badge-accent">{{ t('cars.isDefault') }}</span>
              <span v-if="car.archived" class="badge">{{ t('cars.archived') }}</span>
            </td>
            <td>{{ t(`drivetrain.${car.drivetrain}`) }}</td>
            <td>{{ t(`energy.${car.energyTypes[0]}`) }}</td>
            <td class="is-num">{{ formatNumber(count) }}</td>
            <td class="is-num">{{ km(sums.km) }}</td>
            <td class="is-num">{{ lPer100(average) }}</td>
            <td class="is-num">{{ money(sums.cents) }}</td>
            <td class="is-num">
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
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ul v-else class="list list-divided" role="list">
      <li v-for="{ car, count, average } in shown" :key="car.id" class="list-row">
        <button
          type="button"
          class="list-row-main open"
          :aria-label="t('cars.openLog', { name: car.name })"
          @click="openCarPage(car.id, '/log')"
        >
          <span class="row">
            <span class="list-row-title" :class="{ muted: car.archived }">{{ car.name }}</span>
            <span v-if="car.isDefault" class="badge badge-accent">{{ t('cars.isDefault') }}</span>
            <span v-if="car.archived" class="badge">{{ t('cars.archived') }}</span>
          </span>
          <span class="list-row-sub">
            {{ t(`energy.${car.energyTypes[0]}`) }} · {{ tn('log.entries', count) }}
          </span>
          <span class="list-row-sub">{{ t('overview.average') }} {{ lPer100(average) }}</span>
        </button>
        <button
          type="button"
          class="btn btn-icon btn-ghost"
          :aria-label="t('cars.editName', { name: car.name })"
          @click="edit(car)"
        >
          <AppIcon name="edit" />
        </button>
        <button
          type="button"
          class="btn btn-icon btn-ghost"
          :aria-label="t('cars.deleteTitle', { name: car.name })"
          @click="remove(car)"
        >
          <AppIcon name="trash" />
        </button>
      </li>
    </ul>

    <button
      v-if="archived.length"
      type="button"
      class="btn btn-ghost fold"
      :aria-expanded="archiveOpen"
      @click="archiveOpen = !archiveOpen"
    >
      <AppIcon name="archive" />
      {{ t('cars.archivedCount', { count: archived.length }) }}
      <AppIcon :name="archiveOpen ? 'chevron-up' : 'chevron-down'" :size="18" />
    </button>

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
  </div>
</template>

<style scoped>
.name,
.open {
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
}

.name {
  min-width: var(--touch);
  min-height: var(--touch);
  margin-right: var(--space-2);
  color: var(--accent-ink);
  font-weight: 500;
}

.name.muted {
  color: var(--muted);
}

.actions {
  display: inline-flex;
}

/* The icon, not its touch area, ends with the table. */
.actions,
.list-row > .btn:last-child {
  margin-right: -12px;
}

.fold {
  align-self: flex-start;
  margin-left: calc(-1 * var(--space-4) - 1px);
  color: var(--muted);
}

@media (hover: hover) {
  .name:hover {
    color: var(--link-hover);
  }
}
</style>
