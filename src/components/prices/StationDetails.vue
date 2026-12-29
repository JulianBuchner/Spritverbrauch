<script setup lang="ts">
/**
 * What is known about one station (SPEC-v2 9.5, E17), below its name: price with its time, open or
 * closed, call, way there, "Hier getankt", the prices of the last 30 days, hours, payment, contact.
 */
import { computed, ref } from 'vue'
import type { PriceChange, StationWithPrice } from '../../../server/shared/api.ts'
import LineChart from '@/components/charts/LineChart.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { isClosed, priceSteps } from '@/domain/priceHistory'
import { stationAddressLine } from '@/domain/stations'
import { t, type MessageKey } from '@/i18n'
import { price as exactPrice, pricePerLiter, timestamp } from '@/lib/format'
import { useAppStore } from '@/stores/app'
import PriceValue from './PriceValue.vue'

const props = defineProps<{
  station: StationWithPrice
  now: number
  changes: readonly PriceChange[]
  historyFrom: number
  /** Asked for just now, not stored. */
  live?: boolean
}>()

const store = useAppStore()
const isFavorite = computed(() => store.favoriteStationIds.has(props.station.id))
const address = computed(() => stationAddressLine(props.station.address, props.station.city))
const isOpenKnown = computed(() => props.station.open !== null && props.station.openSeenAt !== null)
const closed = computed(() => isClosed(props.station, props.now))
const details = computed(() => props.station.details)

const seenAt = computed(() => {
  const { price } = props.station
  return price.kind === 'none' ? null : t('prices.asOf', { when: timestamp(price.seenAt) })
})
const lastExact = computed(() => {
  const { price } = props.station
  if (price.kind !== 'min' || price.lastExactMilli === null || !price.lastExactSeenAt) return null
  return t('prices.lastExact', {
    price: exactPrice(price.lastExactMilli),
    when: timestamp(price.lastExactSeenAt),
  })
})

const steps = computed(() => priceSteps(props.changes, props.historyFrom, props.now))

const hoursOpen = ref(false)
const hours = computed(() =>
  [...(details.value?.openingHours ?? [])]
    .sort((a, b) => a.order - b.order)
    .map(({ day, label, from, to }) => ({
      label: day === 'FE' ? t('station.holiday') : label,
      time: `${from}–${to}`,
    })),
)

const named = (flags: [unknown, MessageKey][]) =>
  flags.filter(([is]) => is).map(([, key]) => t(key))
const payments = computed(() => {
  const methods = details.value?.paymentMethods
  return [
    ...named([
      [methods?.cash, 'station.cash'],
      [methods?.debitCard, 'station.debit'],
      [methods?.creditCard, 'station.credit'],
    ]),
    ...(methods?.others ? [methods.others] : []),
  ]
})
const infos = computed(() => {
  const offer = details.value?.offerInformation
  return named([
    [offer?.service, 'station.service'],
    [offer?.selfService, 'station.selfService'],
    [offer?.unattended, 'station.unattended'],
  ])
})

