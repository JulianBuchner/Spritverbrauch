<script setup lang="ts">
/** Active filters above the results, each can be removed there. */
import { computed } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import type { FilterControls } from '@/composables/useFacetFilter'
import { t } from '@/i18n'
import { isActive, type RangeFacet } from '@/lib/facets'

const props = defineProps<{ filter: FilterControls }>()

function rangeLabel({ range, format }: RangeFacet): string {
  const from = range.from === null ? '' : format(range.from)
  const to = range.to === null ? '' : format(range.to)
  if (from && to) return t('filter.between', { from, to })
  return from ? t('filter.atLeast', { value: from }) : t('filter.atMost', { value: to })
}

const chips = computed(() => {
  const { filter } = props
  const search = filter.text.value.trim()
  const active = filter.facets.value.filter(isActive).flatMap((facet) => {
    const { key, label } = facet
    if ('on' in facet) return [{ key, label, remove: () => filter.toggle(key) }]
    if ('range' in facet) {
      const none = { from: null, to: null }
      return [{ key, label: rangeLabel(facet), remove: () => filter.setRange(key, none) }]
    }
    return facet.options
      .filter((o) => o.selected)
      .map((o) => ({
        key: `${key}:${o.value}`,
        label: o.chip ?? o.label,
        remove: () => filter.toggle(key, o.value),
      }))
  })
  if (!search) return active
  const label = t('filter.quoted', { text: search })
  return [{ key: 'q', label, remove: filter.clearText }, ...active]
})
</script>

<template>
  <div v-if="chips.length" class="row-wrap" role="group" :aria-label="t('filter.active')">
    <button
      v-for="chip in chips"
      :key="chip.key"
      type="button"
      class="chip active-chip"
      :aria-label="t('filter.remove', { name: chip.label })"
      @click="chip.remove"
    >
      <span class="ellipsis">{{ chip.label }}</span>
      <AppIcon name="close" :size="14" />
    </button>
    <button type="button" class="btn btn-sm btn-ghost" @click="filter.reset()">
      {{ t('filter.reset') }}
    </button>
  </div>
</template>

<style scoped>
.active-chip {
  padding: 0 10px 0 12px;
  border-color: var(--accent);
  background: var(--accent-soft);
  font-size: var(--fs-sm);
}

@media (pointer: fine) {
  .active-chip {
    min-height: 34px;
  }
}
</style>
