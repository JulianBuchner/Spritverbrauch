<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsCoreOption } from 'echarts/core'

// ECharts with modular imports (SPEC-v2 3, 9.6). The option is rebuilt by the
// caller (also on theme changes); `summary` is the text for screen readers.
echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer])

// German month and weekday names for the time axes. ECharts fills everything
// else of a registered locale from its English default, so a partial locale is
// enough; its type wants the full object, hence the cast.
function names(count: number, part: Intl.DateTimeFormatOptions, at: (i: number) => number): string[] {
  const format = new Intl.DateTimeFormat('de-AT', { ...part, timeZone: 'UTC' })
  return Array.from({ length: count }, (_, i) => format.format(at(i)))
}
const sunday = Date.UTC(2026, 0, 4)
echarts.registerLocale('DE', {
  time: {
    month: names(12, { month: 'long' }, (i) => Date.UTC(2026, i, 1)),
    monthAbbr: names(12, { month: 'short' }, (i) => Date.UTC(2026, i, 1)),
    dayOfWeek: names(7, { weekday: 'long' }, (i) => sunday + i * 86_400_000),
    dayOfWeekAbbr: names(7, { weekday: 'short' }, (i) => sunday + i * 86_400_000),
  },
} as unknown as Parameters<typeof echarts.registerLocale>[1])

const props = withDefaults(
  defineProps<{ option: EChartsCoreOption; summary: string; height?: number }>(),
  { height: 240 },
)

const el = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null
let observer: ResizeObserver | null = null

// Touch screens: ECharts shows the tooltip on a tap and hides it only on
// another tap inside the chart. Hide it on any press outside the chart, on
// scrolling and when the data changes.
let tipShown = false
function hideTip() {
  if (tipShown) chart?.dispatchAction({ type: 'hideTip' })
}
function onPressOutside(event: PointerEvent) {
  if (el.value && event.target instanceof Node && !el.value.contains(event.target)) hideTip()
}

onMounted(() => {
  if (!el.value) return
  chart = echarts.init(el.value, null, { renderer: 'canvas', locale: 'DE' })
  chart.on('showTip', () => (tipShown = true))
  chart.on('hideTip', () => (tipShown = false))
  chart.setOption(props.option)
  observer = new ResizeObserver(() => chart?.resize())
  observer.observe(el.value)
  document.addEventListener('pointerdown', onPressOutside, true)
  window.addEventListener('scroll', hideTip, { capture: true, passive: true })
})

watch(
  () => props.option,
  (option) => {
    hideTip()
    chart?.setOption(option, { notMerge: true })
  },
)

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPressOutside, true)
  window.removeEventListener('scroll', hideTip, { capture: true })
  observer?.disconnect()
  chart?.dispose()
  chart = null
})
</script>

<template>
  <figure class="chart">
    <div ref="el" class="chart-canvas" :style="{ height: `${height}px` }" aria-hidden="true" />
    <figcaption class="visually-hidden">{{ summary }}</figcaption>
  </figure>
</template>

<style scoped>
.chart {
  margin: 0;
  min-width: 0;
}

.chart-canvas {
  width: 100%;
}
</style>
