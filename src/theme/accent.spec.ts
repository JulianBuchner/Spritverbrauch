import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { accentTokens, contrast, readable, type AccentBase } from './accent'
import { hsvToHex } from './colorWheel'

const GROUNDS = ['--bg', '--surface', '--surface-2'] as const
const css = readFileSync(fileURLToPath(new URL('../styles/tokens.css', import.meta.url)), 'utf8')

/** The `--name: #hex` tokens of a theme in tokens.css. */
function base(theme: 'dark' | 'light'): AccentBase {
  const block = css.slice(css.indexOf(`:root[data-theme='${theme}'] {`)).split('}')[0]
  const pairs = [...block.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]])
  return Object.fromEntries(pairs) as AccentBase
}

/** The whole wheel, from black to full brightness. */
const colors = [0, 0.3, 0.6, 1].flatMap((v) =>
  [0, 0.5, 1].flatMap((s) => Array.from({ length: 24 }, (_, i) => hsvToHex({ h: i * 15, s, v }))),
)

describe('contrast', () => {
  it('follows WCAG', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })
})

describe('readable', () => {
  it('goes lighter on dark and darker on light grounds, only as far as needed', () => {
    expect(readable('#12c4ee', ['#0a0a0b'], 4.5)).toBe('#12c4ee')
    expect(contrast(readable('#1a1aff', ['#141416'], 4.5), '#141416')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(readable('#ffee00', ['#ffffff'], 4.5), '#ffffff')).toBeGreaterThanOrEqual(4.5)
    expect(readable('#000000', ['#0a0a0b'], 21)).toBe('#ffffff')
  })
})

describe.each(['dark', 'light'] as const)('accentTokens, %s theme', (theme) => {
  it('stays visible and readable for every colour of the wheel', () => {
    for (const hex of colors) {
      const own = accentTokens(hex, base(theme))
      const text = contrast(own['--on-accent'], own['--accent'])
      expect(text, `text on ${hex}`).toBeGreaterThanOrEqual(4.5)
      for (const ground of GROUNDS) {
        const on = base(theme)[ground]
        expect(contrast(own['--accent'], on), `${hex} on ${ground}`).toBeGreaterThanOrEqual(3)
        const label = contrast(own['--accent-text'], on)
        expect(label, `text of ${hex} on ${ground}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('leaves the standard accent as it is', () => {
    const own = accentTokens(base(theme)['--accent'], base(theme))
    expect(own['--accent']).toBe(base(theme)['--accent'])
  })
})
