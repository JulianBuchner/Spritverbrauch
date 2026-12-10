<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Car, ChartLine, ChevronDown, Fuel, LayoutGrid, List, MapPin, Settings } from 'lucide-vue-next'
import type { Component } from 'vue'
import { useAppStore } from '../../store/app'
import { useAppHistory } from '../../navigation/useAppHistory'
import { strings } from '../../strings'

// Sidebar (>= 1024 px) and drawer content (SPEC-v2 9.0): app name, car
// switcher, the pages, settings set apart at the bottom.
const store = useAppStore()
const history = useAppHistory()
const route = useRoute()

interface NavItem {
  path: string
  label: string
  icon: Component
}

const items: NavItem[] = [
  { path: '/', label: strings.navOverview, icon: LayoutGrid },
  { path: '/log', label: strings.navLog, icon: List },
  { path: '/prices', label: strings.navPrices, icon: MapPin },
  { path: '/stats', label: strings.navStats, icon: ChartLine },
  { path: '/cars', label: strings.navCars, icon: Car },
]
const settingsItem: NavItem = { path: '/settings', label: strings.navSettings, icon: Settings }

function isActive(item: NavItem): boolean {
  return route.path === item.path
}

function go(item: NavItem) {
  if (item.path === '/') void history.leavePage()
  else if (isActive(item)) void history.closeOverlay('drawer')
  else void history.openPage(item.path)
}

// Not archived cars, plus the active car while it is an archived one.
const switcherCars = computed(() =>
  store.carsByPosition.filter((car) => !car.archived || car.id === store.activeCarId),
)
const switcherOpen = ref(false)
const canSwitch = computed(() => switcherCars.value.length > 1)

function chooseCar(carId: string) {
  switcherOpen.value = false
  void history.selectCar(carId)
}
</script>

<template>
  <div class="nav">
    <div class="brand">
      <span class="brand-logo"><Fuel :size="18" /></span>
      <span class="brand-name">{{ strings.appTitle }}</span>
    </div>

    <div v-if="store.activeCar" class="switcher">
      <button
        v-if="canSwitch"
        type="button"
        class="switcher-button"
        :aria-expanded="switcherOpen"
        :aria-label="`${strings.chooseVehicle}: ${store.activeCar.name}`"
        @click="switcherOpen = !switcherOpen"
      >
        <span class="switcher-text">
          <span class="switcher-label">{{ strings.vehicle }}</span>
          <span class="switcher-name">
            {{ store.activeCar.name }}
            <span v-if="store.activeCar.archived" class="badge badge-muted">
              {{ strings.archivedMarker }}
            </span>
          </span>
        </span>
        <ChevronDown :size="16" class="switcher-chevron" :class="{ open: switcherOpen }" />
      </button>
      <div v-else class="switcher-button static">
        <span class="switcher-text">
          <span class="switcher-label">{{ strings.vehicle }}</span>
          <span class="switcher-name">
            {{ store.activeCar.name }}
            <span v-if="store.activeCar.archived" class="badge badge-muted">
              {{ strings.archivedMarker }}
            </span>
          </span>
        </span>
      </div>
      <ul v-if="switcherOpen && canSwitch" class="switcher-list">
        <li v-for="car in switcherCars" :key="car.id">
          <button
            type="button"
            class="switcher-option"
            :aria-current="car.id === store.activeCarId ? 'true' : undefined"
            @click="chooseCar(car.id)"
          >
            {{ car.name }}
            <span v-if="car.archived" class="badge badge-muted">{{ strings.archivedMarker }}</span>
          </button>
        </li>
      </ul>
    </div>

    <nav :aria-label="strings.mainNavigation" class="nav-list">
      <button
        v-for="item in items"
        :key="item.path"
        type="button"
        class="nav-item"
        :aria-current="isActive(item) ? 'page' : undefined"
        @click="go(item)"
      >
        <component :is="item.icon" :size="18" />
        {{ item.label }}
      </button>
    </nav>

    <div class="nav-bottom">
      <button
        type="button"
        class="nav-item"
        :aria-current="isActive(settingsItem) ? 'page' : undefined"
        @click="go(settingsItem)"
      >
        <Settings :size="18" />
        {{ settingsItem.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.nav {
  display: flex;
  flex-direction: column;
  gap: 18px;
  height: 100%;
  padding: 20px 14px;
  overflow-y: auto;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 8px;
}

.brand-logo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 7px;
  background: var(--accent-soft);
  color: var(--accent-text);
}

.brand-name {
  font-family: var(--font-num);
  font-weight: 700;
  font-size: 16px;
  letter-spacing: -0.01em;
}

.switcher-button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-card);
  background: var(--input);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}

.switcher-button.static {
  cursor: default;
}

.switcher-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.switcher-label {
  font-size: 11.5px;
  color: var(--ink-3);
}

.switcher-name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.switcher-chevron {
  flex: none;
  color: var(--ink-2);
}

.switcher-chevron.open {
  transform: rotate(180deg);
}

.switcher-list {
  list-style: none;
  margin: 4px 0 0;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: var(--radius-card);
  background: var(--surface);
}

.switcher-option {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 40px;
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}

.switcher-option:hover {
  background: var(--surface-2);
}

.switcher-option[aria-current='true'] {
  color: var(--accent-text);
  font-weight: 600;
}

.nav-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 40px;
  padding: 0 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-2);
  font-size: 14px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.nav-item:hover {
  background: var(--surface-2);
  color: var(--ink);
}

.nav-item[aria-current='page'] {
  background: var(--accent-soft);
  color: var(--accent-text);
  font-weight: 600;
}

.nav-bottom {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}
</style>
