<script setup lang="ts">
/**
 * Bars in the colours of the tokens, with a tooltip, a legend for several series and the numbers as
 * a table for screen readers.
 *
 * - `columns`: along a time axis. Several series are stacked, up to ten in their own colours and the
 *   others as one with `slot: REST` (charts/series.ts). It keeps the last place, on top.
 * - `rows`: ranked horizontal bars, the value at the end of each. `colors` for entries that have a
 *   colour of their own, like clothes.
 * - `columns` with `sides`: how far each value is above or below a reference, which is the line at 0.
 *   The two sides have a fixed meaning (`good`, `bad`), so they need a name each for the legend.
 *
 *   <BarChart :title="…" :labels="months" :series="[{ name: '…', values: [3, 5] }]" />
 */
import { computed, ref } from 'vue'
import { seriesColor, slotOf, type SeriesColor } from '@/charts/series'
import { tooltipBox } from '@/charts/tooltip'
import {
  axisLabel,
  baseOption,
  useChart,
  type ChartOption,
  type ChartTheme,
} from '@/charts/useChart'
import { formatNumber } from '@/i18n/format'
import ChartFrame from './ChartFrame.vue'

export interface Series extends SeriesColor {
  name: string
  values: number[]
}

/** What it means to be on this side of the reference. */
export interface Side {
  name: string
  kind: 'good' | 'bad'
}

const props = withDefaults(
  defineProps<{
    /** Name of the table for screen readers. */
    title: string
    /** Below the columns, '' for none: with many of them only the years. */
    labels: string[]
    /** Full names for the tooltip and the table ("Dezember 2026" for "Dez"). */
    longLabels?: string[]
    series: Series[]
    kind?: 'columns' | 'rows'
    /**
     * Rows only: the colour of each entry where it is data. Several = a gradient, null = grey for
     * "Andere" and "ohne Angabe", undefined = the accent.
     */
    colors?: readonly (string | readonly string[] | null | undefined)[]
    /** Least height of the columns. */
    height?: number
    /** Value with its unit, at the end of the rows, in the tooltip and in the table. */
    format?: (value: number) => string
    /** The same for the axis of columns, standard: the plain number. */
    axisFormat?: (value: number) => string
    /** Columns of one series above and below 0. Exactly 0 belongs to the good side. */
    sides?: { above: Side; below: Side }
  }>(),
  {
    kind: 'columns',
    longLabels: undefined,
    colors: undefined,
    height: 220,
    format: (value: number) => formatNumber(value),
    axisFormat: (value: number) => formatNumber(value),
    sides: undefined,
  },
)

const ROW = 32
const boxHeight = computed(() => (props.kind === 'rows' ? props.labels.length * ROW : props.height))
const names = computed(() => props.longLabels ?? props.labels)
const stacked = computed(() => props.series.length > 1)
const total = (i: number) => props.series.reduce((sum, s) => sum + s.values[i]!, 0)

const el = ref<HTMLElement | null>(null)

const SIDE_COLOR = { good: '--success', bad: '--warning' } as const
const sideOf = (value: number, { above, below }: { above: Side; below: Side }) =>
  value > 0 || (value === 0 && above.kind === 'good') ? above : below

const legend = computed(() => {
  if (props.sides) {
    const { above, below } = props.sides
    return [above, below].map(({ name, kind }) => ({ name, color: `var(${SIDE_COLOR[kind]})` }))
  }
  if (!stacked.value) return undefined
  return props.series.map((s, i) => ({ name: s.name, slot: slotOf(s, i) }))
})

const colorOf = (t: ChartTheme, i: number) =>
  stacked.value ? seriesColor(t, slotOf(props.series[i]!, i)) : t.accent

function tooltip(index: number, t: ChartTheme): HTMLElement {
  const head = `${names.value[index]}: ${props.format(total(index))}`
  if (!stacked.value) return tooltipBox(head)
  const rows = props.series.flatMap(({ name, values }, i) =>
    values[index]
      ? [{ color: colorOf(t, i), text: `${name}: ${props.format(values[index])}` }]
      : [],
  )
  // From top to bottom, like the parts of the column.
  return tooltipBox(head, rows.reverse())
}

function rowStyle(t: ChartTheme, color: string | readonly string[] | null | undefined) {
  if (color === undefined) return { color: t.accent }
  if (color === null) return { color: t.seriesRest }
  if (typeof color === 'string') return { color, borderColor: t.dotRing, borderWidth: 1 }
  const colorStops = color.map((c, i) => ({ offset: i / (color.length - 1), color: c }))
  const gradient = { type: 'linear' as const, x: 0, y: 0, x2: 1, y2: 0, colorStops }
  return { color: gradient, borderColor: t.dotRing, borderWidth: 1 }
}

