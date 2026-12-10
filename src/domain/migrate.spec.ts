import { describe, expect, it } from 'vitest'
import backupReference from './__fixtures__/backup-reference.json'
import {
  formatCentsPer100,
  formatCentsPerLiter,
  formatKm,
  formatLPer100,
  formatLiters,
  formatMoney,
} from './format'
import { importBackupV1 } from './importer'
import { migrateV1ToV2, upgradeDocument } from './migrate'
import { carAverages, carSums } from './stats'
import type { DatabaseV1, Database } from './types'

function entriesOf(db: Database, name: string) {
  const car = db.cars.find((c) => c.name === name)
  if (!car) throw new Error(name)
  return db.entries.filter((e) => e.carId === car.id)
}

describe('migrateV1ToV2 with the reference fixture (SPEC-v2 4.1 test case)', () => {
  const fixtureBefore = JSON.stringify(backupReference)
  const v1 = importBackupV1(backupReference)
  const v1Before = JSON.stringify(v1)
  const v2 = migrateV1ToV2(v1)

  it('keeps every SPEC 12.1 sum and average exactly', () => {
    const golf7 = entriesOf(v2, 'Golf 7')
    expect(formatKm(carSums(golf7).km)).toBe('26.652')
    expect(formatLiters(carSums(golf7).quantity)).toBe('1.498,97')
    expect(formatMoney(carSums(golf7).cents)).toBe('2.333,10')
    expect(formatLPer100(carAverages(golf7).litersPer100Km)).toBe('5,45')
    expect(formatCentsPer100(carAverages(golf7).centsPer100Km)).toBe('8,53')
    expect(formatCentsPerLiter(carAverages(golf7).centsPerLiter)).toBe('1,566')
    expect(carAverages(golf7).includedCount).toBe(32)

    const golf5 = entriesOf(v2, 'Golf 5')
    expect(formatKm(carSums(golf5).km)).toBe('19.617')
    expect(formatLiters(carSums(golf5).quantity)).toBe('1.307,43')
    expect(formatMoney(carSums(golf5).cents)).toBe('1.972,04')
    expect(formatLPer100(carAverages(golf5).litersPer100Km)).toBe('6,66')
    expect(formatCentsPer100(carAverages(golf5).centsPer100Km)).toBe('10,05')
    expect(formatCentsPerLiter(carAverages(golf5).centsPerLiter)).toBe('1,508')
  })

  it('maps every field as in the 4.1 table', () => {
    expect(v2.version).toBe(2)
    expect(v2.exportedAt).toBe(v1.exportedAt)
    expect(v2.settings).toEqual({ themeMode: v1.settings.themeMode })
    expect(v2.cars.map((c) => [c.id, c.name, c.position, c.isDefault])).toEqual(
      v1.cars.map((c) => [c.id, c.name, c.position, c.isDefault]),
    )
    for (const car of v2.cars) {
      expect(car).toMatchObject({ archived: false, drivetrain: 'ice', energyTypes: ['diesel'] })
    }
    expect(v2.entries).toHaveLength(v1.entries.length)
    v2.entries.forEach((e, i) => {
      const old = v1.entries[i]
      expect(e).toEqual({
        id: old.id,
        carId: old.carId,
        date: old.date,
        time: null,
        energyType: 'diesel',
        source: 'station',
        station: null,
        tripKm: old.tripKm,
        quantity: old.liters,
        costCents: old.costCents,
        isFull: old.isFull,
        countInStats: old.countInStats,
        note: old.note,
      })
    })
  })

  it('guesses nothing: Golf 5 stays active', () => {
    expect(v2.cars.find((c) => c.name === 'Golf 5')?.archived).toBe(false)
  })

  it('modifies neither the fixture nor its input', () => {
    expect(JSON.stringify(backupReference)).toBe(fixtureBefore)
    expect(JSON.stringify(v1)).toBe(v1Before)
  })

  it('is deterministic', () => {
    expect(migrateV1ToV2(v1)).toEqual(v2)
  })
})

describe('migrateV1ToV2 settings', () => {
  const base: DatabaseV1 = {
    version: 1,
    exportedAt: '2026-01-01T00:00:00.000Z',
    settings: {
      themeMode: 'dark',
      seedColor: '#B03A66',
      lastExportedAt: '2026-08-17T12:30:00.000Z',
    },
    cars: [],
    entries: [],
  }

  it('drops seedColor and keeps lastExportedAt', () => {
    expect(migrateV1ToV2(base).settings).toEqual({
      themeMode: 'dark',
      lastExportedAt: '2026-08-17T12:30:00.000Z',
    })
  })
})

describe('upgradeDocument', () => {
  const v1: DatabaseV1 = {
    version: 1,
    exportedAt: '2026-01-01T00:00:00.000Z',
    settings: { themeMode: 'system', seedColor: '#3159BD' },
    cars: [{ id: 'c', name: 'Golf', position: 0, isDefault: true }],
    entries: [],
  }

  it('migrates v1 and reports it', () => {
    const r = upgradeDocument(v1)
    expect(r.migrated).toBe(true)
    expect(r.db.version).toBe(2)
  })

  it('passes v2 through unchanged', () => {
    const v2 = migrateV1ToV2(v1)
    const r = upgradeDocument(v2)
    expect(r).toEqual({ db: v2, migrated: false })
    expect(r.db).toBe(v2)
  })

  it('rejects unknown versions', () => {
    expect(() => upgradeDocument({ version: 3 })).toThrow()
    expect(() => upgradeDocument(null)).toThrow()
  })
})
