// Theme switching (SPEC-v2 10.1): settings.themeMode plus prefers-color-scheme
// decide <html data-theme>. Charts and the map read their colours from the
// tokens and redraw when `themeName` changes.
import { readonly, ref, watch } from 'vue'
import { applyTheme, resolveTheme } from '../theme'
import type { ThemeName } from '../theme'
import { useAppStore } from '../store/app'

const themeName = ref<ThemeName>('dark')

/** Called once by App.vue. */
export function startThemeSync(): void {
  const store = useAppStore()
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const prefersDark = ref(media.matches)
  media.addEventListener('change', (event) => {
    prefersDark.value = event.matches
  })
  watch(
    () => resolveTheme(store.settings.themeMode, prefersDark.value),
    (theme) => {
      applyTheme(theme)
      themeName.value = theme
    },
    { immediate: true },
  )
}

export function useThemeName() {
  return readonly(themeName)
}