/** Narrower columns stand side by side without a gap or round corners, or nothing is left of them. */
const THIN = 7

useChart(el, (t, width): ChartOption => {
  const base = baseOption(t)
  const category = {
    type: 'category' as const,
    data: props.labels,
    axisLine: { lineStyle: { color: t.border } },
    axisTick: { show: false },
  }
  const options: ChartOption = {
    ...base,
    tooltip: {
      ...base.tooltip,
      formatter: (params) => tooltip([params].flat()[0]!.dataIndex, t),
    },
  }

  if (props.kind === 'rows') {
    const { values } = props.series[0]!
    const longest = Math.max(0, ...values.map((value) => props.format(value).length))
    return {
      ...options,
      grid: { left: 0, right: Math.max(48, longest * 7 + 12), top: 0, bottom: 0 },
      xAxis: { type: 'value', show: false },
      yAxis: {
        ...category,
        inverse: true,
        axisLabel: { ...axisLabel(t), width: 130, overflow: 'truncate' },
      },
      series: {
        type: 'bar',
        barWidth: 16,
        data: values.map((value, i) => ({
          value,
          itemStyle: { ...rowStyle(t, props.colors?.[i]), borderRadius: [0, 4, 4, 0] },
        })),
        label: {
          show: true,
          position: 'right',
          color: t.text,
          fontFamily: t.font,
          fontSize: 12,
          fontWeight: 600,
          formatter: ({ value }) => props.format(Number(value)),
        },
      },
    }
  }

  if (props.sides) {
    const { sides } = props
    return {
      ...options,
      grid: { left: 0, right: 0, top: 10, bottom: 4, outerBoundsMode: 'same' },
      // The line at 0 is the reference, the names stand below the lowest column.
      xAxis: { ...category, axisLabel: { ...axisLabel(t), hideOverlap: true } },
      yAxis: {
        type: 'value',
        splitNumber: 4,
        axisLabel: { ...axisLabel(t), formatter: (value: number) => props.axisFormat(value) },
        splitLine: { lineStyle: { color: t.divider } },
      },
      series: {
        type: 'bar',
        barMaxWidth: 24,
        barCategoryGap: '30%',
        // Exactly at the reference: a line instead of nothing.
        barMinHeight: 2,
        data: props.series[0]!.values.map((value) => ({
          value,
          itemStyle: {
            color: t[sideOf(value, sides).kind],
            borderRadius: value > 0 ? [4, 4, 0, 0] : [0, 0, 4, 4],
          },
        })),
      },
    }
  }

  /** The uppermost part of each column has the round end. */
  const isThin = width / props.labels.length < THIN
  const topOf = props.labels.map((_, i) => props.series.findLastIndex((s) => s.values[i]! > 0))
  return {
    ...options,
    // The labels count as part of the grid; 4 px below them, or the tails of g and p are cut off.
    grid: { left: 0, right: 0, top: 10, bottom: 4, outerBoundsMode: 'same' },
    xAxis: {
      ...category,
      axisLabel: {
        ...axisLabel(t),
        hideOverlap: true,
        interval: props.labels.includes('') ? 0 : 'auto',
      },
    },
    yAxis: {
      type: 'value',
      splitNumber: 3,
      minInterval: 1,
      axisLabel: { ...axisLabel(t), formatter: (value: number) => props.axisFormat(value) },
      splitLine: { lineStyle: { color: t.divider } },
    },
    series: props.series.map((series, s) => ({
      type: 'bar' as const,
      name: series.name,
      stack: 'all',
      barMaxWidth: 24,
      barCategoryGap: isThin ? '12%' : '30%',
      itemStyle: {
        color: colorOf(t, s),
        borderColor: t.ground,
        borderWidth: stacked.value && !isThin ? 1 : 0,
      },
      data: series.values.map((value, i) => ({
        value,
        itemStyle: {
          borderRadius: topOf[i] === s && !isThin ? [4, 4, 0, 0] : 0,
          // Without a height only the gap would be left, across the axis.
          ...(value ? {} : { borderWidth: 0 }),
        },
      })),
    })),
  }
})
</script>

<template>
  <ChartFrame
    :title="title"
    :legend="legend"
    :rows="names.map((name, i) => ({ name, values: series.map((s) => format(s.values[i]!)) }))"
  >
    <!-- Columns fill a box that is higher than they need; rows keep their distance. -->
    <div
      class="plot"
      :class="{ grows: kind === 'columns' }"
      :style="{ minHeight: `${boxHeight}px` }"
      aria-hidden="true"
    >
      <div ref="el" class="canvas"></div>
    </div>
  </ChartFrame>
</template>

<style scoped>
.plot {
  position: relative;
}

.grows {
  flex: 1;
}

.canvas {
  position: absolute;
  inset: 0;
}
</style>
