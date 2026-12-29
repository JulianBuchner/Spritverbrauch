<script setup lang="ts">
/** All filters below each other, for the column and the sheet of FilterView.vue. */
import type { FilterControls } from '@/composables/useFacetFilter'
import { formatNumber } from '@/i18n/format'
import FilterGroup from './FilterGroup.vue'
import FilterRange from './FilterRange.vue'

defineProps<{ filter: FilterControls }>()
</script>

<template>
  <div class="groups">
    <template v-for="facet in filter.facets.value" :key="facet.key">
      <label v-if="'on' in facet" class="switch">
        <input type="checkbox" :checked="facet.on" @change="filter.toggle(facet.key)" />
        <span class="grow">{{ facet.label }}</span>
        <span class="muted small tabular">{{ formatNumber(facet.count) }}</span>
      </label>
      <FilterRange
        v-else-if="'range' in facet"
        :facet="facet"
        @change="filter.setRange(facet.key, $event)"
      />
      <FilterGroup v-else :facet="facet" @toggle="filter.toggle(facet.key, $event)" />
    </template>
  </div>
</template>

<style scoped>
/* A line above every group; switches that follow each other belong together. */
.groups > * + :not(.switch),
.groups > :not(.switch) + .switch {
  border-top: 1px solid var(--divider);
}

.switch {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 38px;
  font-size: var(--fs-md);
  cursor: pointer;
}

.switch + :not(.switch) {
  margin-top: var(--space-2);
}

.switch input {
  flex: none;
  width: 18px;
  height: 18px;
  margin: 0;
  accent-color: var(--accent);
}

@media (pointer: coarse) {
  .switch {
    min-height: var(--touch);
  }
}
</style>
