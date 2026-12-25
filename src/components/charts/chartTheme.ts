// Chart colours and shared option parts (SPEC-v2 9.6): colours come from the
// tokens, re-read whenever the theme or the accent changes.
import { computed } from 'vue'
import { canvasColor } from '../../theme'
import { useAccentColor, useThemeName } from '../../composables/useTheme'
import { formatPriceMilli } from '../../domain/format'

const SERIES_TOKENS = ['--series-1', '--series-2', '--series-3', '--series-4', '--series-5', '--series-6']
/** Series slots 4-6 are drawn dashed (second encoding next to the colour). */
export const SERIES_SLOTS = SERIES_TOKENS.length
export const SERIES_DASH = [6, 4]
export function seriesDashed(slot: number): boolean {
  return slot >= 3
}

export function useChartColors() {
  const theme = useThemeName()
  const accent = useAccentColor()
  return computed(() => {
    // Dependencies only: the tokens below change with them.
    void theme.value
    void accent.value
    return {
      accent: canvasColor('--accent'),
      ink: canvasColor('--ink'),
      ink2: canvasColor('--ink-2'),
      ink3: canvasColor('--ink-3'),
      border: canvasColor('--border'),
      surface: canvasColor('--surface'),
      good: canvasColor('--good'),
      warn: canvasColor('--warn'),
      muted: canvasColor('--chart-muted'),
      series: SERIES_TOKENS.map((name) => canvasColor(name)),
    }
  })
}

export type ChartColors = ReturnType<typeof useChartColors>['value']

/** The prices of step-line series (points `[time, price | null]`). */
export function seriesPrices(series: readonly { data: readonly unknown[] }[]): (number | null)[] {
  return series.flatMap((s) =>
    s.data.map((point) => (Array.isArray(point) && typeof point[1] === 'number' ? point[1] : null)),
  )
}

export const CHART_FONT = 'Inter, system-ui, sans-serif'
export const CHART_MONO = "'IBM Plex Mono', ui-monospace, monospace"

export function baseTooltip(colors: ChartColors) {
  return {
    trigger: 'axis' as const,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    textStyle: { color: colors.ink, fontFamily: CHART_FONT, fontSize: 12 },
  }
}

// `labels`: 'clock' labels every tick with the time of day (a chart of one day
// would otherwise show the day number at midnight), 'date' with day and month
// (a chart of a few weeks would otherwise show bare day numbers). Without it the
// label follows the tick: year, month name, "4.12." for a day, "12:00" for hours.
const LABEL_FORMATS = {
  clock: '{HH}:{mm}',
  date: '{d}.{M}.',
  auto: { year: '{yyyy}', month: '{MMM}', day: '{d}.{M}.', hour: '{HH}:{mm}', minute: '{HH}:{mm}' },
}

export function timeAxis(colors: ChartColors, min?: number, max?: number, labels?: 'clock' | 'date') {
  return {
    type: 'time' as const,
    min,
    max,
    axisLine: { lineStyle: { color: colors.border } },
    axisTick: { show: false },
    axisLabel: {
      color: colors.ink3,
      fontFamily: CHART_MONO,
      fontSize: 11,
      hideOverlap: true,
      formatter: LABEL_FORMATS[labels ?? 'auto'],
    },
    splitLine: { show: false },
  }
}

// Price axis from the plotted prices (priceMilli): at least 1 ct room around
// them, bounds and ticks on one round step, at most `maxSteps` steps. Without
// fixed bounds ECharts widens a flat line (all prices equal) by ±50 %, and with
// bounds off the step grid it puts an extra label right next to the last one.
const PRICE_STEPS = [5, 10, 20, 50, 100, 200, 500, 1000, 2000]

export function priceAxis(colors: ChartColors, prices: readonly (number | null)[], maxSteps = 5) {
  const known = prices.filter((p): p is number => p !== null && Number.isFinite(p))
  let range: { min: number; max: number; interval: number } | Record<string, never> = {}
  if (known.length > 0) {
    const low = Math.min(...known) - 10
    const high = Math.max(...known) + 10
    const step =
      PRICE_STEPS.find((s) => (Math.ceil(high / s) - Math.floor(low / s)) <= maxSteps) ??
      PRICE_STEPS[PRICE_STEPS.length - 1]
    range = { min: Math.floor(low / step) * step, max: Math.ceil(high / step) * step, interval: step }
  }
  return {
    type: 'value' as const,
    ...range,
    axisLabel: {
      color: colors.ink3,
      fontFamily: CHART_MONO,
      fontSize: 11,
      formatter: (value: number) => formatPriceMilli(Math.round(value)),
    },
    splitLine: { lineStyle: { color: colors.border } },
  }
}
