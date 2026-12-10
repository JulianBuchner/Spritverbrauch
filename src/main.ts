// Self-hosted fonts (SPEC-v2 3, 10.2), Latin subset only: the app is German.
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/space-grotesk/latin-500.css'
import '@fontsource/space-grotesk/latin-600.css'
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './styles/tokens.css'
import './styles/base.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import { router } from './router'

createApp(App).use(createPinia()).use(router).mount('#app')

// Ask the browser not to evict IndexedDB under storage pressure — it holds
// the offline copy of the data. The answer does not change anything here.
navigator.storage?.persist?.().catch(() => {})

// Dev-only console helper to load the reference fixture; the guard makes
// Vite drop the whole module from the production build.
if (import.meta.env.DEV) {
  void import('./dev/loadReferenceFixture')
}
