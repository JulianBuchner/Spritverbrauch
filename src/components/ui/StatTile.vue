<script setup lang="ts">
/**
 * One key figure: label, big number, optional explanation. A box of its own in a `.stat-grid`. `busy` as
 * in BoxCard.vue. `to` makes the whole tile a link.
 */
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import BusyArea from './BusyArea.vue'

defineProps<{
  label: string
  value: string
  /** Behind the number and smaller, so that a long one fits into a narrow tile: "l/100 km". */
  unit?: string
  hint?: string
  busy?: boolean
  to?: RouteLocationRaw
}>()
</script>

<template>
  <component :is="to ? RouterLink : 'div'" class="card stat" v-bind="to ? { to } : {}">
    <span class="muted small">{{ label }}</span>
    <BusyArea class="values" :busy="busy">
      <strong class="num">
        {{ value }}<span v-if="unit" class="unit">{{ ` ${unit}` }}</span>
      </strong>
      <span v-if="hint" class="muted xsmall">{{ hint }}</span>
    </BusyArea>
  </component>
</template>

<style scoped>
.stat {
  container-type: inline-size;
}

.stat,
.values {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.num {
  /* A bit smaller in a narrow tile, so that a date or "26 h 14 min" fits into one line. */
  font-size: clamp(22px, 17cqi, var(--fs-3xl));
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.unit {
  color: var(--muted);
  font-family: var(--font-body);
  font-size: 0.55em;
  font-weight: 500;
}

a.stat {
  color: var(--text);
}

@media (hover: hover) {
  a.stat:hover {
    border-color: var(--border-strong);
    color: var(--text);
  }
}
</style>
