<script setup lang="ts">
import { computed } from 'vue'
import { carAverages, carSums } from '../domain/stats'
import type { Entry } from '../domain/types'
import { strings } from '../strings'
import MetricValue from './MetricValue.vue'

// v1 totals tile above the log (SPEC-v2 9.2, SPEC.md 9.2): sums over all
// entries, averages over the included ones, the sample hint when they differ.
const props = defineProps<{ entries: Entry[] }>()

const sums = computed(() => carSums(props.entries))
const averages = computed(() => carAverages(props.entries))
</script>

<template>
  <section class="card totals">
    <h2 class="totals-label">{{ strings.totalsLabel }}</h2>
    <div class="metric-grid">
      <MetricValue :value="sums.km" unit="km" format="km" />
      <MetricValue :value="sums.quantity" unit="l" format="liters" />
      <MetricValue :value="sums.cents" unit="€" format="money" />
      <MetricValue :value="averages.litersPer100Km" unit="l/100km" format="lPer100" />
      <MetricValue :value="averages.centsPer100Km" unit="€/100km" format="centsPer100" />
      <MetricValue :value="averages.centsPerLiter" unit="€/l" format="centsPerLiter" />
    </div>
    <p v-if="averages.includedCount < averages.totalCount" class="hint">
      {{ strings.sampleHint(averages.includedCount, averages.totalCount) }}
    </p>
  </section>
</template>

<style scoped>
.totals {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.totals-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--accent-text);
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  justify-items: start;
  gap: 4px 8px;
}
</style>