const contact = computed(() => details.value?.contact ?? null)
const phoneLink = computed(() => {
  const phone = contact.value?.telephone
  return phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : null
})
/** Only a web address becomes a link, the text comes from another service. Many lack the `https://`. */
const website = computed(() => {
  const url = contact.value?.website?.trim() ?? ''
  if (/^https?:\/\//i.test(url)) return url
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(url) ? `https://${url}` : null
})
const wayThere = computed(
  () =>
    `https://www.google.com/maps/dir/?api=1&destination=${props.station.lat},${props.station.lon}`,
)
</script>

<template>
  <p class="muted small">{{ address }}</p>

  <div>
    <div class="row-between">
      <div class="row-wrap">
        <PriceValue :price="station.price" large />
        <span v-if="isOpenKnown" class="badge" :class="{ 'is-open': !closed }">
          {{ t(closed ? 'station.closed' : 'station.open') }}
        </span>
        <span v-if="live" class="badge">{{ t('station.live') }}</span>
      </div>
      <button
        type="button"
        class="btn btn-icon btn-ghost favorite"
        :class="{ 'is-on': isFavorite }"
        :aria-pressed="isFavorite"
        :aria-label="t(isFavorite ? 'station.favoriteRemove' : 'station.favoriteAdd')"
        :title="t(isFavorite ? 'station.favoriteRemove' : 'station.favoriteAdd')"
        @click="store.toggleFavoriteStation(station.id)"
      >
        <AppIcon :name="isFavorite ? 'star-filled' : 'star'" />
      </button>
    </div>
    <p v-if="seenAt" class="muted xsmall">{{ seenAt }}</p>
    <p v-if="lastExact" class="muted xsmall">{{ lastExact }}</p>
  </div>

  <div class="actions">
    <RouterLink class="btn btn-primary" :to="`/entry/new?station=${station.id}`">
      <AppIcon name="fuel" />
      {{ t('station.fueledHere') }}
    </RouterLink>
    <a class="btn" :href="wayThere" target="_blank" rel="noopener">
      <AppIcon name="route" />
      {{ t('station.directions') }}
    </a>
    <a v-if="phoneLink" class="btn" :href="phoneLink">
      <AppIcon name="phone" />
      {{ t('station.call') }}
    </a>
  </div>

  <section v-if="steps.length" class="stack-sm">
    <h3 class="label">{{ t('station.history') }}</h3>
    <LineChart
      steps
      :title="t('station.history')"
      :lines="[{ name: station.name, points: steps }]"
      :height="150"
      :format="pricePerLiter"
      :axis-format="exactPrice"
      :time-name="(time) => timestamp(new Date(time).toISOString())"
      :from-zero="false"
      :room="10"
    />
  </section>

  <section v-if="hours.length">
    <button
      type="button"
      class="row-between fold"
      :aria-expanded="hoursOpen"
      @click="hoursOpen = !hoursOpen"
    >
      <span class="label">{{ t('station.hours') }}</span>
      <AppIcon :name="hoursOpen ? 'chevron-up' : 'chevron-down'" :size="18" />
    </button>
    <dl v-if="hoursOpen" class="small">
      <div v-for="{ label, time } in hours" :key="label" class="row-between">
        <dt class="muted">{{ label }}</dt>
        <dd class="tabular">{{ time }}</dd>
      </div>
    </dl>
  </section>

  <section v-if="payments.length" class="stack-sm">
    <h3 class="label">{{ t('station.payment') }}</h3>
    <p class="small">{{ payments.join(' · ') }}</p>
  </section>

  <section v-if="infos.length" class="stack-sm">
    <h3 class="label">{{ t('station.infos') }}</h3>
    <p class="small">{{ infos.join(' · ') }}</p>
  </section>

  <section v-if="contact && (phoneLink || contact.mail || contact.website)" class="stack-sm">
    <h3 class="label">{{ t('station.contact') }}</h3>
    <p v-if="phoneLink" class="small">
      <a :href="phoneLink">{{ contact.telephone }}</a>
    </p>
    <p v-if="contact.mail" class="small contact">
      <a :href="`mailto:${contact.mail}`">{{ contact.mail }}</a>
    </p>
    <p v-if="contact.website" class="small contact">
      <a v-if="website" :href="website" target="_blank" rel="noopener">
        {{ contact.website }}
      </a>
      <template v-else>{{ contact.website }}</template>
    </p>
  </section>
</template>

<style scoped>
/* Below the button that closes the panel or the sheet. */
.favorite {
  flex: none;
  margin-right: -8px;
  color: var(--muted);
}

/* The filled star says it, no frame. */
.favorite.is-on {
  border-color: transparent;
  background: none;
  color: var(--accent-ink);
}

.is-open {
  background: var(--success-soft);
  color: var(--success-ink);
}

.actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2);
}

.actions > :first-child,
.actions > :last-child:nth-child(even) {
  grid-column: 1 / -1;
}

.actions > :last-child:nth-child(3) {
  grid-column: auto;
}

.fold {
  width: 100%;
  min-height: var(--touch);
  margin: -12px 0;
  padding: 0;
  border: 0;
  background: none;
}

.fold + dl {
  margin-top: 12px;
}

.contact {
  overflow-wrap: anywhere;
}
</style>
