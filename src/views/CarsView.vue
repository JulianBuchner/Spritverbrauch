<script setup lang="ts">
import { computed, ref } from 'vue'
import { Archive, Car as CarIcon, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { ENERGY } from '../domain/energy'
import type { Car } from '../domain/types'
import { useAppStore } from '../store/app'
import { useAppHistory } from '../navigation/useAppHistory'
import { DESKTOP, useMedia } from '../composables/useMedia'
import { strings } from '../strings'
import PageLayout from '../components/shell/PageLayout.vue'
import CarDialog from '../components/CarDialog.vue'
import UiDialog from '../components/ui/UiDialog.vue'

// Cars (SPEC-v2 9.7): list as v1, plus a collapsed "Archiviert" section.
// Tapping an archived car opens its log (SPEC-v2 9.0).
const store = useAppStore()
const history = useAppHistory()
const desktop = useMedia(DESKTOP)

const activeCars = computed(() => store.carsByPosition.filter((car) => !car.archived))
const archivedCars = computed(() => store.carsByPosition.filter((car) => car.archived))
const archiveOpen = ref(false)

const dialogOpen = history.overlayModel('car-dialog')
const editedCar = ref<Car | null>(null)
const deleteOpen = history.overlayModel('delete-car')
const carToDelete = ref<Car | null>(null)

function summary(car: Car): string {
  return strings.carSummary(
    strings.drivetrainLabel[car.drivetrain],
    ENERGY[car.energyTypes[0]].label,
    store.entryCountOfCar(car.id),
  )
}

function openCreate() {
  editedCar.value = null
  dialogOpen.value = true
}

function openEdit(car: Car) {
  editedCar.value = car
  dialogOpen.value = true
}

function askDelete(car: Car) {
  carToDelete.value = car
  deleteOpen.value = true
}

function confirmDelete() {
  if (carToDelete.value) store.deleteCar(carToDelete.value.id)
  deleteOpen.value = false
}

function openArchivedLog(car: Car) {
  void history.openCarPage(car.id, '/log')
}
</script>

<template>
  <PageLayout :title="strings.carsTitle">
    <template #actions>
      <button v-if="desktop" type="button" class="btn" @click="openCreate">
        <Plus :size="16" />{{ strings.addCar }}
      </button>
      <button v-else type="button" class="icon-btn" :aria-label="strings.addCar" @click="openCreate">
        <Plus :size="22" />
      </button>
    </template>

    <div class="page-body cars">
      <p v-if="store.carsByPosition.length === 0" class="card hint">{{ strings.noCarsYet }}</p>

      <div v-if="activeCars.length > 0" class="card rows car-list">
        <div v-for="car in activeCars" :key="car.id" class="car-row">
          <span class="car-avatar"><CarIcon :size="20" /></span>
          <span class="car-text">
            <span class="car-name">
              {{ car.name }}
              <span v-if="car.isDefault" class="badge">{{ strings.defaultChip }}</span>
            </span>
            <span class="hint">{{ summary(car) }}</span>
          </span>
          <button type="button" class="icon-btn" :aria-label="`${strings.edit}: ${car.name}`" @click="openEdit(car)">
            <Pencil :size="18" />
          </button>
          <button type="button" class="icon-btn" :aria-label="`${strings.delete}: ${car.name}`" @click="askDelete(car)">
            <Trash2 :size="18" />
          </button>
        </div>
      </div>

      <section v-if="archivedCars.length > 0" class="card archive">
        <button type="button" class="archive-toggle" :aria-expanded="archiveOpen" @click="archiveOpen = !archiveOpen">
          <Archive :size="18" />
          <span>{{ strings.archivedSection(archivedCars.length) }}</span>
          <ChevronDown :size="18" class="chevron" :class="{ open: archiveOpen }" />
        </button>
        <div v-if="archiveOpen" class="rows">
          <div v-for="car in archivedCars" :key="car.id" class="car-row">
            <button type="button" class="car-open" :aria-label="`${strings.openLog}: ${car.name}`" @click="openArchivedLog(car)">
              <span class="car-avatar muted-avatar"><CarIcon :size="20" /></span>
              <span class="car-text">
                <span class="car-name">{{ car.name }}</span>
                <span class="hint">{{ summary(car) }}</span>
              </span>
            </button>
            <button type="button" class="icon-btn" :aria-label="`${strings.edit}: ${car.name}`" @click="openEdit(car)">
              <Pencil :size="18" />
            </button>
            <button type="button" class="icon-btn" :aria-label="`${strings.delete}: ${car.name}`" @click="askDelete(car)">
              <Trash2 :size="18" />
            </button>
          </div>
        </div>
      </section>
    </div>
  </PageLayout>

  <CarDialog v-model:open="dialogOpen" :car="editedCar" />

  <UiDialog v-model:open="deleteOpen" :title="carToDelete ? strings.deleteCarTitle(carToDelete.name) : ''" no-close>
    <p v-if="carToDelete">{{ strings.deleteCarMessage(store.entryCountOfCar(carToDelete.id)) }}</p>
    <template #actions>
      <button type="button" class="btn" @click="deleteOpen = false">{{ strings.cancel }}</button>
      <button type="button" class="btn btn-danger" @click="confirmDelete">{{ strings.delete }}</button>
    </template>
  </UiDialog>
</template>

<style scoped>
.cars {
  max-width: 760px;
}

.car-list {
  padding-top: 4px;
  padding-bottom: 4px;
}

.car-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
}

.car-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-card);
  background: var(--accent-soft);
  color: var(--accent-text);
}

.muted-avatar {
  background: var(--surface-2);
  color: var(--ink-2);
}

.car-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
}

.car-name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}

.car-open {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1 1 auto;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}

.archive {
  padding-top: 4px;
  padding-bottom: 4px;
}

.archive-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink-2);
  font-weight: 600;
  cursor: pointer;
}

.archive-toggle span {
  flex: 1 1 auto;
  text-align: left;
}

.chevron.open {
  transform: rotate(180deg);
}
</style>
