/**
 * The service worker keeps the app itself in the browser, so it opens without a connection. The data
 * are in IndexedDB (src/data/db.ts). Built by scripts/build.config.ts, only in the built app; browsers
 * accept it over HTTPS and on localhost.
 */
import { isFormPath } from '@/navigation/rules'
import { router } from '@/router'
import { overlayCount } from '@/router/overlays'

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const { serviceWorker } = navigator
  let controlled = !!serviceWorker.controller
  let outdated = false

  // A new version is loaded while nobody looks, and never away from under an open form.
  const isBusy = () => overlayCount() > 0 || isFormPath(router.currentRoute.value.path)
  const reload = () => {
    if (outdated && document.visibilityState === 'hidden' && !isBusy()) location.reload()
  }
  serviceWorker.addEventListener('controllerchange', () => {
    outdated = controlled
    controlled = true
    reload()
  })
  document.addEventListener('visibilitychange', reload)

  // Without it the app still works, it only needs a connection to open.
  serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined)
}
