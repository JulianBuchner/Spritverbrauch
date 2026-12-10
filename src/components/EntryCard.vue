<script setup lang="ts">
import { computed } from 'vue'
import { CircleMinus, Pencil, Trash2 } from 'lucide-vue-next'
import { entryMetrics } from '../domain/stats'
import { formatDateWithWeekday } from '../domain/format'
import type { Entry } from '../domain/types'
import { useAppStore } from '../store/app'
import { useAppHistory } from '../navigation/useAppHistory'
import { strings } from '../strings'
import MetricValue from './MetricValue.vue'
import BestDiff from './BestDiff.vue'
import UiMenu from './ui/UiMenu.vue'

// One entry (SPEC-v2 9.2): date and time, marker, ⋮ menu, station line, the
// six values, and the difference to the best price when 7.6 has one.
const props = defineProps<{ entry: Entry; today: string; diff: number | null }>()

const store = useAppStore()
const history = useAppHistory()
const menuOpen = history.overlayModel(`entry-menu-${props.entry.id}`)

const when = computed(() => {
  const day = formatDateWithWeekday(props.entry.date, props.today)
  return props.entry.time ? `${day} · ${props.entry.time}` : day
})
const stationLine = computed(() => {
  const { station, source } = props.entry
  if (source === 'canister') return strings.canister
  if (!station) return null
  return station.address ? `${station.name} · ${station.address}` : station.name
})
const metrics = computed(() => entryMetrics(props.entry))

function edit() {
  void history.openPage(`/entry/${props.entry.id}`)
}

function remove() {
  // The menu closes through the history; the snackbar offers undo.
  void history.closeOverlay(`entry-menu-${props.entry.id}`)
  store.deleteEntry(props.entry.id)
}
</script>

<template>
  <article class="card entry-card">
    <header class="entry-head">
      <span class="entry-when">{{ when }}</span>
      <span class="entry-actions">
        <span v-if="!entry.countInStats" class="marker" :title="strings.notInAverages">
          <CircleMinus :size="18" />
          <span class="visually-hidden">{{ strings.notInAverages }}</span>
        </span>
        <UiMenu v-model:open="menuOpen">
          <button type="button" role="menuitem" @click="edit">
            <Pencil :size="16" />{{ strings.edit }}
          </button>
          <button type="button" role="menuitem" class="menu-danger" @click="remove">
            <Trash2 :size="16" />{{ strings.delete }}
          </button>
        </UiMenu>
      </span>
    </header>
    <p v-if="stationLine" class="entry-station">{{ stationLine }}</p>
    <div class="metric-grid">
      <MetricValue :value="entry.tripKm" unit="km" format="km" />
      <MetricValue :value="entry.quantity" unit="l" format="liters" />
      <MetricValue :value="entry.costCents" unit="€" format="money" />
      <MetricValue :value="metrics.litersPer100Km" unit="l/100km" format="lPer100" />
      <MetricValue :value="metrics.centsPer100Km" unit="€/100km" format="centsPer100" />
      <MetricValue :value="metrics.centsPerLiter" unit="€/l" format="centsPerLiter" />
    </div>
    <p v-if="diff !== null" class="entry-diff"><BestDiff :diff="diff" suffix /></p>
  </article>
</template>

<style scoped>
.entry-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px 14px;
}

.entry-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: -4px -6px -4px 0;
}

.entry-when {
  font-weight: 600;
  color: var(--accent-text);
}

.entry-actions {
  display: flex;
  align-items: center;
}

.marker {
  display: inline-flex;
  color: var(--ink-3);
}

.entry-station {
  font-size: 13px;
  color: var(--ink-2);
  overflow-wrap: anywhere;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  justify-items: start;
  gap: 4px 8px;
  margin-top: 2px;
}

.entry-diff {
  font-size: 13px;
}
</style>
