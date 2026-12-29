<script setup lang="ts">
/**
 * Map of the stations (SPEC-v2 9.5): Leaflet with OpenStreetMap tiles. Pins are pills with the price: the
 * cheapest in the accent, a lower bound dashed with "≥", the picked one with a ring. In the dark theme
 * the tiles are darkened, not the pins.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { StationWithPrice } from '../../../server/shared/api.ts'
import { AREA_PANEL_WIDTH } from '@/components/ui/areaPanel'
import { useIsDesktop } from '@/composables/useMediaQuery'
import { t } from '@/i18n'
import { minPrice, price as exactPrice } from '@/lib/format'
import { useAppStore } from '@/stores/app'

const props = defineProps<{
  stations: StationWithPrice[]
  /** Those nearby, asked for just now. */
  live: StationWithPrice[]
  cheapestIds: number[]
  picked: number | null
}>()
const emit = defineEmits<{ pick: [id: number] }>()

const store = useAppStore()
const isDesktop = useIsDesktop()

const el = ref<HTMLDivElement | null>(null)
let map: L.Map | null = null
let layer: L.LayerGroup | null = null
let observer: ResizeObserver | null = null
let wasFitted = false

const EDGE = 40

function pinText({ price }: StationWithPrice): string {
  if (price.kind === 'exact') return exactPrice(price.priceMilli)
  return price.kind === 'min' ? minPrice(price.minMilli) : '–'
}

/** Built from elements, not from HTML: the names come from another service. */
function pin(station: StationWithPrice, isLive: boolean): L.DivIcon {
  const pill = document.createElement('span')
  pill.className = 'pin'
  pill.classList.toggle('is-cheapest', props.cheapestIds.includes(station.id))
  pill.classList.toggle('is-vague', station.price.kind !== 'exact')
  pill.classList.toggle('is-picked', station.id === props.picked)
  pill.classList.toggle('is-live', isLive)
  pill.textContent = `${store.favoriteStationIds.has(station.id) ? '★ ' : ''}${pinText(station)}`
  return L.divIcon({ className: 'pin-place', html: pill, iconSize: [0, 0] })
}

const all = (): [StationWithPrice, boolean][] => {
  const ids = new Set(props.stations.map((s) => s.id))
  return [
    ...props.stations.map((s): [StationWithPrice, boolean] => [s, false]),
    ...props.live.filter((s) => !ids.has(s.id)).map((s): [StationWithPrice, boolean] => [s, true]),
  ]
}

function draw() {
  if (!map || !layer) return
  layer.clearLayers()
  for (const [station, isLive] of all()) {
    const isPicked = station.id === props.picked
    L.marker([station.lat, station.lon], {
      icon: pin(station, isLive),
      keyboard: true,
      title: `${station.name}: ${pinText(station)}`,
      zIndexOffset: isPicked ? 1000 : props.cheapestIds.includes(station.id) ? 500 : 0,
    })
      .on('click', () => emit('pick', station.id))
      .addTo(layer)
  }
  if (!wasFitted && props.stations.length) fit()
}

/** What the panel covers at the left edge. */
const covered = () => (props.picked !== null && isDesktop.value ? AREA_PANEL_WIDTH : 0)

function fit() {
  const points = all().map(([s]) => [s.lat, s.lon] as [number, number])
  if (!map || !points.length) return
  map.fitBounds(L.latLngBounds(points), {
    paddingTopLeft: [covered() + EDGE, EDGE],
    paddingBottomRight: [EDGE, EDGE],
  })
  wasFitted = true
}

defineExpose({ fit, zoom: (steps: number) => map?.setZoom(map.getZoom() + steps) })

/** The picked pin has to be in sight, clear of the panel. */
function reveal() {
  const station = all().find(([s]) => s.id === props.picked)?.[0]
  if (!map || !station) return
  const { x, y } = map.latLngToContainerPoint([station.lat, station.lon])
  const size = map.getSize()
  const left = covered() + EDGE
  const dx = x < left ? x - left : Math.max(0, x - (size.x - EDGE))
  const dy = y < EDGE ? y - EDGE : Math.max(0, y - (size.y - EDGE))
  if (dx || dy) map.panBy([dx, dy])
}

onMounted(() => {
  map = L.map(el.value!, { zoomControl: false, attributionControl: false })
  // On phones the round button is at the bottom right, on a computer the panel at the left.
  L.control
    .attribution({ prefix: false, position: isDesktop.value ? 'bottomright' : 'bottomleft' })
    .addTo(map)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${t('prices.credits')}</a>`,
  }).addTo(map)
  map.setView([48.03, 14.35], 11)
  layer = L.layerGroup().addTo(map)
  draw()
  reveal()
  observer = new ResizeObserver(() => map?.invalidateSize())
  observer.observe(el.value!)
})

watch(
  () => [props.stations, props.live, props.cheapestIds, props.picked, store.favoriteStationIds],
  draw,
)
watch(() => props.picked, reveal)
// Those nearby: together with the commute.
watch(
  () => props.live,
  (live) => live.length && fit(),
)

onBeforeUnmount(() => {
  observer?.disconnect()
  map?.remove()
  map = null
})
</script>

<template>
  <div ref="el" class="map"></div>
</template>

<style scoped>
.map {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: var(--surface-2);
  font-family: var(--font-body);
}

:global([data-theme='dark'] .map .leaflet-tile-pane) {
  filter: invert(1) hue-rotate(180deg) brightness(0.95) contrast(0.9);
}

.map :deep(.leaflet-control-attribution) {
  background: var(--surface);
  color: var(--muted);
  font-size: var(--fs-2xs);
}

.map :deep(.leaflet-control-attribution a) {
  color: var(--accent-ink);
}

.map :deep(.pin-place) {
  border: 0;
  background: none;
}

.map :deep(.pin) {
  position: absolute;
  transform: translate(-50%, -100%);
  padding: 4px 9px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-pill);
  background: var(--raised);
  box-shadow: var(--shadow-pop);
  color: var(--text);
  font-family: var(--font-display);
  font-size: var(--fs-sm);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

/* A finger needs more than the pill. */
.map :deep(.pin)::after {
  content: '';
  position: absolute;
  inset: -9px -4px;
}

.map :deep(.is-vague) {
  border-style: dashed;
  background: var(--surface-2);
  color: var(--muted);
}

.map :deep(.is-live) {
  border-color: var(--accent);
}

.map :deep(.is-cheapest) {
  border-color: transparent;
  background: var(--accent);
  color: var(--on-accent);
}

.map :deep(.is-picked) {
  outline: 3px solid var(--text);
  outline-offset: 2px;
}
</style>
