import { describe, expect, it } from 'vitest'
import { stepAt, stepCorners, type StepPoint } from './steps'

const points: StepPoint[] = [
  [0, null],
  [10, 5],
  [20, 7],
  [30, null],
  [40, 6],
]

describe('stepCorners', () => {
  it('holds every value until the next point and the last one until the end', () => {
    expect(stepCorners(points, 50)).toEqual([
      [0, null],
      [10, 5],
      [20, 5],
      [20, 7],
      [30, 7],
      [30, null],
      [40, 6],
      [50, 6],
    ])
  })

  it('draws a change at the very end as a point', () => {
    expect(stepCorners([[50, 6]], 50)).toEqual([[50, 6]])
  })
})

describe('stepAt', () => {
  it('knows the value between two changes', () => {
    const cases: [number, number | null | undefined][] = [
      [-1, undefined],
      [5, null],
      [10, 5],
      [19, 5],
      [20, 7],
      [35, null],
      [99, 6],
    ]
    for (const [time, value] of cases) expect([time, stepAt(points, time)]).toEqual([time, value])
  })
})
