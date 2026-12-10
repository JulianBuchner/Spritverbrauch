<script setup lang="ts">
import { ref } from 'vue'
import { useOverlayBehaviour } from '../../composables/useOverlayBehaviour'
import { strings } from '../../strings'
import AppNav from './AppNav.vue'

// Navigation as an overlay drawer below 1024 px (SPEC-v2 9.0). The open
// state is the history overlay 'drawer'; picking a page or a car closes it
// in the same history step.
const open = defineModel<boolean>('open', { required: true })
const panel = ref<HTMLElement | null>(null)

useOverlayBehaviour(open, panel, () => {
  open.value = false
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="drawer-overlay">
      <div class="scrim" @click="open = false" />
      <aside
        ref="panel"
        class="drawer"
        role="dialog"
        aria-modal="true"
        :aria-label="strings.mainNavigation"
        tabindex="-1"
      >
        <AppNav />
      </aside>
    </div>
  </Teleport>
</template>

<style scoped>
.drawer-overlay {
  position: fixed;
  inset: 0;
  z-index: 40;
}

.scrim {
  position: absolute;
  inset: 0;
  background: var(--scrim);
}

.drawer {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: min(var(--sidebar-width) + 48px, 85vw);
  background: var(--sidebar);
  border-right: 1px solid var(--border);
  box-shadow: var(--shadow);
  outline: none;
  padding-top: env(safe-area-inset-top);
}

@media (prefers-reduced-motion: no-preference) {
  .drawer {
    animation: drawer-in 0.18s ease-out;
  }
}

@keyframes drawer-in {
  from {
    transform: translateX(-24px);
    opacity: 0.6;
  }
}
</style>
