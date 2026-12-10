// Document migration v1 -> v2 (SPEC-v2 section 4.1). Deterministic and guess-free: no new ids,
// no archiving, every car gets 'diesel' as its energy type.
import type { Car, Database, DatabaseV1, Entry, EnergyType } from './types'

export function migrateV1ToV2(db: DatabaseV1): Database {
  const cars: Car[] = db.cars.map((car) => ({
    id: car.id,
    name: car.name,
    position: car.position,
    isDefault: car.isDefault,
    archived: false,
    drivetrain: 'ice',
    energyTypes: ['diesel'],
  }))
  const energyByCar = new Map<string, EnergyType>(cars.map((car) => [car.id, car.energyTypes[0]]))
  const entries: Entry[] = db.entries.map((entry) => ({
    id: entry.id,
    carId: entry.carId,
    date: entry.date,
    time: null,
    energyType: energyByCar.get(entry.carId) ?? 'diesel',
    source: 'station',
    station: null,
    tripKm: entry.tripKm,
    quantity: entry.liters,
    costCents: entry.costCents,
    isFull: entry.isFull,
    countInStats: entry.countInStats,
    note: entry.note,
  }))
  const settings: Database['settings'] = { themeMode: db.settings.themeMode }
  if (db.settings.lastExportedAt !== undefined) {
    settings.lastExportedAt = db.settings.lastExportedAt
  }
  return { version: 2, exportedAt: db.exportedAt, settings, cars, entries }
}

/**
 * Brings a stored or synced document to v2 (IndexedDB, GET /docs/db, 409 body). v2 passes as
 * is; v1 is migrated (`migrated: true`, the caller saves it). Anything else throws.
 */
export function upgradeDocument(doc: unknown): { db: Database; migrated: boolean } {
  const version =
    typeof doc === 'object' && doc !== null ? (doc as { version?: unknown }).version : undefined
  if (version === 2) return { db: doc as Database, migrated: false }
  if (version === 1) return { db: migrateV1ToV2(doc as DatabaseV1), migrated: true }
  throw new Error(`unsupported document version: ${String(version)}`)
}
