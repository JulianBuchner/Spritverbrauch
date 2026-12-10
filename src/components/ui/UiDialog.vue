<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { X } from 'lucide-vue-next'
import { DESKTOP, useMedia } from '../../composables/useMedia'
import { useOverlayBehaviour } from '../../composables/useOverlayBehaviour'
import { strings } from '../../strings'

// Dialog, or with `sheet` a sheet from the bottom on phones that becomes a
// dialog from 1024 px (SPEC-v2 9.4). The open state normally comes from
// useAppHistory().overlayModel(id), so back closes it.
const open = defineModel<boolean>('open', { required: true })
const props = withDefaults(
  defineProps<{
    title?: string
    /** Dialog width in px. */
    width?: number
    sheet?: boolean
    /** Sheet at full height (station picker). */
    fullHeight?: boolean
    /** Hides the close button in the header (confirmation dialogs). */
    noClose?: boolean
  }>(),
  { title: undefined, width: 420, sheet: false, fullHeight: false, noClose: false },
)

const desktop = useMedia(DESKTOP)
const asSheet = computed(() => props.sheet && !desktop.value)
const panel = ref<HTMLElement | null>(null)
const titleId = useId()

function close() {
  open.value = false
}

useOverlayBehaviour(open, panel, close)
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="overlay" :class="{ 'as-sheet': asSheet, 'full-height': fullHeight }">
      <div class="scrim" @click="close" />
      <div
        ref="panel"
        class="panel"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title ? titleId : undefined"
        tabindex="-1"
        :style="{ '--dialog-width': `${width}px` }"
      >
        <div v-if="asSheet" class="grabber" aria-hidden="true" />
        <header v-if="title || $slots.header" class="panel-head">
          <slot name="header">
            <h2 :id="titleId" class="panel-title">{{ title }}</h2>
          </slot>
          <button v-if="!noClose" type="button" class="icon-btn" :aria-label="strings.close" @click="close">
            <X :size="20" />
          </button>
        </header>
        <div class="panel-body">
          <slot />
        </div>
        <footer v-if="$slots.actions" class="panel-actions">
          <slot name="actions" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.scrim {
  position: absolute;
  inset: 0;
  background: var(--scrim);
}

.panel {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(var(--dialog-width), 100%);
  max-height: calc(100dvh - 32px);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sheet);
  box-shadow: var(--shadow);
  outline: none;
}

.full-height:not(.as-sheet) .panel {
  height: min(720px, calc(100dvh - 32px));
}

.as-sheet {
  align-items: flex-end;
  padding: 0;
}

.as-sheet .panel {
  width: 100%;
  max-height: calc(100dvh - 24px);
  border-radius: var(--radius-sheet-top) var(--radius-sheet-top) 0 0;
  border-bottom: 0;
  padding-bottom: env(safe-area-inset-bottom);
}

.as-sheet.full-height .panel {
  height: calc(100dvh - 24px);
}

.grabber {
  width: 36px;
  height: 4px;
  border-radius: var(--radius-pill);
  background: var(--surface-3);
  margin: 8px auto 0;
  flex: none;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 8px 4px 18px;
  flex: none;
}

.panel-title {
  font-family: var(--font-num);
  font-size: 18px;
  font-weight: 600;
}

.panel-body {
  padding: 8px 18px 16px;
  overflow-y: auto;
  min-height: 0;
  flex: 1 1 auto;
}

.panel-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 18px 16px;
  border-top: 1px solid var(--border);
  flex: none;
}

@media (prefers-reduced-motion: no-preference) {
  .as-sheet .panel {
    animation: sheet-in 0.18s ease-out;
  }
}

@keyframes sheet-in {
  from {
    transform: translateY(24px);
    opacity: 0.6;
  }
}
</style>
