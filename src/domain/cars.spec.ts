import { describe, expect, it } from 'vitest'
import { pickDefaultCarId } from './cars'
import { createEmptyDatabase } from './types'
import type { Car, Database, Entry } from './types'

function car(id: string, position: number, extra: Partial<Car> = {}): Car {
  return {
    id,
    name: id,
    position,
    isDefault: false,
    archived: false,
    drivetrain: 'ice',
    energyTypes: ['diesel'],
    ...extra,
  }
}

function entry(carId: string, date: string): Entry {
  return {
    id: `${carId}-${date}`,
    carId,
    date,
    time: null,
    energyType: 'diesel',
    source: 'station',
    station: null,
    tripKm: 1,
    quantity: 1,
    costCents: 1,
    isFull: true,
    countInStats: true,
    note: '',
  }
}

function db(cars: Car[], entries: Entry[] = []): Database {
  return { ...createEmptyDatabase(), cars, entries }
}

describe('pickDefaultCarId (start-up rule, SPEC-v2 4)', () => {
  it('prefers the default car, then the youngest entry, then the lowest position', () => {
    expect(pickDefaultCarId(db([car('a', 0), car('b', 1, { isDefault: true })]))).toBe('b')
    expect(
      pickDefaultCarId(
        db([car('a', 0), car('b', 1)], [entry('b', '2026-01-02'), entry('a', '2026-01-01')]),
      ),
    ).toBe('b')
    expect(pickDefaultCarId(db([car('b', 1), car('a', 0)]))).toBe('a')
  })

  it('skips archived cars at every step', () => {
    const golf5 = car('golf5', 0, { archived: true })
    const golf7 = car('golf7', 1)
    // Golf 5 has the youngest entry and the lowest position, but is archived.
    expect(
      pickDefaultCarId(
        db([golf5, golf7], [entry('golf5', '2026-12-01'), entry('golf7', '2026-01-01')]),
      ),
    ).toBe('golf7')
    expect(pickDefaultCarId(db([golf5, golf7]))).toBe('golf7')
  })

  it('has no default car when all cars are archived or there are none', () => {
    expect(pickDefaultCarId(db([car('a', 0, { archived: true })]))).toBeNull()
    expect(pickDefaultCarId(db([]))).toBeNull()
  })
})
