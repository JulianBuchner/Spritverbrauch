<script setup lang="ts">
/**
 * Row of a ranking whose entries need more than a bar: place, name with a second line, up to two
 * values at the right end and a bar below the name. Put it into a `.list.list-divided`.
 *
 *   <RankRow :rank="1" :name="…" :value="…" :share="0.8" :to="…">
 *     <template #media><img … /></template>          a picture before the name
 *   </RankRow>
 *
 * For names and numbers alone there is BarChart.vue with `kind="rows"`.
 */
import { RouterLink, type RouteLocationRaw } from 'vue-router'

defineProps<{
  rank?: number
  name: string
  sub?: string | null
  value: string
  note?: string
  /** 0 to 1: length of the bar below the name. */
  share?: number
  /** The row is a link. */
  to?: RouteLocationRaw
}>()
</script>

<template>
  <component :is="to ? RouterLink : 'div'" class="list-row" v-bind="to ? { to } : {}">
    <span v-if="rank" class="rank muted small tabular">{{ rank }}</span>
    <slot name="media" />
    <span class="list-row-main">
      <span class="list-row-title" :title="name">{{ name }}</span>
      <span v-if="sub" class="list-row-sub" :title="sub">{{ sub }}</span>
      <span v-if="share !== undefined" class="bar" aria-hidden="true">
        <span :style="{ width: `${share * 100}%` }"></span>
      </span>
    </span>
    <span class="values tabular">
      <strong>{{ value }}</strong>
      <span v-if="note" class="muted xsmall">{{ note }}</span>
    </span>
  </component>
</template>

<style scoped>
.rank {
  flex: none;
  width: 20px;
  text-align: right;
}

.bar {
  height: 4px;
  margin-top: 2px;
  overflow: hidden;
  border-radius: var(--radius-xs);
  background: var(--track);
}

.bar > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--accent);
}

.values {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  color: var(--text);
  font-size: var(--fs-md);
  white-space: nowrap;
}

strong {
  font-weight: 600;
}
</style>
