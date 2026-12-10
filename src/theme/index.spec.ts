import { describe, expect, it } from 'vitest'
import { resolveTheme } from './index'

describe('resolveTheme', () => {
  it('follows the explicit mode', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })

  it('follows prefers-color-scheme for system', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
})
