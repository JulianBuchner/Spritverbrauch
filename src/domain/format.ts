// Number and date formatting (SPEC.md section 8), German as in Austria (Jänner) by default. English
// follows the other apps behind the hub: British, so day before month and 24 hours. Pure functions;
// src/lib/format.ts binds them to the language of the person and adds the units.

export type Lang = 'de' | 'en'

const TAG: Record<Lang, string> = { de: 'de-AT', en: 'en-GB' }
const EN_DASH = '–'

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>()

/** Intl objects are slow to create, so there is one per language and kind. */
function cached<T extends Intl.NumberFormat | Intl.DateTimeFormat>(
  kind: string,
  lang: Lang,
  create: (tag: string) => T,
): T {
  const key = `${kind} ${lang}`
  if (!cache.has(key)) cache.set(key, create(TAG[lang]))
  return cache.get(key) as T
}

const dates = (kind: string, lang: Lang, options: Intl.DateTimeFormatOptions) =>
  cached(kind, lang, (tag) => new Intl.DateTimeFormat(tag, options))

// CLDR gives de-AT a no-break space as grouping separator, but SPEC.md section 8
// demands the period (26.652), so the group parts are mapped to '.' explicitly.
function decimals(value: number, digits: number, lang: Lang): string {
  const options = { minimumFractionDigits: digits, maximumFractionDigits: digits }
  const parts = cached(
    `n${digits}`,
    lang,
    (tag) => new Intl.NumberFormat(tag, options),
  ).formatToParts(value)
  const group = lang === 'de' ? '.' : ','
  return parts.map((part) => (part.type === 'group' ? group : part.value)).join('')
}

export function formatKm(value: number | null, lang: Lang = 'de'): string {
  return value === null ? EN_DASH : decimals(value, 0, lang)
}

export function formatLiters(value: number | null, lang: Lang = 'de'): string {
  return value === null ? EN_DASH : decimals(value, 2, lang)
}

export function formatMoney(cents: number | null, lang: Lang = 'de'): string {
  return cents === null ? EN_DASH : decimals(cents / 100, 2, lang)
}

export function formatLPer100(value: number | null, lang: Lang = 'de'): string {
  return value === null ? EN_DASH : decimals(value, 2, lang)
}

export function formatCentsPer100(cents: number | null, lang: Lang = 'de'): string {
  return cents === null ? EN_DASH : decimals(cents / 100, 2, lang)
}

// Three decimals: fuel prices are quoted with three, and two would lose
// information (1,999 €/l would show as 2,00). See SPEC.md section 8.
export function formatCentsPerLiter(cents: number | null, lang: Lang = 'de'): string {
  return cents === null ? EN_DASH : decimals(cents / 100, 3, lang)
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

const DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }
const DAY_WITH_YEAR: Intl.DateTimeFormatOptions = { ...DAY, year: 'numeric' }

// ISO-8601 timestamp as local date and time, e.g. '17. August 2026, 14:32'.
// Date and time are formatted separately and joined with ', ' so the output
// does not depend on the ICU glue pattern ('um').
export function formatTimestamp(iso: string, lang: Lang = 'de'): string {
  const date = new Date(iso)
  const time = dates('t', lang, { hour: '2-digit', minute: '2-digit' }).format(date)
  return `${dates('dy', lang, DAY_WITH_YEAR).format(date)}, ${time}`
}

// Both dates are 'YYYY-MM-DD' strings. The year is only shown when the
// entry date is not in the year of `today`.
export function formatEntryDate(date: string, today: string, lang: Lang = 'de'): string {
  const [year, month, day] = date.split('-').map(Number)
  const localDate = new Date(year, month - 1, day)
  return date.slice(0, 4) === today.slice(0, 4)
    ? dates('d', lang, DAY).format(localDate)
    : dates('dy', lang, DAY_WITH_YEAR).format(localDate)
}

// ---- v2 short formats (SPEC-v2 section 10.3) --------------------------------
// Prices are integer tenths of a cent; they are formatted with integer arithmetic only.

const POINT: Record<Lang, string> = { de: ',', en: '.' }

// Fuel price, 3 decimals: 1879 -> '1,879'.
export function formatPriceMilli(milli: number | null, lang: Lang = 'de'): string {
  if (milli === null) return EN_DASH
  const sign = milli < 0 ? '-' : ''
  const abs = Math.abs(milli)
  return `${sign}${Math.trunc(abs / 1000)}${POINT[lang]}${String(abs % 1000).padStart(3, '0')}`
}

// Lower bound: '≥ 1,899'.
export function formatMinPrice(milli: number, lang: Lang = 'de'): string {
  return `≥ ${formatPriceMilli(milli, lang)}`
}

const MINUS = '−' // U+2212, as in SPEC-v2

// Price difference in cent with one decimal: 30 -> '+3,0 ct', -5 -> '−0,5 ct', 0 -> '±0'.
export function formatCtDiff(diffMilli: number | null, lang: Lang = 'de'): string {
  if (diffMilli === null) return EN_DASH
  if (diffMilli === 0) return '±0'
  const abs = Math.abs(diffMilli)
  return `${diffMilli > 0 ? '+' : MINUS}${Math.trunc(abs / 10)}${POINT[lang]}${abs % 10} ct`
}

// 'YYYY-MM-DD' -> 'Mo, 7. Dezember'; the year is added when the date is not in the year of
// `today` (as in formatEntryDate). ICU's 'Mo.' loses its period, as in SPEC-v2 10.3.
export function formatDateWithWeekday(date: string, today: string, lang: Lang = 'de'): string {
  const [year, month, day] = date.split('-').map(Number)
  const local = new Date(year, month - 1, day)
  const weekday = dates('w', lang, { weekday: 'short' }).format(local).replace(/\.$/, '')
  return `${weekday}, ${formatEntryDate(date, today, lang)}`
}

// ISO timestamp -> 'HH:MM' in Europe/Vienna, e.g. for "seit 07:24".
export function formatClock(iso: string, lang: Lang = 'de'): string {
  const options = { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vienna' } as const
  return dates('c', lang, options).format(new Date(iso))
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
export function sinceLabel(iso: string, now: number, lang: Lang = 'de'): SinceLabel {
  const date = viennaDateFormat.format(new Date(iso))
  const today = viennaDateFormat.format(new Date(now))
  if (date === today) return { kind: 'time', text: formatClock(iso, lang) }
  const [y, m, d] = today.split('-').map(Number)
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
  if (date === yesterday) return { kind: 'yesterday' }
  return { kind: 'date', text: formatEntryDate(date, today, lang) }
}
