<script setup lang="ts">
/**
 * What was paid more or less than the best price at the commute (SPEC-v2 7.6). The sign and the word say it
 * without the colour too; "–" where it is not known.
 */
import { t } from '@/i18n'
import { ctDiff } from '@/lib/format'

defineProps<{
  /** Tenths of a cent. */
  diff: number | null
  /** With "ggü. Bestpreis" behind it, where no heading says so. */
  named?: boolean
}>()
</script>

<template>
  <span v-if="diff === null" class="muted">–</span>
  <span v-else-if="diff === 0" class="good">{{ t('entry.bestPrice') }}</span>
  <span v-else class="tabular" :class="diff > 0 ? 'bad' : 'good'">{{
    named ? `${ctDiff(diff)} ${t('entry.vsBest')}` : ctDiff(diff)
  }}</span>
</template>

<style scoped>
.good {
  color: var(--success-ink);
}

.bad {
  color: var(--warning-ink);
}
</style>
