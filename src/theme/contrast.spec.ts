import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// SPEC-v2 10.1: WCAG AA (4.5:1) for the text tokens of both themes. If this fails, the token
// is wrong, not the test.
const css = readFileSync(fileURLToPath(new URL('../styles/tokens.css', import.meta.url)), 'utf8')

/** `--name: #hex` declarations of the first block whose selector contains `selector`. */
function hexTokens(selector: string): Record<string, string> {
  const block = new RegExp(`[^}]*${selector.replace(/[[\]']/g, '\\$&')}[^{]*\\{([^}]*)\\}`).exec(css)
  if (!block) throw new Error(`no block for ${selector}`)
  const out: Record<string, string> = {}
  for (const m of block[1].matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2]
  return out
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const PAIRS: [string, string][] = [
  ...['--ink', '--ink-2', '--ink-3', '--accent-text'].flatMap((fg): [string, string][] => [
    [fg, '--bg'],
    [fg, '--surface'],
  ]),
  ['--on-accent', '--accent'],
  ['--good', '--surface'],
  ['--warn', '--surface'],
  ['--danger', '--surface'],
]

describe.each([
  ['dark', "[data-theme='dark']"],
  ['light', "[data-theme='light']"],
])('tokens.css %s theme', (_name, selector) => {
  const t = hexTokens(selector)

  it.each(PAIRS)('%s on %s reaches 4.5:1', (fg, bg) => {
    expect(t[fg], fg).toMatch(/^#/)
    expect(t[bg], bg).toMatch(/^#/)
    expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5)
  })
})

describe('contrast()', () => {
  it('matches known WCAG values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })
})
