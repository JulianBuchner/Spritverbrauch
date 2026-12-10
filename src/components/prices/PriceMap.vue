<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { StationWithPrice } from '../../../server/shared/api.ts'
import { formatMinPrice, formatPriceMilli } from '../../domain/format'
import { useAppStore } from '../../store/app'
import { strings } from '../../strings'

// Leaflet map with OSM tiles (SPEC-v2 9.5). Pins are price pills: the
// cheapest in accent, others grey, lower bounds dashed with "≥", the selected
// one with a ring, live ones marked. Tiles are darkened by a CSS filter in
// the dark theme (token --map-tile-filter); pins are not filtered. Favourite
// stations get a small star in the pill.
const props = defineProps<{
  stations: StationWithPrice[]
  live: StationWithPrice[]
  cheapestIds: number[]
  selectedId: number | null
}>()
const emit = defineEmits<{ select: [id: number] }>()

const el = ref<HTMLDivElement | null>(null)
let map: L.Map | null = null
let layer: L.LayerGroup | null = null
let observer: ResizeObserver | null = null
let fitted = false

function pillText(station: StationWithPrice): string {
  const price = station.price
  if (price.kind === 'exact') return formatPriceMilli(price.priceMilli)
  if (price.kind === 'min') return formatMinPrice(price.minMilli)
  return '–'
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

const store = useAppStore()
// The star of lucide's icon set, filled (the pills are plain HTML, not Vue).
const STAR_SVG =
  '<svg class="pin-fav" viewBox="0 0 24 24" width="11" height="11" aria-hidden="true">' +
  '<polygon fill="currentColor" points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>'

function icon(station: StationWithPrice, live: boolean): L.DivIcon {
  const classes = ['pin']
  if (station.price.kind === 'exact' && props.cheapestIds.includes(station.id)) classes.push('pin-cheapest')
  if (station.price.kind === 'min') classes.push('pin-min')
  if (station.price.kind === 'none') classes.push('pin-none')
  if (station.id === props.selectedId) classes.push('pin-selected')
  if (live) classes.push('pin-live')
  const liveMark = live ? `<span class="pin-live-mark">${strings.liveBadge}</span>` : ''
  const star = store.favoriteStationIds.has(station.id) ? STAR_SVG : ''
  return L.divIcon({
    className: 'pin-anchor',
    html: `<span class="${classes.join(' ')}">${star}${escapeHtml(pillText(station))}${liveMark}</span>`,
    iconSize: [0, 0],
  })
}

function render() {
  if (!map || !layer) return
  layer.clearLayers()
  const routeIds = new Set(props.stations.map((s) => s.id))
  const all: [StationWithPrice, boolean][] = [
    ...props.stations.map((s): [StationWithPrice, boolean] => [s, false]),
    ...props.live.filter((s) => !routeIds.has(s.id)).map((s): [StationWithPrice, boolean] => [s, true]),
  ]
  for (const [station, live] of all) {
    const marker = L.marker([station.lat, station.lon], {
      icon: icon(station, live),
      keyboard: true,
      title: strings.mapPin(station.name, pillText(station)),
      zIndexOffset: station.id === props.selectedId ? 1000 : props.cheapestIds.includes(station.id) ? 500 : 0,
    })
    marker.on('click', () => emit('select', station.id))
    marker.addTo(layer)
  }
  if (!fitted && props.stations.length > 0) {
    map.fitBounds(L.latLngBounds(props.stations.map((s) => [s.lat, s.lon] as [number, number])), {
      padding: [32, 32],
    })
    fitted = true
  }
}

onMounted(() => {
  if (!el.value) return
  map = L.map(el.value, { zoomControl: true, attributionControl: true })
  map.attributionControl.setPrefix(false)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${strings.mapAttribution}</a>`,
  }).addTo(map)
  map.setView([48.03, 14.35], 11)
  layer = L.layerGroup().addTo(map)
  render()
  observer = new ResizeObserver(() => map?.invalidateSize())
  observer.observe(el.value)
})

watch(() => [props.stations, props.live, props.cheapestIds, props.selectedId, store.favoriteStationIds], render)

// When the selection comes from the list, bring the pin into view.
watch(
  () => props.selectedId,
  (id) => {
    const station = [...props.stations, ...props.live].find((s) => s.id === id)
    if (map && station && !map.getBounds().contains([station.lat, station.lon])) {
      map.panTo([station.lat, station.lon])
    }
  },
)

// Live stations: show them together with the commute.
watch(
  () => props.live,
  (live) => {
    if (!map || live.length === 0) return
    const points = [...props.stations, ...live].map((s) => [s.lat, s.lon] as [number, number])
    map.fitBounds(L.latLngBounds(points), { padding: [32, 32] })
  },
)

onBeforeUnmount(() => {
  observer?.disconnect()
  map?.remove()
  map = null
})
</script>

<template>
  <div ref="el" class="map" role="region" :aria-label="strings.mapLabel" />
</template>

<style scoped>
.map {
  width: 100%;
  height: 100%;
  min-height: 280px;
  background: var(--map-bg);
  border-radius: var(--radius-card);
  border: 1px solid var(--border);
  z-index: 0;
}

.map :deep(.leaflet-tile-pane) {
  filter: var(--map-tile-filter);
}

.map :deep(.leaflet-control-attribution) {
  background: var(--surface);
  color: var(--ink-2);
  font-size: 11px;
}

.map :deep(.leaflet-control-attribution a) {
  color: var(--accent-text);
}

.map :deep(.leaflet-bar a) {
  background: var(--surface);
  color: var(--ink);
  border-color: var(--border);
}

.map :deep(.pin-anchor) {
  background: none;
  border: 0;
}

.map :deep(.pin) {
  position: absolute;
  transform: translate(-50%, -100%);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  background: var(--pin-neutral);
  color: var(--ink);
  border: 1px solid var(--border-strong);
  font-family: var(--font-num);
  font-variant-numeric: tabular-nums;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  box-shadow: var(--shadow);
  cursor: pointer;
}

.map :deep(.pin-cheapest) {
  background: var(--accent);
  color: var(--on-accent);
  border-color: transparent;
}

.map :deep(.pin-min),
.map :deep(.pin-none) {
  background: var(--pin-min);
  color: var(--ink-2);
  border-style: dashed;
}

.map :deep(.pin-selected) {
  outline: 3px solid var(--pin-ring);
  outline-offset: 1px;
}

.map :deep(.pin-live) {
  border-color: var(--accent);
}

.map :deep(.pin-live-mark) {
  font-family: var(--font-text);
  font-size: 10px;
  font-weight: 600;
  color: var(--accent-text);
  text-transform: uppercase;
}

.map :deep(.pin-cheapest .pin-live-mark) {
  color: var(--on-accent);
}

.map :deep(.pin-fav) {
  flex: none;
  margin-left: -2px;
  color: var(--favorite);
}

.map :deep(.pin-cheapest .pin-fav) {
  color: var(--on-accent);
}
</style>
