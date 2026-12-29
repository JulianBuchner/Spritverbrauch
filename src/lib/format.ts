/**
 * Values of this app in the language of the person, with their unit: "5,57 l/100 km". The numbers come
 * from src/domain/format.ts. A missing value is "–" without a unit. Dates and numbers without a unit of
 * their own: src/i18n/format.ts.
 */
import { locale, t, type MessageKey } from '@/i18n'
import * as raw from '@/domain/format'
import type { EnergyType } from '@/domain/types'
import { ENERGY } from '@/domain/energy'

const inUnit =
  (unit: MessageKey, format: (value: number | null, lang: raw.Lang) => string) =>
  (value: number | null): string =>
    value === null ? raw.formatKm(null) : t(unit, { value: format(value, locale.value) })

export const km = inUnit('unit.km', raw.formatKm)
export const liters = inUnit('unit.l', raw.formatLiters)
/** From cents. */
export const money = inUnit('unit.money', raw.formatMoney)
export const lPer100 = inUnit('unit.lPer100', raw.formatLPer100)
export const moneyPer100 = inUnit('unit.moneyPer100', raw.formatCentsPer100)
/** Paid price per litre, from cents. */
export const moneyPerLiter = inUnit('unit.moneyPerLiter', raw.formatCentsPerLiter)
/** Price at a station, from tenths of a cent. */
export const pricePerLiter = inUnit('unit.moneyPerLiter', raw.formatPriceMilli)

export function quantity(value: number | null, energy: EnergyType): string {
  const { unit } = ENERGY[energy]
  return value === null
    ? raw.formatKm(null)
    : t(`unit.${unit}`, { value: raw.formatLiters(value, locale.value) })
}

/** "1,879", without the unit: prices of stations stand in a column. */
export const price = (milli: number | null) => raw.formatPriceMilli(milli, locale.value)
/** "≥ 1,899" */
export const minPrice = (milli: number) => raw.formatMinPrice(milli, locale.value)
/** "+3,0 ct", "−0,5 ct", "±0" */
export const ctDiff = (milli: number | null) => raw.formatCtDiff(milli, locale.value)

/** "7. Dezember", in another year with it */
export const day = (date: string, today: string) => raw.formatEntryDate(date, today, locale.value)
/** "Mo, 7. Dezember" */
export const weekday = (date: string, today: string) =>
  raw.formatDateWithWeekday(date, today, locale.value)
/** "10. Dezember 2026, 20:55" */
export const timestamp = (iso: string) => raw.formatTimestamp(iso, locale.value)
/** "07:24" in Vienna */
export const clock = (iso: string) => raw.formatClock(iso, locale.value)

/** "07:24", "gestern" or "7. Dezember" */
export function moment(iso: string, now: number): string {
  const label = raw.sinceLabel(iso, now, locale.value)
  return label.kind === 'yesterday' ? t('day.yesterdayInText') : label.text
}

/** Since when a price holds: "seit 07:24", "seit gestern". */
export const since = (iso: string, now: number) => t('prices.since', { when: moment(iso, now) })

/** When a price list is from: "15:46" today, with the date otherwise. */
export function stand(iso: string, now: number): string {
  const label = raw.sinceLabel(iso, now, locale.value)
  return label.kind === 'time' ? label.text : timestamp(iso)
}

/** "9,04 €/100 km" → value and unit for StatTile.vue; "€9.04/100 km" keeps the sign at the number. */
export function withUnit(text: string): { value: string; unit?: string } {
  const [, value, unit] = /^(\D*[\d.,]*\d)\s?(.*)$/u.exec(text) ?? []
  return value ? { value, unit: unit || undefined } : { value: text }
}

/** What the domain wrote for a field, with the decimal point of the language. */
export const typed = (text: string) => (locale.value === 'en' ? text.replace(',', '.') : text)
