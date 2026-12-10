<script setup lang="ts">
import { computed } from 'vue'
import {
  formatCentsPer100,
  formatCentsPerLiter,
  formatKm,
  formatLiters,
  formatLPer100,
  formatMoney,
} from '../domain/format'

// Value with the unit glued on, on a common baseline, no space; `–` for null
// (SPEC.md 11, SPEC-v2 10.4). Value in Space Grotesk 600, unit in Inter 500
// at 0.55 x the value size in --ink-2. Sizes: md 20 px (cards), lg 28 px (tiles).
const props = withDefaults(
  defineProps<{
    value: number | null
    unit: string
    format: 'km' | 'liters' | 'money' | 'lPer100' | 'centsPer100' | 'centsPerLiter'
    size?: 'md' | 'lg'
  }>(),
  { size: 'md' },
)

const formatters = {
  km: formatKm,
  liters: formatLiters,
  money: formatMoney,
  lPer100: formatLPer100,
  centsPer100: formatCentsPer100,
  centsPerLiter: formatCentsPerLiter,
} as const

const formatted = computed(() => formatters[props.format](props.value))
</script>

<template>
  <span class="mv" :class="`mv-${size}`">
    <span class="mv-val">{{ formatted }}</span><span class="mv-unit">{{ unit }}</span>
  </span>
</template>

<style scoped>
.mv {
  display: inline-flex;
  align-items: baseline;
  white-space: nowrap;
  --mv-size: 20px;
}

.mv-lg {
  --mv-size: 28px;
}

.mv-val {
  font-family: var(--font-num);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  font-size: var(--mv-size);
  letter-spacing: -0.01em;
  color: var(--ink);
}

.mv-unit {
  font-family: var(--font-text);
  font-weight: 500;
  font-size: calc(var(--mv-size) * 0.55);
  color: var(--ink-2);
}
</style>
