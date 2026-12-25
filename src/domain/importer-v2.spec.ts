import { describe, expect, it } from 'vitest'
import backupReference from './__fixtures__/backup-reference.json'
import { exportBackup } from './exporter'
import { importBackup } from './importer'
import { carAverages, carSums } from './stats'
import { createEmptyDatabase } from './types'
import type { Car, Database, Entry } from './types'

const car: Car = {
  id: 'car-1',
  name: 'Golf 7',
  position: 0,
  isDefault: true,
  archived: false,
  drivetrain: 'ice',
  energyTypes: ['diesel'],
}

const entry: Entry = {
  id: 'e-1',
  carId: 'car-1',
  date: '2026-12-07',
  time: '07:12',
  energyType: 'diesel',
  source: 'station',
  station: { econtrolId: 326, name: 'OMV', address: 'Haagerstraße 38a, Steyr' },
  tripKm: 915,
  quantity: 48.62,
  costCents: 7434,
  isFull: true,
  countInStats: true,
  note: '',
}

function v2db(overrides: { cars?: unknown[]; entries?: unknown[] } = {}): Record<string, unknown> {
  const db: Database = createEmptyDatabase()
  return { ...db, cars: overrides.cars ?? [car], entries: overrides.entries ?? [entry] }
}

describe('importBackup — own format v2 (SPEC-v2 6.1)', () => {
  it('imports a v2 backup as is', () => {
    const { database, stats } = importBackup(v2db())
    expect(stats).toEqual({ cars: 1, entries: 1, excluded: 0 })
    expect(database.cars).toEqual([car])
    expect(database.entries).toEqual([entry])
  })

  it('accepts canister entries and old entries without time and station', () => {
    const canister = { ...entry, id: 'e-2', source: 'canister', station: null, time: null }
    const old = { ...entry, id: 'e-3', station: null, time: null }
    expect(importBackup(v2db({ entries: [canister, old] })).database.entries).toHaveLength(2)
  })

  it('round-trips the migrated reference fixture with identical statistics', () => {
    const first = importBackup(backupReference)
    const second = importBackup(exportBackup(first.database))
    expect(second.database.version).toBe(2)
    expect(second.database.entries).toEqual(first.database.entries)
    for (const c of first.database.cars) {
      const entries1 = first.database.entries.filter((e) => e.carId === c.id)
      const entries2 = second.database.entries.filter((e) => e.carId === c.id)
      expect(carSums(entries2)).toEqual(carSums(entries1))
      expect(carAverages(entries2)).toEqual(carAverages(entries1))
    }
  })

  it.each([
    ['an invalid time', { ...entry, time: '25:00' }],
    ['a time without leading zero', { ...entry, time: '7:12' }],
    ['an unknown energy type', { ...entry, energyType: 'hydrogen' }],
    ['an unknown source', { ...entry, source: 'pump' }],
    ['a canister entry with a station', { ...entry, source: 'canister' }],
    ['a station without name', { ...entry, station: { econtrolId: 1, name: ' ', address: null } }],
    [
      'a non-integer E-Control id',
      { ...entry, station: { econtrolId: 1.5, name: 'x', address: null } },
    ],
    ['the old liters field', { ...entry, quantity: undefined, liters: 48.62 }],
  ])('rejects an entry with %s', (_label, broken) => {
    expect(() => importBackup(v2db({ entries: [broken] }))).toThrow(/Eintrag 1/)
  })

  it.each([
    ['no energy type', { ...car, energyTypes: [] }],
    ['an unknown energy type', { ...car, energyTypes: ['kerosene'] }],
    ['an unknown drivetrain', { ...car, drivetrain: 'steam' }],
    ['archived and default at once', { ...car, archived: true }],
    ['a missing archived flag', { ...car, archived: undefined }],
  ])('rejects a car with %s', (_label, broken) => {
    expect(() => importBackup(v2db({ cars: [broken] }))).toThrow(/Fahrzeug 1/)
  })
})

describe('importBackup — own format v1 is migrated', () => {
  it('turns a v1 backup into v2', () => {
    const v1 = {
      version: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      settings: { themeMode: 'dark', seedColor: '#3159BD' },
      cars: [{ id: 'c', name: 'Golf', position: 0, isDefault: true }],
      entries: [
        {
          id: 'e',
          carId: 'c',
          date: '2026-01-02',
          tripKm: 268,
          liters: 15.01,
          costCents: 3000,
          isFull: true,
          countInStats: true,
          note: 'x',
        },
      ],
    }
    const { database } = importBackup(v1)
    expect(database.version).toBe(2)
    expect(database.settings).toEqual({ themeMode: 'dark' })
    expect(database.entries[0]).toMatchObject({ quantity: 15.01, time: null, source: 'station' })
    expect(database.cars[0]).toMatchObject({ archived: false, energyTypes: ['diesel'] })
  })
})

describe('importBackup — favourite stations in the v2 settings', () => {
  function withFavorites(favoriteStationIds: unknown): Record<string, unknown> {
    const db = v2db()
    return { ...db, settings: { themeMode: 'dark', favoriteStationIds } }
  }

  it('carries the favourites over', () => {
    const { database } = importBackup(withFavorites([326, 4189]))
    expect(database.settings).toEqual({ themeMode: 'dark', favoriteStationIds: [326, 4189] })
  })

  it('imports settings without favourites unchanged', () => {
    const { database } = importBackup(v2db())
    expect(database.settings.favoriteStationIds).toBeUndefined()
  })

  it('drops a doubled id', () => {
    const { database } = importBackup(withFavorites([326, 326]))
    expect(database.settings.favoriteStationIds).toEqual([326])
  })

  it('rejects favourites that are not station ids', () => {
    expect(() => importBackup(withFavorites(['326']))).toThrow('Die Einstellungen im Backup sind ungültig.')
    expect(() => importBackup(withFavorites([0]))).toThrow('Die Einstellungen im Backup sind ungültig.')
    expect(() => importBackup(withFavorites(326))).toThrow('Die Einstellungen im Backup sind ungültig.')
  })
})

describe('importBackup — accent colour in the v2 settings', () => {
  function withAccent(accentColor: unknown): Record<string, unknown> {
    return { ...v2db(), settings: { themeMode: 'dark', accentColor } }
  }

  it('carries the colour over', () => {
    const { database } = importBackup(withAccent('#2f7de0'))
    expect(database.settings).toEqual({ themeMode: 'dark', accentColor: '#2f7de0' })
  })

  it('imports settings without a colour unchanged', () => {
    expect(importBackup(v2db()).database.settings).not.toHaveProperty('accentColor')
  })

  it('rejects anything that is not a colour', () => {
    for (const wrong of ['', 'red', '#fff', '#2F7DE0', '#2f7de0;', 7, null]) {
      expect(() => importBackup(withAccent(wrong))).toThrow(
        'Die Einstellungen im Backup sind ungültig.',
      )
    }
  })
})
