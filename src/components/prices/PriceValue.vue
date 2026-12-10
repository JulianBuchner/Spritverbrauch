<script setup lang="ts">
import type { PriceView } from '../../../server/shared/api.ts'
import { formatMinPrice, formatPriceMilli } from '../../domain/format'

// A station's current price by the display rule (SPEC-v2 8.3): exact price,
// dimmed lower bound "≥ x,xxx", or "–".
withDefaults(defineProps<{ price: PriceView; large?: boolean; accent?: boolean }>(), {
  large: false,
  accent: false,
})
</script>

<template>
  <span class="price num" :class="{ large, accent, dim: price.kind !== 'exact' }">
    <template v-if="price.kind === 'exact'">{{ formatPriceMilli(price.priceMilli) }}</template>
    <template v-else-if="price.kind === 'min'">{{ formatMinPrice(price.minMilli) }}</template>
    <template v-else>–</template>
  </span>
</template>

<style scoped>
.price {
  font-size: 17px;
  font-weight: 600;
  white-space: nowrap;
  color: var(--ink);
}

.price.large {
  font-size: 34px;
  letter-spacing: -0.02em;
}

.price.accent {
  color: var(--accent-text);
}

.price.dim {
  color: var(--ink-3);
  font-weight: 500;
}
</style>
