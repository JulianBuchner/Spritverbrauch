<script setup lang="ts">
/**
 * One large area that fills the window below the title: a map, a cloud. The page has the class
 * `page-fill`. With the slot `list` a list stands beside it from 1024 px and scrolls on its own;
 * below that a switch shows one of the two (`v-model:shown`), with room for a button in
 * `beside`. `tools` are icon buttons on the area, `panel` is for AreaPanel.vue, which shows one entry.
 *
 *   <div class="page page-fill">
 *     <PageHeader …/>
 *     <AreaView :area-label="…" :list-label="…">
 *       <MyMap />
 *       <template #tools><button class="btn btn-icon" …/></template>
 *       <template #list>…</template>
 *     </AreaView>
 *   </div>
 */
import { computed, useSlots } from 'vue'
import { useIsDesktop } from '@/composables/useMediaQuery'
import SegmentedControl from './SegmentedControl.vue'

const props = defineProps<{
  /** Name of the area for screen readers and on the switch. */
  areaLabel: string
  listLabel?: string
  /** On phones the list comes first: also start with `shown` = `list` then. */
  listFirst?: boolean
}>()

const slots = useSlots()
const isDesktop = useIsDesktop()
const shown = defineModel<'area' | 'list'>('shown', { default: 'area' })
const hasSwitch = computed(() => !!slots.list && !isDesktop.value)
const options = computed(() => {
  const area = { value: 'area' as const, label: props.areaLabel }
  const list = { value: 'list' as const, label: props.listLabel ?? '' }
  return props.listFirst ? [list, area] : [area, list]
})
</script>

<template>
  <div v-if="hasSwitch" class="switch">
    <SegmentedControl v-model="shown" class="grow" :label="areaLabel" :options="options" />
    <slot name="beside" />
  </div>
  <div class="panes" :class="{ 'has-list': $slots.list }">
    <div v-if="$slots.list && (isDesktop || shown === 'list')" class="list-pane">
      <slot name="list" />
    </div>
    <section v-if="!hasSwitch || shown === 'area'" class="area" :aria-label="areaLabel">
      <slot />
      <div v-if="$slots.tools" class="tools"><slot name="tools" /></div>
      <slot v-if="isDesktop" name="panel" />
    </section>
  </div>
  <!-- A sheet there, also while the list is shown and the area is gone. -->
  <slot v-if="!isDesktop" name="panel" />
</template>

<style scoped>
.switch {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.panes {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

/* Phones: from edge to edge and down to the end of the screen, below the round button. */
.area {
  --ground: var(--surface);

  position: relative;
  flex: 1 1 0;
  min-height: 320px;
  margin: 0 calc(-1 * var(--gutter));
  overflow: clip;
  border-top: 1px solid var(--border);
  background: var(--surface);
}

.list-pane {
  padding-bottom: calc(var(--fab-size) + 48px);
}

.tools {
  position: absolute;
  top: var(--space-3);
  right: var(--space-3);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.tools :slotted(.btn) {
  border-color: var(--border);
  background: var(--raised);
}

@media (min-width: 1024px) {
  .panes {
    flex: 1 1 0;
    min-height: 420px;
  }

  .panes.has-list {
    display: grid;
    grid-template: minmax(0, 1fr) / clamp(300px, 28%, 380px) minmax(0, 1fr);
    gap: var(--space-6);
  }

  .area {
    min-height: 0;
    margin: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
  }

  /* Room for the ground of a row on hover, which reaches beyond the text. */
  .list-pane {
    /* Or hidden texts of rows far down (`.visually-hidden`) make the page itself longer. */
    position: relative;
    margin-left: calc(-1 * var(--space-3));
    padding: 0 var(--space-3);
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: var(--border-strong) transparent;
  }
}
</style>
