<script setup lang="ts">
import { watch } from 'vue'
import { useAppStore } from './store/app'
import { useAppHistory } from './navigation/useAppHistory'
import { flushPendingSave } from './persistence/db'
import { startThemeSync } from './composables/useTheme'
import { DESKTOP, useMedia } from './composables/useMedia'
import AppNav from './components/shell/AppNav.vue'
import AppDrawer from './components/shell/AppDrawer.vue'
import AppSnackbar from './components/shell/AppSnackbar.vue'
import BackupDialogs from './components/BackupDialogs.vue'

const store = useAppStore()
// Created here first: it owns the browser history and the active car.
const history = useAppHistory()

store.initialize()
startThemeSync()

// A debounced settings save that is still pending must not be lost when
// the page is left or backgrounded.
window.addEventListener('pagehide', flushPendingSave)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushPendingSave()
})

// Shell (SPEC-v2 9.0): sidebar from 1024 px, drawer overlay below.
const desktop = useMedia(DESKTOP)
const drawerOpen = history.overlayModel('drawer')
watch(desktop, (isDesktop) => {
  if (isDesktop && drawerOpen.value) drawerOpen.value = false
})
</script>

<template>
  <div class="shell">
    <aside v-if="desktop" class="sidebar">
      <AppNav v-if="store.loaded" />
    </aside>
    <main class="main">
      <!-- Views render only once the history is in shape, so a deep-link
           rebuild (replace /, push the page) is not visible. -->
      <router-view v-if="store.loaded && history.ready.value" />
      <div v-else class="page-body" aria-busy="true">
        <div class="skeleton" style="height: 28px; width: 40%" />
        <div class="skeleton" style="height: 96px" />
        <div class="skeleton" style="height: 220px" />
      </div>
    </main>
  </div>
  <AppDrawer v-if="!desktop && store.loaded" v-model:open="drawerOpen" />
  <BackupDialogs v-if="store.loaded && history.ready.value" />
  <AppSnackbar />
</template>

<style scoped>
.shell {
  display: flex;
  min-height: 100dvh;
}

.sidebar {
  position: sticky;
  top: 0;
  flex: none;
  width: var(--sidebar-width);
  height: 100dvh;
  background: var(--sidebar);
  border-right: 1px solid var(--border);
}

.main {
  flex: 1 1 auto;
  min-width: 0;
}
</style>
