<script setup lang="ts">
/**
 * The sum of the whole log, set apart from its lines: a tinted ground and big figures. Sums first, then
 * the averages: beside each other, below each other or in two columns.
 */
import { computed } from 'vue'
import { carAverages, carSums } from '@/domain/stats'
import type { EnergyType, Entry } from '@/domain/types'
import { t, tn } from '@/i18n'
import { km, lPer100, money, moneyPer100, moneyPerLiter, quantity, withUnit } from '@/lib/format'

const props = defineProps<{ entries: Entry[]; energy: EnergyType }>()

const averages = computed(() => carAverages(props.entries))
const figures = computed(() => {
  const sums = carSums(props.entries)
  const { litersPer100Km, centsPer100Km, centsPerLiter } = averages.value
  return [
    { label: t('overview.distance'), ...withUnit(km(sums.km)) },
    { label: t('log.fueled'), ...withUnit(quantity(sums.quantity, props.energy)) },
    { label: t('log.costs'), ...withUnit(money(sums.cents)) },
    { label: t('overview.average'), ...withUnit(lPer100(litersPer100Km)) },
    { label: t('overview.costPer100'), ...withUnit(moneyPer100(centsPer100Km)) },
    { label: t('overview.pricePerLiter'), ...withUnit(moneyPerLiter(centsPerLiter)) },
  ]
})
</script>

<template>
  <section class="total" aria-labelledby="log-total">
    <header class="row-between">
      <h2 id="log-total">{{ t('log.total') }}</h2>
      <p class="small">
        {{
          averages.includedCount < averages.totalCount
            ? t('overview.sample', {
                included: averages.includedCount,
                total: averages.totalCount,
              })
            : tn('log.entries', entries.length)
        }}
      </p>
    </header>
    <dl class="figures">
      <div v-for="{ label, value, unit } in figures" :key="label">
        <dt class="small">{{ label }}</dt>
        <dd class="num">
          {{ value }}<span v-if="unit" class="unit">{{ ` ${unit}` }}</span>
        </dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
/* As wide as the bars of the years below, its text in line with theirs. */
.total {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-inline: calc(-1 * var(--space-3));
  padding: var(--space-4) var(--space-3);
  border-radius: var(--radius-lg);
  background: var(--accent-soft);
}

.total h2 {
  color: var(--accent-ink);
  font-size: var(--fs-lg);
}

.total p,
.total dt,
.unit {
  color: var(--text-2);
}

/* Sums on the left, averages on the right. */
.figures {
  display: grid;
  grid-template-rows: repeat(3, auto);
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: var(--space-3) var(--space-4);
}

.figures dd {
  font-size: var(--fs-2xl);
  line-height: 1.25;
  white-space: nowrap;
}

.unit {
  font-family: var(--font-body);
  font-size: 0.55em;
  font-weight: 500;
}

@container (min-width: 560px) {
  .figures {
    grid-template: auto / repeat(3, minmax(0, 1fr));
    grid-auto-flow: row;
  }

  .figures dd {
    font-size: var(--fs-3xl);
  }
}

@container (min-width: 1000px) {
  .figures {
    grid-template-columns: repeat(6, auto);
    justify-content: space-between;
  }
}
</style>
