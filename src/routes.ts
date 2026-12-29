/**
 * All pages of this app. The frame is the parent route, the pages are its children and lazy loaded. The
 * addresses are those from before the redesign, the settings have the one of every app. `meta`: see
 * src/router/index.ts. Which page lies on which in the history: src/navigation/rules.ts.
 */
// First, because it changes the address the router starts with.
import '@/navigation/oldAddress'
import type { RouteRecordRaw } from 'vue-router'
import AppFrame from '@/views/AppFrame.vue'

const form = { back: '/log', noFab: true, narrow: true } as const

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: AppFrame,
    children: [
      {
        path: '',
        component: () => import('@/views/OverviewView.vue'),
        meta: { title: 'nav.overview' },
      },
      {
        path: 'log',
        component: () => import('@/views/LogView.vue'),
        meta: { title: 'nav.log' },
      },
      {
        path: 'prices',
        component: () => import('@/views/PricesView.vue'),
        meta: { title: 'prices.title' },
      },
      {
        path: 'stats',
        component: () => import('@/views/StatsView.vue'),
        meta: { title: 'nav.stats' },
      },
      {
        path: 'cars',
        component: () => import('@/views/CarsView.vue'),
        meta: { title: 'nav.cars' },
      },
      {
        path: 'entry/new',
        component: () => import('@/views/EntryFormView.vue'),
        props: (route) => ({ stationId: Number(route.query.station) || null }),
        meta: { title: 'entry.new', ...form },
      },
      {
        path: 'entry/:id',
        component: () => import('@/views/EntryFormView.vue'),
        props: true,
        meta: { title: 'entry.edit', ...form },
      },
      {
        path: 'einstellungen',
        component: () => import('@/views/SettingsView.vue'),
        meta: { title: 'settings.title' },
      },
      // Old bookmarks.
      { path: 'settings', redirect: '/einstellungen' },
      { path: 'appearance', redirect: '/einstellungen' },
      { path: 'graph', redirect: '/stats' },
      {
        path: ':pathMatch(.*)*',
        component: () => import('@/views/NotFoundView.vue'),
        meta: { title: 'notFound.title', back: '/' },
      },
    ],
  },
]
