// de-AT number and date formatting (SPEC.md section 8).
//
// CLDR gives de-AT a no-break space as grouping separator, but SPEC.md section 8
// demands the period (26.652), so the group parts are mapped to '.' explicitly.

const EN_DASH = '–'

function buildNumberFormatter(fractionDigits: number): (value: number) => string {
  const numberFormat = new Intl.NumberFormat('de-AT', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })
  return (value) =>
    numberFormat
      .formatToParts(value)
      .map((part) => (part.type === 'group' ? '.' : part.value))
      .join('')
}

const formatWith0Decimals = buildNumberFormatter(0)
const formatWith2Decimals = buildNumberFormatter(2)
const formatWith3Decimals = buildNumberFormatter(3)

export function formatKm(value: number | null): string {
  return value === null ? EN_DASH : formatWith0Decimals(value)
}

export function formatLiters(value: number | null): string {
  return value === null ? EN_DASH : formatWith2Decimals(value)
}

export function formatMoney(cents: number | null): string {
  return cents === null ? EN_DASH : formatWith2Decimals(cents / 100)
}

export function formatLPer100(value: number | null): string {
  return value === null ? EN_DASH : formatWith2Decimals(value)
}

export function formatCentsPer100(cents: number | null): string {
  return cents === null ? EN_DASH : formatWith2Decimals(cents / 100)
}

// Three decimals: fuel prices are quoted with three, and two would lose
// information (1,999 €/l would show as 2,00). See SPEC.md section 8.
export function formatCentsPerLiter(cents: number | null): string {
  return cents === null ? EN_DASH : formatWith3Decimals(cents / 100)
}

// Local calendar date of a Date as 'YYYY-MM-DD' — no UTC truncation. Shared
// by the importer (epoch ms timestamps) and todayLocalDate().
export function localCalendarDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Today's local calendar date as 'YYYY-MM-DD'.
export function todayLocalDate(): string {
  return localCalendarDate(new Date())
}

const timestampDateFormat = new Intl.DateTimeFormat('de-AT', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const timestampTimeFormat = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' })

// ISO-8601 timestamp as local date and time, e.g. '17. August 2026, 14:32'.
// Date and time are formatted separately and joined with ', ' so the output
// does not depend on the ICU glue pattern ('um').
export function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  return `${timestampDateFormat.format(date)}, ${timestampTimeFormat.format(date)}`
}

const dateFormat = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'long' })
const dateFormatWithYear = new Intl.DateTimeFormat('de-AT', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

// Both parameters are 'YYYY-MM-DD' strings. The year is only shown when the
// entry date is not in the year of `today`.
export function formatEntryDate(date: string, today: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const localDate = new Date(year, month - 1, day)
  return date.slice(0, 4) === today.slice(0, 4)
    ? dateFormat.format(localDate)
    : dateFormatWithYear.format(localDate)
}

// ---- v2 short formats (SPEC-v2 section 10.3) --------------------------------
// Prices are integer tenths of a cent; they are formatted with integer arithmetic only.

// Fuel price, 3 decimals: 1879 -> '1,879'.
export function formatPriceMilli(milli: number | null): string {
  if (milli === null) return EN_DASH
  const sign = milli < 0 ? '-' : ''
  const abs = Math.abs(milli)
  return `${sign}${Math.trunc(abs / 1000)},${String(abs % 1000).padStart(3, '0')}`
}

// Lower bound: '≥ 1,899'.
export function formatMinPrice(milli: number): string {
  return `≥ ${formatPriceMilli(milli)}`
}

const MINUS = '−' // U+2212, as in SPEC-v2

// Price difference in cent with one decimal: 30 -> '+3,0 ct', -5 -> '−0,5 ct', 0 -> '±0'.
export function formatCtDiff(diffMilli: number | null): string {
  if (diffMilli === null) return EN_DASH
  if (diffMilli === 0) return '±0'
  const abs = Math.abs(diffMilli)
  return `${diffMilli > 0 ? '+' : MINUS}${Math.trunc(abs / 10)},${abs % 10} ct`
}

const weekdayFormat = new Intl.DateTimeFormat('de-AT', { weekday: 'short' })

// 'YYYY-MM-DD' -> 'Mo, 7. Dezember'; the year is added when the date is not in the year of
// `today` (as in formatEntryDate). ICU's 'Mo.' loses its period, as in SPEC-v2 10.3.
export function formatDateWithWeekday(date: string, today: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const local = new Date(year, month - 1, day)
  const weekday = weekdayFormat.format(local).replace(/\.$/, '')
  return `${weekday}, ${formatEntryDate(date, today)}`
}

const clockFormat = new Intl.DateTimeFormat('de-AT', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Vienna',
})

// ISO timestamp -> 'HH:MM' in Europe/Vienna, e.g. for "seit 07:24".
export function formatClock(iso: string): string {
  return clockFormat.format(new Date(iso))
}

export type SinceLabel =
  | { kind: 'time'; text: string } // same Vienna day: '07:24'
  | { kind: 'yesterday' }
  | { kind: 'date'; text: string } // older: '7. Dezember' (year added outside the current year)

const viennaDateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Vienna',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

// "seit"-Angabe of a price (SPEC-v2 9.1, 9.5), relative to `now` (ms), in Vienna time.
export function sinceLabel(iso: string, now: number): SinceLabel {
  const date = viennaDateFormat.format(new Date(iso))
  const today = viennaDateFormat.format(new Date(now))
  if (date === today) return { kind: 'time', text: formatClock(iso) }
  const [y, m, d] = today.split('-').map(Number)
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
  if (date === yesterday) return { kind: 'yesterday' }
  return { kind: 'date', text: formatEntryDate(date, today) }
}
