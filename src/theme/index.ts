// Light/dark switching (SPEC-v2 E2, 10.1): <html data-theme="dark|light"> follows
// settings.themeMode, and prefers-color-scheme for 'system'. The accent colour is fixed.
import type { Settings } from '../domain/types'

export type ThemeName = 'light' | 'dark'

export function resolveTheme(mode: Settings['themeMode'], prefersDark: boolean): ThemeName {
  if (mode === 'system') return prefersDark ? 'dark' : 'light'
  return mode
}

/** Reads a colour token of the current theme, e.g. for charts and the map (canvas needs values). */
export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

export function applyTheme(theme: ThemeName): void {
  document.documentElement.dataset.theme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', cssVar('--bg'))
}

let probe: CanvasRenderingContext2D | null = null

/**
 * A colour token as `rgba(r, g, b, a)` for canvas drawing (ECharts, SPEC-v2 9.6): whatever the
 * token holds (hex, rgba, color-mix()), the browser resolves it on a 1x1 canvas.
 */
export function canvasColor(name: string): string {
  const value = cssVar(name)
  probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!probe || value === '') return value
  probe.clearRect(0, 0, 1, 1)
  probe.fillStyle = value
  probe.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data
  return `rgba(${r}, ${g}, ${b}, ${Math.round((a / 255) * 1000) / 1000})`
}
