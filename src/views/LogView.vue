<script setup lang="ts">
/**
 * Log (SPEC-v2 9.2): all entries of the car by year, newest first, with the sum of all on top. A line
 * opens its entry.
 */
import { computed } from 'vue'
import LogLine, { type LogFigures } from '@/components/entry/LogLine.vue'
import LogTotal from '@/components/entry/LogTotal.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import GroupedList, { type Group } from '@/components/ui/GroupedList.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useEntryBestDiffs } from '@/data/usePriceData'
import { carSums, entryMetrics, sortEntriesForDisplay } from '@/domain/stats'
import type { Entry } from '@/domain/types'
import { t } from '@/i18n'
import { money, quantity, weekday } from '@/lib/format'
import { useAppStore } from '@/stores/app'

const store = useAppStore()

const entries = computed(() => sortEntriesForDisplay(store.activeEntries))
const diffs = useEntryBestDiffs(entries)

const figures = (entry: Entry): LogFigures => ({
  ...entryMetrics(entry),
  km: entry.tripKm,
  quantity: quantity(entry.quantity, entry.energyType),
  cents: entry.costCents,
  diff: diffs.value.get(entry.id) ?? null,
})

/** The year is in the heading of the group. */
function when({ date, time }: Entry): string {
  const text = weekday(date, date)
  return time ? `${text} · ${time}` : text
}

function where({ source, station, countInStats }: Entry): string {
  const place = source === 'canister' ? t('log.canister') : station?.name
  return [place, countInStats ? null : t('log.notCounted')].filter(Boolean).join(' · ')
}

const groups = computed<Group<Entry>[]>(() => {
  const years = new Map<string, Entry[]>()
  for (const entry of entries.value) {
    const year = entry.date.slice(0, 4)
    years.set(year, [...(years.get(year) ?? []), entry])
  }
  return [...years].map(([year, items]) => ({
    key: year,
    label: year,
    note: money(carSums(items).cents),
    items,
  }))
})
</script>

<template>
  <div class="page page-table">
    <PageHeader :title="t('nav.log')" />

    <EmptyState
      v-if="!store.activeCar"
      icon="car"
      :title="t('cars.none')"
      :text="t('cars.noneText')"
    >
      <RouterLink class="btn btn-primary" to="/einstellungen">
        {{ t('settings.title') }}
      </RouterLink>
    </EmptyState>
    <EmptyState
      v-else-if="!entries.length"
      icon="list"
      :title="t('log.empty')"
      :text="t('log.emptyText')"
    >
      <RouterLink v-if="store.canAddEntry" class="btn btn-primary" to="/entry/new">
        {{ t('entry.new') }}
      </RouterLink>
    </EmptyState>

    <template v-else>
      <LogTotal :entries="entries" :energy="store.activeCar.energyTypes[0]" />
      <GroupedList :groups="groups">
        <template #default="{ item }">
          <RouterLink class="list-row" :to="`/entry/${item.id}`">
            <LogLine :title="when(item)" :sub="where(item)" :figures="figures(item)" />
          </RouterLink>
        </template>
      </GroupedList>
    </template>
  </div>
</template>
