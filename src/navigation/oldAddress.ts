/**
 * Until 2026-12-29 the pages were behind a `#` (`/Spritverbrauch/#/prices?view=map`). Bookmarks and
 * shortcuts from then still lead to their page. Runs before the router reads the address, so
 * src/routes.ts imports it first.
 */
export function withoutHash(base: string, hash: string): string | null {
  return hash.startsWith('#/') ? base.replace(/\/$/, '') + hash.slice(1) : null
}

if (typeof window !== 'undefined') {
  const address = withoutHash(import.meta.env.BASE_URL, window.location.hash)
  if (address) window.history.replaceState(null, '', address)
}
