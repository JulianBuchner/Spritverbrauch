<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, Fuel, Navigation, Phone, Star } from 'lucide-vue-next'
import type { PriceChange, StationWithPrice } from '../../../server/shared/api.ts'
import { formatPriceMilli, formatTimestamp } from '../../domain/format'
import { isClosed, stepPoints } from '../../domain/priceHistory'
import { stationAddressLine } from '../../domain/stations'
import { useAppHistory } from '../../navigation/useAppHistory'
import { useAppStore } from '../../store/app'
import { strings } from '../../strings'
import EChart from '../charts/EChart.vue'
import { baseTooltip, priceAxis, timeAxis, useChartColors } from '../charts/chartTheme'
import PriceValue from './PriceValue.vue'

// Details of one station (SPEC-v2 9.5, E17): price or lower bound with its
// time, open/closed, opening hours, payment, infos, contact, actions and the
// price history of the last 30 days.
const props = defineProps<{
  station: StationWithPrice
  now: number
  changes: readonly PriceChange[]
  historyFrom: number
  live?: boolean
}>()

const history = useAppHistory()
const colors = useChartColors()
const hoursOpen = ref(false)

const store = useAppStore()
// Favourite stations are only highlighted in the lists (Julian, 10.12.2026).
const favorite = computed(() => store.favoriteStationIds.has(props.station.id))
const address = computed(() => stationAddressLine(props.station.address, props.station.city))
const closed = computed(() => isClosed(props.station, props.now))
const openKnown = computed(() => props.station.open !== null && props.station.openSeenAt !== null)
const details = computed(() => props.station.details)

const priceTime = computed(() => {
  const price = props.station.price
  return price.kind === 'none' ? null : formatTimestamp(price.seenAt)
})

const lastExact = computed(() => {
  const price = props.station.price
  if (price.kind !== 'min' || price.lastExactMilli === null || !price.lastExactSeenAt) return null
  return strings.lastExact(formatPriceMilli(price.lastExactMilli), formatTimestamp(price.lastExactSeenAt))
})

const hours = computed(() =>
  [...(details.value?.openingHours ?? [])]
    .sort((a, b) => a.order - b.order)
    .map((h) => ({ label: h.day === 'FE' ? strings.holiday : h.label, from: h.from, to: h.to })),
)

const payments = computed(() => {
  const methods = details.value?.paymentMethods
  if (!methods) return { chips: [] as string[], others: null as string | null }
  const chips: string[] = []
  if (methods.cash) chips.push(strings.paymentCash)
  if (methods.debitCard) chips.push(strings.paymentDebit)
  if (methods.creditCard) chips.push(strings.paymentCredit)
  return { chips, others: methods.others ?? null }
})

const infos = computed(() => {
  const offer = details.value?.offerInformation
  const list: string[] = []
  if (offer?.service) list.push(strings.infoService)
  if (offer?.selfService) list.push(strings.infoSelfService)
  if (offer?.unattended) list.push(strings.infoUnattended)
  return list
})

const contact = computed(() => details.value?.contact ?? null)
const telHref = computed(() => {
  const tel = contact.value?.telephone
  return tel ? `tel:${tel.replace(/[^\d+]/g, '')}` : null
})
const routeHref = computed(
  () => `https://www.google.com/maps/dir/?api=1&destination=${props.station.lat},${props.station.lon}`,
)

const points = computed(() => stepPoints(props.changes, props.historyFrom, props.now))
const known = computed(() => points.value.map((p) => p[1]).filter((v): v is number => v !== null))
const chartOption = computed(() => ({
  animation: false,
  grid: { left: 44, right: 8, top: 8, bottom: 22 },
  tooltip: {
    ...baseTooltip(colors.value),
    valueFormatter: (value: unknown) => (typeof value === 'number' ? formatPriceMilli(value) : '–'),
  },
  xAxis: timeAxis(colors.value, props.historyFrom, props.now, 'date'),
  yAxis: priceAxis(colors.value, known.value, 4),
  series: [
    {
      type: 'line',
      name: props.station.name,
      data: points.value,
      showSymbol: false,
      connectNulls: false,
      lineStyle: { color: colors.value.accent, width: 2 },
      itemStyle: { color: colors.value.accent },
    },
  ],
}))
const chartSummary = computed(() =>
  known.value.length === 0
    ? ''
    : strings.history30Summary(
        props.station.name,
        formatPriceMilli(Math.min(...known.value)),
        formatPriceMilli(Math.max(...known.value)),
      ),
)

function fueledHere() {
  void history.openPage(`/entry/new?station=${props.station.id}`)
}
</script>

