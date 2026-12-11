<script setup lang="ts">
import { formatCtDiff } from '../domain/format'
import { strings } from '../strings'

// Difference to the best commute price (SPEC-v2 7.6): above in --warn,
// "Bestpreis" or below in --good, `–` without a value.
withDefaults(defineProps<{ diff: number | null; suffix?: boolean }>(), { suffix: false })
// The suffix text is part of one expression: as a separate template text node
// Vue's whitespace handling dropped the space before it ("ctggü.").
</script>

<template>
  <span v-if="diff === null" class="muted">–</span>
  <span v-else-if="diff === 0" class="good">{{ strings.bestPrice }}</span>
  <span v-else :class="diff > 0 ? 'warn' : 'good'">{{
    suffix ? `${formatCtDiff(diff)} ${strings.vsBest}` : formatCtDiff(diff)
  }}</span
  >
</template>
