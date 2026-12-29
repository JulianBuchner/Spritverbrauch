<script setup lang="ts">
/** Price of a station as the app knows it (SPEC-v2 8.3): exact, "≥ 1,899" in grey, or "–". */
import type { PriceView } from '../../../server/shared/api.ts'
import { minPrice, price as exactPrice } from '@/lib/format'

defineProps<{ price: PriceView; large?: boolean }>()
</script>

<template>
  <span class="num price" :class="{ 'is-large': large, muted: price.kind !== 'exact' }">
    <template v-if="price.kind === 'exact'">{{ exactPrice(price.priceMilli) }}</template>
    <template v-else-if="price.kind === 'min'">{{ minPrice(price.minMilli) }}</template>
    <template v-else>–</template>
  </span>
</template>

<style scoped>
.price {
  font-size: var(--fs-lg);
  line-height: 1.2;
  white-space: nowrap;
}

/* Also at the end of a row, where the rest is grey. */
.price:not(.muted) {
  color: var(--text);
}

.is-large {
  font-size: 34px;
  letter-spacing: -0.02em;
}
</style>
