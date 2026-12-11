<script setup lang="ts">
import { computed } from 'vue'
import { sortEntriesForDisplay } from '../domain/stats'
import { useAppStore } from '../store/app'
import { useToday } from '../composables/useNow'
import { useEntryBestDiffs } from '../composables/usePriceData'
import { strings } from '../strings'
import PageLayout from '../components/shell/PageLayout.vue'
import EntryCard from '../components/EntryCard.vue'
import TotalsCard from '../components/TotalsCard.vue'

// Log (SPEC-v2 9.2): totals tile, then all entries of the active car, newest
// first (stable, as v1).
const store = useAppStore()
const today = useToday()

const entries = computed(() =>
  store.database.entries.filter((entry) => entry.carId === store.activeCarId),
)
const sorted = computed(() => sortEntriesForDisplay(entries.value))
const diffs = useEntryBestDiffs(sorted)
</script>

<template>
  <PageLayout :title="strings.logTitle" :subtitle="store.activeCar?.name ?? null" fab>
    <div class="page-body with-fab">
      <p v-if="!store.activeCar" class="card hint">{{ strings.emptyNoCarsHint }}</p>
      <template v-else>
        <TotalsCard :entries="entries" class="log-width" />
        <h2 v-if="sorted.length > 0" class="list-title log-width">{{ strings.logEntriesTitle }}</h2>
        <p v-if="sorted.length === 0" class="hint">{{ strings.emptyNoEntriesHint }}</p>
        <div v-else class="entry-list">
          <EntryCard
            v-for="entry in sorted"
            :key="entry.id"
            :entry="entry"
            :today="today"
            :diff="diffs.get(entry.id) ?? null"
          />
        </div>
      </template>
    </div>
  </PageLayout>
</template>

<style scoped>
.log-width,
.entry-list {
  max-width: 760px;
}

.list-title {
  margin-top: 6px;
  font-size: 15px;
}

.entry-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--card-gap);
}

@media (min-width: 1024px) {
  .log-width,
  .entry-list {
    max-width: none;
  }

  .entry-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
