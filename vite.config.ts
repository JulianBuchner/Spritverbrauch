/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

// The hub serves the app under /Spritverbrauch/ (Home-Dashboard on the M3).
const REPO_NAME = 'Spritverbrauch'

// Local development without the hub: `npm run server` starts the backend, and
// this proxy strips the prefix the hub would strip (`/Spritverbrauch/api/*` ->
// `/*`). On the M3, 3200 is production: DEV_API_TARGET (env or .env.local)
// must point at the dev backend there.
const API_TARGET =
  loadEnv('development', process.cwd(), 'DEV_').DEV_API_TARGET || 'http://127.0.0.1:3200'
const apiProxy = {
  [`/${REPO_NAME}/api`]: {
    target: API_TARGET,
    rewrite: (path: string) => path.replace(new RegExp(`^/${REPO_NAME}/api`), ''),
  },
}

export default defineConfig({
  base: `/${REPO_NAME}/`,
  plugins: [
    vue(),
    // Over plain HTTP the browser registers no service worker; that is
    // expected. With HTTPS the Workbox NavigationRoute answers every
    // navigation under /Spritverbrauch/ except /api/ with the cached
    // index.html, which can hide the hub's login redirect; the 401 handling
    // in the store covers that case.
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // App shell plus the self-hosted fonts (woff2 only: every target
        // browser picks it first), so an offline cold start renders.
        // Deliberately no runtime caching: map tiles and /api/ answers are
        // never cached (SPEC-v2 11).
        globPatterns: ['**/*.{js,css,html,woff2}'],
        navigateFallbackDenylist: [/\/api\//],
      },
      manifest: {
        name: 'Spritverbrauch',
        short_name: 'Spritverbrauch',
        description: 'Tankverbrauch erfassen und auswerten',
        lang: 'de',
        display: 'standalone',
        theme_color: '#0a0a0b',
        // Dark so the splash screen does not flash white in the dark theme.
        background_color: '#0a0a0b',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
  build: {
    // ECharts core with line, bar, grid, tooltip, legend and the canvas
    // renderer is ~530 kB minified on its own; it loads only with the prices
    // and statistics pages.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        // Libraries in their own chunks: their content hashes stay stable
        // across app deploys, so the service worker re-fetches only the
        // changed app chunk.
        codeSplitting: {
          groups: [
            { name: 'echarts', test: /[\\/]node_modules[\\/](echarts|zrender)[\\/]/ },
            { name: 'leaflet', test: /[\\/]node_modules[\\/]leaflet[\\/]/ },
            { name: 'vendor', test: /[\\/]node_modules[\\/](vue|@vue|vue-router|pinia|idb-keyval)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts', 'server/**/*.spec.ts'],
    // Date tests must be platform-independent (a TZ prefix in the npm script
    // would not work on Windows).
    env: { TZ: 'Europe/Vienna' },
  },
})
