/**
 * The production build: vite.config.ts, which all apps share, plus what makes this one an installed
 * app that opens offline (src/serviceWorker.ts). The hub's deploy sets no BASE_PATH, so its path is the
 * default here.
 */
import { defineConfig, mergeConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

process.env.BASE_PATH ??= '/Spritverbrauch/'
const { default: shared } = await import('../vite.config.ts')

export default defineConfig((env) =>
  mergeConfig(shared(env), {
    plugins: [
      VitePWA({
        injectRegister: false,
        workbox: {
          // A new version takes over at once. Without these it waits until every tab is closed.
          skipWaiting: true,
          clientsClaim: true,
          // All that is needed to open: fonts only with the letters the app uses.
          globPatterns: ['**/*.{js,css,html,svg}', '**/*-latin-*.woff2'],
          // Never from this cache: the data (src/data/db.ts keeps its own copy). Map tiles are
          // not cached either, there is no runtime caching at all (SPEC-v2 11).
          navigateFallbackDenylist: [/\/api\//],
        },
        manifest: {
          name: 'Spritverbrauch',
          short_name: 'Spritverbrauch',
          description: 'Tankverbrauch erfassen und auswerten',
          lang: 'de',
          display: 'standalone',
          // Dark, so that the splash screen does not flash white.
          theme_color: '#0a0a0b',
          background_color: '#0a0a0b',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'icons/icon-512-maskable.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
      }),
    ],
  }),
)
