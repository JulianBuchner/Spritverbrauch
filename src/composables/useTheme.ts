// Theme switching (SPEC-v2 10.1): settings.themeMode plus prefers-color-scheme
// decide <html data-theme>, settings.accentColor overrides the accent. Charts read
// their colours from the tokens and redraw when `themeName` or `accentColor` changes.
import { readonly, ref, watch } from 'vue'
import { applyTheme, resolveTheme } from '../theme'
import type { ThemeName } from '../theme'
import { useAppStore } from '../store/app'

const themeName = ref<ThemeName>('dark')
/** The accent the tokens currently show; undefined = standard. */
const accentColor = ref<string>()

/** Called once by App.vue. */
export function startThemeSync(): void {
  const store = useAppStore()
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const prefersDark = ref(media.matches)
  media.addEventListener('change', (event) => {
    prefersDark.value = event.matches
  })
  watch(
    [
      () => resolveTheme(store.settings.themeMode, prefersDark.value),
      () => store.settings.accentColor,
    ] as const,
    ([theme, accent]) => {
      applyTheme(theme, accent)
      themeName.value = theme
      accentColor.value = accent
    },
    { immediate: true },
  )
}

export function useThemeName() {
  return readonly(themeName)
}

export function useAccentColor() {
  return readonly(accentColor)
}
