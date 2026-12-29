import { describe, expect, it } from 'vitest'
import {
  entryInstant,
  isValidTime,
  viennaToInstant,
  viennaWallClock,
} from '../server/shared/time.ts'

describe('entryInstant', () => {
  it('uses CET (UTC+1) in winter', () => {
    expect(entryInstant('2026-12-07', '07:12')).toBe(Date.parse('2026-12-07T06:12:00Z'))
  })

  it('uses CEST (UTC+2) in summer', () => {
    expect(entryInstant('2026-07-15', '18:30')).toBe(Date.parse('2026-07-15T16:30:00Z'))
  })

  it('handles the DST change days', () => {
    // 2026-03-29: 02:00 CET -> 03:00 CEST; 2026-10-25: 03:00 CEST -> 02:00 CET.
    expect(entryInstant('2026-03-29', '01:30')).toBe(Date.parse('2026-03-29T00:30:00Z'))
    expect(entryInstant('2026-03-29', '05:00')).toBe(Date.parse('2026-03-29T03:00:00Z'))
    expect(entryInstant('2026-10-25', '05:00')).toBe(Date.parse('2026-10-25T04:00:00Z'))
    // The repeated hour: the earlier (summer time) instant.
    expect(entryInstant('2026-10-25', '02:30')).toBe(Date.parse('2026-10-25T00:30:00Z'))
  })

  it('is null without a time or with malformed input', () => {
    expect(entryInstant('2026-12-07', null)).toBeNull()
    expect(entryInstant('2026-12-07', '7:12')).toBeNull()
    expect(entryInstant('07.12.2026', '07:12')).toBeNull()
  })

  it('handles midnight and the end of the day', () => {
    expect(entryInstant('2027-01-01', '00:00')).toBe(Date.parse('2026-12-31T23:00:00Z'))
    expect(entryInstant('2026-12-31', '23:59')).toBe(Date.parse('2026-12-31T22:59:00Z'))
  })
})

describe('viennaWallClock / viennaToInstant', () => {
  it('round-trips', () => {
    const t = viennaToInstant(2026, 6, 1, 12, 5)
    expect(viennaWallClock(t)).toEqual({
      year: 2026,
      month: 6,
      day: 1,
      hour: 12,
      minute: 5,
      second: 0,
    })
  })
})

describe('isValidTime', () => {
  it('accepts HH:MM only', () => {
    expect(isValidTime('00:00')).toBe(true)
    expect(isValidTime('23:59')).toBe(true)
    expect(isValidTime('24:00')).toBe(false)
    expect(isValidTime('7:05')).toBe(false)
  })
})
