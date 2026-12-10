<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { EllipsisVertical } from 'lucide-vue-next'
import { strings } from '../../strings'

// ⋮ menu. The open state is an overlay of the history (back closes it).
const open = defineModel<boolean>('open', { required: true })
withDefaults(defineProps<{ label?: string }>(), { label: strings.moreActions })

const wrap = ref<HTMLElement | null>(null)

function onPointerDown(event: PointerEvent) {
  if (wrap.value && event.target instanceof Node && !wrap.value.contains(event.target)) {
    open.value = false
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') open.value = false
}

function listen(on: boolean) {
  if (on) {
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeydown)
  } else {
    document.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('keydown', onKeydown)
  }
}

watch(open, (isOpen) => listen(isOpen))
onBeforeUnmount(() => listen(false))
</script>

<template>
  <div ref="wrap" class="menu-wrap">
    <button
      type="button"
      class="icon-btn menu-trigger"
      :aria-label="label"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="open = !open"
    >
      <EllipsisVertical :size="18" />
    </button>
    <div v-if="open" class="menu" role="menu">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.menu-wrap {
  position: relative;
}

.menu-trigger {
  color: var(--ink-2);
}

.menu {
  position: absolute;
  right: 0;
  top: calc(100% + 4px);
  z-index: 25;
  min-width: 168px;
  padding: 4px;
  border-radius: var(--radius-card);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.menu :slotted(button) {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: var(--tap);
  padding: 0 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}

.menu :slotted(button:hover) {
  background: var(--surface-2);
}

.menu :slotted(.menu-danger) {
  color: var(--danger);
}
</style>
