/**
 * A value axis that does not start at 0, for values that move only a little, like a price. `room` is
 * the least space above and below them: without it a flat line would sit on an axis of ±50 %. Both
 * ends lie on a round step, so no extra label stands right beside the last one.
 */
export interface AxisRange {
  min: number
  max: number
  interval: number
}

/** 1, 2, 5, 10, 20, 50 … in every size. */
function roundStep(least: number): number {
  const size = 10 ** Math.floor(Math.log10(least))
  return ([1, 2, 5].find((n) => n * size >= least * (1 - 1e-9)) ?? 10) * size
}

/** At most `steps` lines of the grid above the lowest one. Null without any value. */
export function axisRange(values: readonly number[], room: number, steps = 4): AxisRange | null {
  if (!values.length) return null
  const low = Math.min(...values) - room
  const high = Math.max(...values) + room
  let interval = roundStep((high - low) / steps)
  // Both ends move to the grid, which can take one step more than there may be.
  while (Math.ceil(high / interval) - Math.floor(low / interval) > steps) {
    interval = roundStep(interval * 1.5)
  }
  // Whole steps times the interval, rounded: 187 * 0.01 is 1.8699999999999999.
  const at = (count: number) => Number((count * interval).toPrecision(12))
  return { min: at(Math.floor(low / interval)), max: at(Math.ceil(high / interval)), interval }
}
