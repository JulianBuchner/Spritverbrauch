<script setup lang="ts">
/**
 * What is known about one entry of a large area (AreaView.vue), like the station behind a pin. From
 * 1024 px it lies on the area at its left edge, right beside the list, so the area stays in sight;
 * below that it is a sheet. Esc and the back gesture close it.
 *
 *   <AreaView …>
 *     <MyMap />
 *     <template #panel>
 *       <AreaPanel :open="!!station" :title="station?.name ?? ''" @close="station = null">…</AreaPanel>
 *     </template>
 *   </AreaView>
 *
 * The area has to keep the chosen entry clear of it: `AREA_PANEL_WIDTH` (areaPanel.ts) is what it takes
 * from the left.
 */
import { onBeforeUnmount, onMounted } from 'vue'
import { useIsDesktop } from '@/composables/useMediaQuery'
import { useOverlayEntry } from '@/composables/useOverlayEntry'
import { overlayCount } from '@/router/overlays'
import { t } from '@/i18n'
import AppIcon from './AppIcon.vue'
import { AREA_PANEL_WIDTH } from './areaPanel'
import BaseSheet from './BaseSheet.vue'

const props = defineProps<{ open: boolean; title: string }>()
const emit = defineEmits<{ close: [] }>()

const isDesktop = useIsDesktop()

// The sheet has an entry of its own.
useOverlayEntry(
  () => props.open && isDesktop.value,
  () => emit('close'),
)

function onKey(e: KeyboardEvent) {
  // One entry is the panel itself, more are sheets on top of it.
  if (e.key === 'Escape' && props.open && isDesktop.value && overlayCount() <= 1) emit('close')
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <template v-if="isDesktop">
    <aside
      v-if="open"
      class="sheet panel"
      :style="{ width: `${AREA_PANEL_WIDTH}px` }"
      :aria-label="title"
    >
      <header class="head">
        <h2>{{ title }}</h2>
        <button
          type="button"
          class="btn btn-icon btn-ghost close"
          :aria-label="t('common.close')"
          @click="emit('close')"
        >
          <AppIcon name="close" :size="22" />
        </button>
      </header>
      <div class="body"><slot /></div>
    </aside>
  </template>
  <BaseSheet v-else :open="open" :title="title" @close="emit('close')"><slot /></BaseSheet>
</template>

<style scoped>
.panel {
  position: absolute;
  inset: 0 auto 0 0;
  /* Above the layers of a map library. */
  z-index: 1000;
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--border);
  background: var(--surface);
  box-shadow: var(--shadow-pop);
}

.head {
  flex: none;
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-2) 0 var(--space-4);
}

.head h2 {
  flex: 1;
  min-width: 0;
  padding: 9px 0;
  font-size: var(--fs-xl);
  overflow-wrap: anywhere;
}

.close {
  flex: none;
  color: var(--muted);
}

.body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: var(--space-2) var(--space-4) var(--space-5);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--border-strong) transparent;
}
</style>
