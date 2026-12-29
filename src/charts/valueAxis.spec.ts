import { describe, expect, it } from 'vitest'
import { axisRange } from './valueAxis'

describe('axisRange', () => {
  it('keeps room around a flat line', () => {
    // 1.869 to 1.889: steps of 0.005 would be five, so it is 0.01.
    expect(axisRange([1.879], 0.01)).toEqual({ min: 1.86, max: 1.89, interval: 0.01 })
  })

  it('has both ends on the grid and at most four steps', () => {
    for (const values of [
      [1875, 1919],
      [1799, 2042],
      [1889, 1899, 1884],
      [5, 5000],
    ]) {
      const { min, max, interval } = axisRange(values, 10)!
      expect(min).toBeLessThanOrEqual(Math.min(...values) - 10)
      expect(max).toBeGreaterThanOrEqual(Math.max(...values) + 10)
      expect(Math.abs(min % interval)).toBe(0)
      expect(Math.abs(max % interval)).toBe(0)
      expect((max - min) / interval).toBeLessThanOrEqual(4)
    }
  })

  it('has nothing to say without values', () => {
    expect(axisRange([], 10)).toBeNull()
  })
})
