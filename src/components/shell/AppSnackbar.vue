<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { useAppStore } from '../../store/app'

// Shows the store's snackbar queue one message at a time, with an optional
// action (SPEC-v2 9.0, e.g. "Eintrag gelöscht · Widerrufen").
const store = useAppStore()
const current = computed(() => store.snackbarQueue[0] ?? null)
let timer: number | undefined

watch(
  current,
  (message) => {
    window.clearTimeout(timer)
    if (message) timer = window.setTimeout(() => store.dismissSnackbar(), message.timeoutMs)
  },
  { immediate: true },
)
onBeforeUnmount(() => window.clearTimeout(timer))

function onAction() {
  current.value?.action?.onAction()
  store.dismissSnackbar()
}
</script>

<template>
  <div class="snackbar-host" role="status" aria-live="polite">
    <div v-if="current" :key="current.id" class="snackbar">
      <span class="snackbar-text">{{ current.text }}</span>
      <button v-if="current.action" type="button" class="snackbar-action" @click="onAction">
        {{ current.action.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.snackbar-host {
  position: fixed;
  left: 16px;
  right: 16px;
  bottom: calc(16px + env(safe-area-inset-bottom));
  z-index: 60;
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.snackbar {
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 560px;
  min-height: 48px;
  padding: 6px 8px 6px 16px;
  border-radius: var(--radius-card);
  background: var(--surface-3);
  color: var(--ink);
  box-shadow: var(--shadow);
  pointer-events: auto;
}

.snackbar-text {
  flex: 1 1 auto;
  padding: 6px 0;
}

.snackbar-action {
  flex: none;
  min-height: 36px;
  padding: 0 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--accent-text);
  font-weight: 600;
  cursor: pointer;
}

.snackbar-action:hover {
  background: var(--accent-soft);
}
</style>
