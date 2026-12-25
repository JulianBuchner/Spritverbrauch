// Light/dark switching (SPEC-v2 E2, 10.1): <html data-theme="dark|light"> follows
// settings.themeMode, and prefers-color-scheme for 'system'. settings.accentColor overrides the
// accent tokens (accent.ts).
import type { Settings } from '../domain/types'
import { ACCENT_TOKENS, accentTokens, BASE_TOKENS, type AccentBase } from './accent'
import { toHex } from './colorWheel'

export type ThemeName = 'light' | 'dark'

export function resolveTheme(mode: Settings['themeMode'], prefersDark: boolean): ThemeName {
  if (mode === 'system') return prefersDark ? 'dark' : 'light'
  return mode
}

/** Reads a colour token of the current theme, e.g. for charts and the map (canvas needs values). */
export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

const baseByTheme = new Map<ThemeName, AccentBase>()

/** The standard accent of the theme: where the colour wheel starts. Needs applyTheme() first. */
export function standardAccent(theme: ThemeName): string {
  return baseByTheme.get(theme)!['--accent']
}

/** Without `accentColor` nothing is overridden: the accent of tokens.css. */
function applyAccent(theme: ThemeName, accentColor: string | undefined): void {
  const { style } = document.documentElement
  for (const token of ACCENT_TOKENS) style.removeProperty(token)
  if (!baseByTheme.has(theme)) {
    const hex = (token: string) =>
      toHex(canvasColor(token).match(/\d+/g)!.slice(0, 3).map(Number))
    baseByTheme.set(
      theme,
      Object.fromEntries(BASE_TOKENS.map((token) => [token, hex(token)])) as AccentBase,
    )
  }
  if (!accentColor) return
  const tokens = accentTokens(accentColor, baseByTheme.get(theme)!)
  for (const token of ACCENT_TOKENS) style.setProperty(token, tokens[token])
}

export function applyTheme(theme: ThemeName, accentColor?: string): void {
  document.documentElement.dataset.theme = theme
  applyAccent(theme, accentColor)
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
