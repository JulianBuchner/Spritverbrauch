<script setup lang="ts">
/** A number from … to … among the filters. Applies on Enter or when a field is left. */
import { ref, watch } from 'vue'
import { t } from '@/i18n'
import { numberInput, parseNumber } from '@/i18n/format'
import type { Range, RangeFacet } from '@/lib/facets'

const props = defineProps<{ facet: RangeFacet }>()
const emit = defineEmits<{ change: [range: Range] }>()

const from = ref('')
const to = ref('')
watch(
  () => props.facet.range,
  (range) => {
    from.value = numberInput(range.from)
    to.value = numberInput(range.to)
  },
  { immediate: true },
)

function apply() {
  const { range } = props.facet
  // Not understood: back to the last valid value.
  const next = {
    from: parseNumber(from.value) ?? (from.value.trim() ? range.from : null),
    to: parseNumber(to.value) ?? (to.value.trim() ? range.to : null),
  }
  from.value = numberInput(next.from)
  to.value = numberInput(next.to)
  if (next.from !== range.from || next.to !== range.to) emit('change', next)
}
</script>

<template>
  <section class="range">
    <h3>{{ facet.label }}</h3>
    <div class="fields">
      <input
        v-model="from"
        class="input tabular"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        :placeholder="t('filter.from')"
        :aria-label="t('filter.rangeFrom', { name: facet.label })"
        @change="apply"
        @keydown.enter.prevent="apply"
      />
      <span aria-hidden="true">–</span>
      <input
        v-model="to"
        class="input tabular"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        :placeholder="t('filter.to')"
        :aria-label="t('filter.rangeTo', { name: facet.label })"
        @change="apply"
        @keydown.enter.prevent="apply"
      />
    </div>
  </section>
</template>

<style scoped>
.range {
  padding: var(--space-3) 0 var(--space-4);
}

h3 {
  margin-bottom: var(--space-2);
  font-family: var(--font-body);
  font-weight: 600;
}

.fields {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--muted);
}
</style>
