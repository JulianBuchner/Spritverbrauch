<script setup lang="ts">
/**
 * Log (SPEC-v2 9.2): all entries of the car by year, newest first, with the sum of all on top. One
 * topic, so no boxes. A line opens its entry.
 */
import { computed } from 'vue'
import LogLine, { type LogFigures } from '@/components/entry/LogLine.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import GroupedList, { type Group } from '@/components/ui/GroupedList.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useEntryBestDiffs } from '@/data/usePriceData'
import { carAverages, carSums, entryMetrics, sortEntriesForDisplay } from '@/domain/stats'
import type { Entry } from '@/domain/types'
import { t, tn } from '@/i18n'
import { money, quantity, weekday } from '@/lib/format'
import { useAppStore } from '@/stores/app'

const store = useAppStore()

const entries = computed(() => sortEntriesForDisplay(store.activeEntries))
const diffs = useEntryBestDiffs(entries)

const total = computed<LogFigures>(() => {
  const sums = carSums(entries.value)
  return {
    ...carAverages(entries.value),
    km: sums.km,
    quantity: quantity(sums.quantity, store.activeCar?.energyTypes[0] ?? 'diesel'),
    cents: sums.cents,
    diff: null,
  }
})
const averages = computed(() => carAverages(entries.value))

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
    <PageHeader :title="t('nav.log')" :subtitle="store.activeCar?.name" />

    <EmptyState
      v-if="!store.activeCar"
      icon="car"
      :title="t('cars.none')"
      :text="t('cars.noneText')"
    >
      <RouterLink class="btn btn-primary" to="/cars">{{ t('nav.cars') }}</RouterLink>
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
      <section class="total">
        <LogLine
          :title="t('log.total')"
          :sub="
            averages.includedCount < averages.totalCount
              ? t('overview.sample', {
                  included: averages.includedCount,
                  total: averages.totalCount,
                })
              : tn('log.entries', entries.length)
          "
          :figures="total"
        />
      </section>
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

<style scoped>
/* In line with the rows below, which go 12 px beyond the text for their ground. */
.total {
  display: flex;
  padding: var(--space-3) 0;
  border-block: 1px solid var(--border);
}

.total :deep(.title),
.total :deep(.figures > *) {
  font-weight: 600;
}
</style>
