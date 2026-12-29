<script setup lang="ts">
/**
 * The sidebar frame with what this app has around every page: the data are loaded and the browser
 * history is brought into shape before the first page shows, and the import has its sheets here,
 * because two pages start it.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ImportSheets from '@/components/settings/ImportSheets.vue'
import SkeletonBlock from '@/components/ui/SkeletonBlock.vue'
import { flushPendingSave } from '@/data/db'
import { takeOverOldSettings } from '@/data/oldSettings'
import SidebarFrame from '@/frames/sidebar/SidebarFrame.vue'
import { installAppHistory } from '@/navigation/appHistory'
import { registerServiceWorker } from '@/serviceWorker'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const ready = ref(false)
void installAppHistory(store.initialize()).then(() => {
  ready.value = true
  // On a new device the document arrives later, from the server.
  watch(
    () => [store.settings.themeMode, store.settings.accentColor],
    () => void takeOverOldSettings(),
    { immediate: true },
  )
})

/** A change that is still waiting must not be lost when the page goes. */
function onHidden() {
  if (document.hidden) flushPendingSave()
}
onMounted(() => {
  window.addEventListener('pagehide', flushPendingSave)
  document.addEventListener('visibilitychange', onHidden)
  registerServiceWorker()
  // The browser should not throw the offline copy of the data away. Its answer changes nothing here.
  navigator.storage?.persist?.().catch(() => undefined)
})
onBeforeUnmount(() => {
  window.removeEventListener('pagehide', flushPendingSave)
  document.removeEventListener('visibilitychange', onHidden)
})
</script>

<template>
  <template v-if="ready">
    <SidebarFrame />
    <ImportSheets />
  </template>
  <div v-else class="page"><SkeletonBlock /></div>
</template>
