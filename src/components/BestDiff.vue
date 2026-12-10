<script setup lang="ts">
import { formatCtDiff } from '../domain/format'
import { strings } from '../strings'

// Difference to the best commute price (SPEC-v2 7.6): above in --warn,
// "Bestpreis" or below in --good, `–` without a value.
withDefaults(defineProps<{ diff: number | null; suffix?: boolean }>(), { suffix: false })
</script>

<template>
  <span v-if="diff === null" class="muted">–</span>
  <span v-else-if="diff === 0" class="good">{{ strings.bestPrice }}</span>
  <span v-else :class="diff > 0 ? 'warn' : 'good'"
    >{{ formatCtDiff(diff) }}<template v-if="suffix"> {{ strings.vsBest }}</template></span
  >
</template>