<template>
  <div class="details">
    <header class="d-head">
      <div class="d-title">
        <h2 class="d-name">{{ station.name }}</h2>
        <p v-if="address" class="muted">{{ address }}</p>
      </div>
      <div class="d-head-side">
        <span v-if="openKnown" class="badge" :class="closed ? 'badge-muted' : 'badge-good'">
          {{ closed ? strings.closed : strings.open }}
        </span>
        <button
          type="button"
          class="icon-btn fav-toggle"
          :class="{ on: favorite }"
          :aria-pressed="favorite"
          :aria-label="favorite ? strings.favoriteRemove : strings.favoriteAdd"
          :title="favorite ? strings.favoriteRemove : strings.favoriteAdd"
          @click="store.toggleFavoriteStation(station.id)"
        >
          <Star :size="20" :fill="favorite ? 'currentColor' : 'none'" />
        </button>
      </div>
    </header>

    <div class="d-price">
      <PriceValue :price="station.price" large :accent="station.price.kind === 'exact'" />
      <span v-if="live" class="badge badge-muted">{{ strings.liveBadge }}</span>
      <span v-if="priceTime" class="hint">{{ strings.detailsAsOf(priceTime) }}</span>
      <span v-if="lastExact" class="hint">{{ lastExact }}</span>
    </div>

    <div class="d-actions">
      <a v-if="telHref" class="btn" :href="telHref"><Phone :size="16" />{{ strings.call }}</a>
      <a class="btn" :href="routeHref" target="_blank" rel="noopener"><Navigation :size="16" />{{ strings.routeTo }}</a>
      <button type="button" class="btn btn-primary" @click="fueledHere"><Fuel :size="16" />{{ strings.fueledHere }}</button>
    </div>

    <section v-if="known.length > 0" class="d-section">
      <h3 class="d-sub">{{ strings.history30 }}</h3>
      <EChart :option="chartOption" :summary="chartSummary" :height="140" />
    </section>

    <section v-if="hours.length > 0" class="d-section">
      <button type="button" class="d-toggle" :aria-expanded="hoursOpen" @click="hoursOpen = !hoursOpen">
        <span class="d-sub">{{ strings.openingHours }}</span>
        <ChevronDown :size="16" :class="{ open: hoursOpen }" class="chevron" />
      </button>
      <dl v-if="hoursOpen" class="hours">
        <div v-for="h in hours" :key="h.label" class="hours-row">
          <dt>{{ h.label }}</dt>
          <dd class="mono">{{ h.from }}–{{ h.to }}</dd>
        </div>
      </dl>
    </section>

    <section v-if="payments.chips.length > 0 || payments.others" class="d-section">
      <h3 class="d-sub">{{ strings.payment }}</h3>
      <div class="d-chips">
        <span v-for="chip in payments.chips" :key="chip" class="chip chip-static">{{ chip }}</span>
      </div>
      <p v-if="payments.others" class="hint">{{ payments.others }}</p>
    </section>

    <section v-if="infos.length > 0" class="d-section">
      <h3 class="d-sub">{{ strings.infos }}</h3>
      <p>{{ infos.join(' · ') }}</p>
    </section>

    <section v-if="contact && (contact.telephone || contact.mail || contact.website)" class="d-section">
      <h3 class="d-sub">{{ strings.contact }}</h3>
      <p v-if="contact.telephone"><a :href="telHref ?? undefined">{{ contact.telephone }}</a></p>
      <p v-if="contact.mail"><a :href="`mailto:${contact.mail}`">{{ contact.mail }}</a></p>
      <p v-if="contact.website" class="d-web">
        <a :href="contact.website" target="_blank" rel="noopener">{{ contact.website }}</a>
      </p>
    </section>
  </div>
</template>

<style scoped>
.details {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.d-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.d-title {
  min-width: 0;
}

.d-head-side {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
  margin: -8px -10px 0 0;
}

.fav-toggle {
  color: var(--ink-3);
}

.fav-toggle.on {
  color: var(--favorite);
}

.d-name {
  font-size: 19px;
  overflow-wrap: anywhere;
}

.d-price {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
}

.d-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.d-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 12px;
  border-top: 1px solid var(--row-border);
}

.d-sub {
  font-family: var(--font-text);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-2);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.d-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 36px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
}

.chevron.open {
  transform: rotate(180deg);
}

.hours {
  margin: 0;
}

.hours-row {
  display: flex;
  justify-content: space-between;
  padding: 3px 0;
}

.hours-row dd {
  margin: 0;
}

.d-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.d-web {
  overflow-wrap: anywhere;
}
</style>
