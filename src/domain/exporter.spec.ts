import { describe, expect, it } from 'vitest'
import { exportBackup } from './exporter'
import { createEmptyDatabase } from './types'
import type { Database } from './types'

describe('exportBackup', () => {
  it('sets a fresh ISO-8601 exportedAt and keeps everything else', () => {
    const db: Database = createEmptyDatabase()
    db.exportedAt = '2020-01-01T00:00:00.000Z'
    db.cars = [
      {
        id: 'car-1',
        name: 'Golf 7',
        position: 0,
        isDefault: true,
        archived: false,
        drivetrain: 'ice',
        energyTypes: ['diesel'],
      },
    ]
    db.entries = [
      {
        id: 'entry-1',
        carId: 'car-1',
        date: '2026-08-06',
        time: '07:12',
        energyType: 'diesel',
        source: 'station',
        station: { econtrolId: 1473837, name: 'Turmöl', address: 'Pachergasse 14, Steyr' },
        tripKm: 268,
        quantity: 15.01,
        costCents: 3000,
        isFull: true,
        countInStats: true,
        note: '',
      },
    ]

    const exported = exportBackup(db)

    expect(exported.version).toBe(2)
    expect(exported.exportedAt).not.toBe('2020-01-01T00:00:00.000Z')
    expect(Number.isNaN(Date.parse(exported.exportedAt))).toBe(false)
    expect(exported.settings).toEqual(db.settings)
    expect(exported.cars).toEqual(db.cars)
    expect(exported.entries).toEqual(db.entries)
    // the input is not mutated
    expect(db.exportedAt).toBe('2020-01-01T00:00:00.000Z')
  })
})

describe('exportBackup — settings that are no data any more', () => {
  it('leaves the theme and the accent colour of an old document behind', () => {
    const db: Database = {
      ...createEmptyDatabase(),
      settings: { themeMode: 'dark', accentColor: '#2f7de0', favoriteStationIds: [326] },
    }
    expect(exportBackup(db).settings).toEqual({ favoriteStationIds: [326] })
    expect(db.settings.themeMode).toBe('dark')
  })
})

describe('createEmptyDatabase (SPEC 5, SPEC-v2 4)', () => {
  it('creates the documented first-start state', () => {
    const db = createEmptyDatabase()
    expect(db.version).toBe(2)
    expect(db.cars).toEqual([])
    expect(db.entries).toEqual([])
    expect(db.settings).toEqual({})
    expect(Number.isNaN(Date.parse(db.exportedAt))).toBe(false)
  })
})
