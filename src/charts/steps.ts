/**
 * Lines in steps: a value holds until the next point, like a price until it changes. `null` = from
 * here on nobody knows. Points are `[time, value]`, oldest first.
 */
export type StepPoint = [time: number, value: number | null]

/** The corners to draw. The last value holds up to `end`, the end of the axis. */
export function stepCorners(points: readonly StepPoint[], end: number): StepPoint[] {
  return points.flatMap(([time, value], i): StepPoint[] => {
    if (value === null) return [[time, null]]
    const next = points[i + 1]?.[0] ?? end
    return next > time
      ? [
          [time, value],
          [next, value],
        ]
      : [[time, value]]
  })
}

/** The value that holds at `time`; undefined before the first point. */
export function stepAt(points: readonly StepPoint[], time: number): number | null | undefined {
  let found: number | null | undefined
  for (const [at, value] of points) {
    if (at > time) break
    found = value
  }
  return found
}
