import { afterEach, describe, expect, it } from 'vitest'
import { locale } from '@/i18n'
import { km, lPer100, moneyPer100, moneyPerLiter, quantity, stand, typed, withUnit } from './format'

afterEach(() => {
  locale.value = 'de'
})

/** The space before a unit does not break. */
const plain = (text: string) => text.replaceAll('\u00a0', ' ')

describe('values with their unit', () => {
  it('follow the language', () => {
    expect(plain(lPer100(5.574))).toBe('5,57 l/100 km')
    expect(plain(moneyPer100(904))).toBe('9,04 €/100 km')
    expect(plain(quantity(48.97, 'diesel'))).toBe('48,97 l')
    locale.value = 'en'
    expect(plain(km(30100))).toBe('30,100 km')
    expect(plain(moneyPerLiter(162.5))).toBe('€1.625/l')
  })

  it('have no unit where there is no value', () => {
    expect(lPer100(null)).toBe('–')
    expect(quantity(null, 'diesel')).toBe('–')
  })
})

describe('withUnit', () => {
  it('takes the unit off the number in both languages', () => {
    expect(withUnit(moneyPer100(904))).toEqual({ value: '9,04', unit: '€/100\u00a0km' })
    expect(withUnit(km(30100))).toEqual({ value: '30.100', unit: 'km' })
    expect(withUnit('–')).toEqual({ value: '–' })
    locale.value = 'en'
    expect(withUnit(moneyPer100(904))).toEqual({ value: '€9.04', unit: '/100\u00a0km' })
  })
})

describe('stand', () => {
  const now = Date.parse('2026-12-29T15:00:00Z')

  it('has only the clock today', () => {
    expect(stand('2026-12-29T14:46:00Z', now)).toBe('15:46')
    expect(stand('2026-12-28T14:46:00Z', now)).toBe('28. Dezember 2026, 15:46')
  })
})

describe('typed', () => {
  it('has the decimal point of the language', () => {
    expect(typed('48,97')).toBe('48,97')
    locale.value = 'en'
    expect(typed('48,97')).toBe('48.97')
  })
})
