<script setup lang="ts">
import { computed } from 'vue'
import { carAverages, carSums } from '../domain/stats'
import type { Entry } from '../domain/types'
import { strings } from '../strings'
import MetricValue from './MetricValue.vue'

// v1 totals tile above the log (SPEC-v2 9.2, SPEC.md 9.2): sums over all
// entries, averages over the included ones, the sample hint when they differ.
// Tinted and with a label over every value, so it does not look like one more
// entry card (Julian, 11.12.2026).
const props = defineProps<{ entries: Entry[] }>()

const sums = computed(() => carSums(props.entries))
const averages = computed(() => carAverages(props.entries))
</script>

<template>
  <section class="card totals">
    <div class="totals-head">
      <h2 class="totals-label">{{ strings.totalsLabel }}</h2>
      <span class="totals-count">{{ strings.totalsCount(entries.length) }}</span>
    </div>
    <dl class="metric-grid">
      <div>
        <dt>{{ strings.totalsDistance }}</dt>
        <dd><MetricValue :value="sums.km" unit="km" format="km" /></dd>
      </div>
      <div>
        <dt>{{ strings.totalsQuantity }}</dt>
        <dd><MetricValue :value="sums.quantity" unit="l" format="liters" /></dd>
      </div>
      <div>
        <dt>{{ strings.totalsCost }}</dt>
        <dd><MetricValue :value="sums.cents" unit="€" format="money" /></dd>
      </div>
      <div>
        <dt>{{ strings.totalsConsumption }}</dt>
        <dd><MetricValue :value="averages.litersPer100Km" unit="l/100km" format="lPer100" /></dd>
      </div>
      <div>
        <dt>{{ strings.totalsCostPer100 }}</dt>
        <dd><MetricValue :value="averages.centsPer100Km" unit="€/100km" format="centsPer100" /></dd>
      </div>
      <div>
        <dt>{{ strings.totalsPrice }}</dt>
        <dd><MetricValue :value="averages.centsPerLiter" unit="€/l" format="centsPerLiter" /></dd>
      </div>
    </dl>
    <p v-if="averages.includedCount < averages.totalCount" class="hint">
      {{ strings.sampleHint(averages.includedCount, averages.totalCount) }}
    </p>
  </section>
</template>

<style scoped>
.totals {
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--accent-soft);
  border-color: transparent;
  border-radius: var(--radius-sheet);
}

.totals-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.totals-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--accent-text);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.totals-count {
  font-size: 12px;
  color: var(--ink-2);
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 8px;
  margin: 0;
}

.metric-grid dt {
  font-size: 12px;
  color: var(--ink-2);
}

.metric-grid dd {
  margin: 2px 0 0;
  min-width: 0;
}

@media (min-width: 1024px) {
  .metric-grid {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}
</style>
