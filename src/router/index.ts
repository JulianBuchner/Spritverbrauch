import { createRouter, createWebHashHistory } from 'vue-router'
import { useAppStore } from '../store/app'
import { strings } from '../strings'
import OverviewView from '../views/OverviewView.vue'
import LogView from '../views/LogView.vue'
import CarsView from '../views/CarsView.vue'
import SettingsView from '../views/SettingsView.vue'
import EntryFormView from '../views/EntryFormView.vue'

// Hash mode: the hub serves only index.html under /Spritverbrauch/, so the
// server needs no fallback for client routes (SPEC-v2 section 11).
export const router = createRouter({
  history: createWebHashHistory(),
  // A new page starts at the top (phones kept the scroll position of the page
  // before, the log opened half way down). Back restores where the page was;
  // overlays and the list/map switch stay on the same path and keep their place.
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.path === from.path) return false
    return { top: 0 }
  },
  routes: [
    { path: '/', name: 'overview', component: OverviewView },
    { path: '/log', name: 'log', component: LogView },
    // Loaded on demand: they bring ECharts and Leaflet, the other pages do not.
    { path: '/prices', name: 'prices', component: () => import('../views/PricesView.vue') },
    { path: '/stats', name: 'stats', component: () => import('../views/StatsView.vue') },
    { path: '/cars', name: 'cars', component: CarsView },
    { path: '/settings', name: 'settings', component: SettingsView },
    { path: '/entry/new', name: 'entry-new', component: EntryFormView },
    { path: '/entry/:id', name: 'entry-edit', component: EntryFormView },
    // Old bookmarks (SPEC-v2 9.0).
    { path: '/graph', redirect: '/stats' },
    { path: '/appearance', redirect: '/settings' },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

// A page that cannot be loaded (its chunk failed, for example because a deploy
// replaced the files while the app was open) would otherwise leave the user on
// the old page without a word.
router.onError((error: unknown) => {
  console.error(error)
  useAppStore().showSnackbar(strings.pageLoadError, {
    timeoutMs: 10_000,
    action: { label: strings.reload, onAction: () => window.location.reload() },
  })
})
