<script setup lang="ts">
/**
 * Period in a filter row: chips, and two days for an own period. Below 1024 px the chips scroll
 * sideways to the edge of the screen.
 *
 *   <PeriodFilter v-model:period="…" v-model:from="…" v-model:to="…" :periods="['days30', 'all']" />
 */
import { computed } from 'vue'
import ChipSelect from '@/components/ui/ChipSelect.vue'
import { t } from '@/i18n'
import type { Period } from '@/lib/period'

const props = defineProps<{ periods: readonly Period[] }>()
const period = defineModel<Period>('period', { required: true })
const from = defineModel<string>('from', { default: '' })
const to = defineModel<string>('to', { default: '' })

const options = computed(() =>
  props.periods.map((value) => ({ value, label: t(`period.${value}`) })),
)

function pick(next: Period | null) {
  if (!next) return
  period.value = next
  if (next === 'custom') return
  from.value = ''
  to.value = ''
}
</script>

<template>
  <div class="period">
    <ChipSelect
      :model-value="period"
      :options="options"
      :label="t('period.label')"
      scroll
      @update:model-value="pick"
    />
    <div v-if="period === 'custom'" class="days">
      <input v-model="from" type="date" class="input" :aria-label="t('period.from')" />
      <span class="muted" aria-hidden="true">–</span>
      <input v-model="to" type="date" class="input" :aria-label="t('period.to')" />
    </div>
  </div>
</template>

<style scoped>
.period {
  flex: 1 1 100%;
  min-width: 0;
}

.days {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.days .input {
  flex: 1;
  min-width: 0;
}

@media (min-width: 640px) {
  .days .input {
    flex: 0 0 160px;
  }
}

@media (min-width: 1024px) {
  .period {
    flex: 0 1 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .days {
    margin-top: 0;
  }
}
</style>
