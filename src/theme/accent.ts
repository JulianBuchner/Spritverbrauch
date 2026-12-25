/**
 * Own accent colour from the settings (Julian, 25.12.2026; replaces the fixed accent of SPEC-v2
 * E2). Taken from Kleiderschrank (src/lib/accent.ts). It overrides the accent tokens of
 * tokens.css on <html>; tones that tokens.css mixes from --accent follow by themselves. Without
 * a choice nothing is overridden.
 *
 * One colour serves both themes, so each theme moves it towards white or black just as far as it
 * needs to stay visible on its grounds.
 */
import { channels, toHex } from './colorWheel'

/** Contrast of --accent on the grounds. */
const ACCENT_CONTRAST = 3
const TEXT_CONTRAST = 4.5
/** Share of the accent in tinted grounds (--accent-soft), rounded up. */
const TINT = 0.2

const GROUNDS = ['--bg', '--surface', '--surface-2'] as const
export const BASE_TOKENS = ['--accent', ...GROUNDS] as const
/** Tokens of tokens.css the calculation starts from. */
export type AccentBase = Record<(typeof BASE_TOKENS)[number], string>

export const ACCENT_TOKENS = ['--accent', '--on-accent', '--accent-text'] as const
export type AccentTokens = Record<(typeof ACCENT_TOKENS)[number], string>

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((n) => {
    const c = n / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** `share` of `b` in `a`. */
function mix(a: string, b: string, share: number): string {
  const other = channels(b)
  return toHex(channels(a).map((n, i) => n + (other[i]! - n) * share))
}

/** `hex`, moved away from the grounds until its contrast to each of them reaches `min`. */
export function readable(hex: string, grounds: readonly string[], min: number): string {
  // Above this luminance black stands out more than white.
  const target = luminance(grounds[0]!) > 0.179 ? '#000000' : '#ffffff'
  for (let share = 0; share < 1; share += 0.02) {
    const color = mix(hex, target, share)
    if (grounds.every((ground) => contrast(color, ground) >= min)) return color
  }
  return target
}

export function accentTokens(hex: string, base: AccentBase): AccentTokens {
  const grounds = GROUNDS.map((token) => base[token])
  const accent = readable(hex, grounds, ACCENT_CONTRAST)
  const tinted = grounds.map((ground) => mix(ground, accent, TINT))
  return {
    '--accent': accent,
    '--on-accent':
      contrast('#ffffff', accent) >= TEXT_CONTRAST
        ? '#ffffff'
        : readable(mix(accent, '#000000', 0.85), [accent], TEXT_CONTRAST),
    '--accent-text': readable(accent, [...grounds, ...tinted], TEXT_CONTRAST),
  }
}
