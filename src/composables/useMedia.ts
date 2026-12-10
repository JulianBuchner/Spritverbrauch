// Reactive media queries for the layout breakpoints (SPEC-v2 10.2).
import { onScopeDispose, ref } from 'vue'
import type { Ref } from 'vue'

export function useMedia(query: string): Readonly<Ref<boolean>> {
  const media = window.matchMedia(query)
  const matches = ref(media.matches)
  const update = (event: MediaQueryListEvent) => {
    matches.value = event.matches
  }
  media.addEventListener('change', update)
  onScopeDispose(() => media.removeEventListener('change', update))
  return matches
}

export const DESKTOP = '(min-width: 1024px)'
export const TABLE = '(min-width: 640px)'
export const WIDE = '(min-width: 1280px)'
