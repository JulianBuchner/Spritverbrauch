// Reads the app's own backup format (v2, and v1 + migration) and the
// reference app's export format + migration (SPEC-v2 section 6, SPEC.md
// section 6). Invalid input throws an ImportError with a code; the UI has a
// sentence for each (`importError.<code>` in src/i18n) — nothing is dropped
// silently.
import type {
  Car,
  CarV1,
  Database,
  DatabaseV1,
  Entry,
  EntryStation,
  EntryV1,
  Settings,
  SettingsV1,
} from './types'
import { localCalendarDate } from './format'
import { newId } from './id'
import { isDrivetrain, isEnergyType } from './energy'
import { migrateV1ToV2 } from './migrate'
import { isValidTime } from '../../server/shared/time.ts'

export type ImportErrorCode =
  | 'not_a_backup'
  | 'version'
  | 'format'
  | 'exported_at'
  | 'settings'
  | 'cars'
  | 'entries'
  | 'car'
  | 'entry'
  | 'unknown_car'

export class ImportError extends Error {
  readonly code: ImportErrorCode
  /** Place of the car or the entry in the file, from 1. */
  readonly number: number | null

  constructor(code: ImportErrorCode, number: number | null = null) {
    super(number === null ? code : `${code} ${number}`)
    this.name = 'ImportError'
    this.code = code
    this.number = number
  }
}

export type ImportResult = {
  database: Database
  stats: { cars: number; entries: number; excluded: number }
}

export function importBackup(raw: unknown): ImportResult {
  if (!isRecord(raw)) {
    throw new ImportError('not_a_backup')
  }
  if ('version' in raw) {
    if (raw.version === 2) return withStats(parseOwnFormatV2(raw))
    if (raw.version === 1) return withStats(fromV1(parseOwnFormatV1(raw)))
    throw new ImportError('version')
  }
  if ('fuelEntries' in raw) {
    return withStats(fromV1(parseReferenceFormat(raw)))
  }
  throw new ImportError('format')
}

/**
 * The v1 import path without migration (own format v1 or reference format), kept separately
 * so tests can compare the v1 result with its migration.
 */
export function importBackupV1(raw: unknown): DatabaseV1 {
  if (!isRecord(raw)) throw new ImportError('not_a_backup')
  if (raw.version === 1) return parseOwnFormatV1(raw)
  if ('fuelEntries' in raw) return parseReferenceFormat(raw)
  throw new ImportError('version')
}

/** The migration of a stored document keeps its theme, an import never changes it. */
function fromV1(db: DatabaseV1): Database {
  return { ...migrateV1ToV2(db), settings: {} }
}

function withStats(database: Database): ImportResult {
  return {
    database,
    stats: {
      cars: database.cars.length,
      entries: database.entries.length,
      excluded: database.entries.filter((entry) => !entry.countInStats).length,
    },
  }
}

// --- own format v2 (SPEC-v2 section 6.1) ------------------------------------

function parseOwnFormatV2(raw: Record<string, unknown>): Database {
  return {
    version: 2,
    exportedAt: requireString(raw.exportedAt, new ImportError('exported_at')),
    settings: parseSettingsV2(raw.settings),
    cars: requireArray(raw.cars, new ImportError('cars')).map(parseCarV2),
    entries: requireArray(raw.entries, new ImportError('entries')).map(parseEntryV2),
  }
}

// Like v1, the export stamp of the exporting installation is not carried over. Favourite stations
// are. Theme and accent colour of older backups are ignored: they belong to the device and the person.
function parseSettingsV2(value: unknown): Settings {
  const error = new ImportError('settings')
  if (!isRecord(value)) throw error
  const settings: Settings = {}
  const favorites = value.favoriteStationIds
  if (favorites !== undefined) {
    if (!Array.isArray(favorites) || !favorites.every((id) => Number.isSafeInteger(id) && id > 0)) {
      throw error
    }
    settings.favoriteStationIds = [...new Set(favorites as number[])]
  }
  return settings
}

function parseCarV2(value: unknown, index: number): Car {
  const error = new ImportError('car', index + 1)
  if (!isRecord(value)) throw error
  const name = requireString(value.name, error)
  const energyTypes = requireArray(value.energyTypes, error)
  if (name.trim() === '' || energyTypes.length === 0 || !energyTypes.every(isEnergyType)) {
    throw error
  }
  if (!isDrivetrain(value.drivetrain)) throw error
  const car: Car = {
    id: requireString(value.id, error),
    name,
    position: requireNumber(value.position, error),
    isDefault: requireBoolean(value.isDefault, error),
    archived: requireBoolean(value.archived, error),
    drivetrain: value.drivetrain,
    energyTypes,
  }
  if (car.archived && car.isDefault) throw error
  return car
}

function parseEntryV2(value: unknown, index: number): Entry {
  const error = new ImportError('entry', index + 1)
  if (!isRecord(value)) throw error
  const date = requireString(value.date, error)
  if (!DATE_PATTERN.test(date)) throw error
  const time = value.time
  if (time !== null && (typeof time !== 'string' || !isValidTime(time))) throw error
  if (!isEnergyType(value.energyType)) throw error
  const source = value.source
  if (source !== 'station' && source !== 'canister') throw error
  const station = value.station === null ? null : parseEntryStation(value.station, error)
  if (source === 'canister' && station !== null) throw error
  return {
    id: requireString(value.id, error),
    carId: requireString(value.carId, error),
    date,
    time,
    energyType: value.energyType,
    source,
    station,
    tripKm: requireNumber(value.tripKm, error),
    quantity: requireNumber(value.quantity, error),
    costCents: requireNumber(value.costCents, error),
    isFull: requireBoolean(value.isFull, error),
    countInStats: requireBoolean(value.countInStats, error),
    note: requireString(value.note, error),
  }
}

function parseEntryStation(value: unknown, error: ImportError): EntryStation {
  if (!isRecord(value)) throw error
  const econtrolId = value.econtrolId
  if (econtrolId !== null && (typeof econtrolId !== 'number' || !Number.isInteger(econtrolId))) {
    throw error
  }
  const name = requireString(value.name, error)
  if (name.trim() === '') throw error
  const address = value.address
  if (address !== null && typeof address !== 'string') throw error
  return { econtrolId, name, address }
}

// --- own format v1 (SPEC.md section 6.1) ------------------------------------

function parseOwnFormatV1(raw: Record<string, unknown>): DatabaseV1 {
  return {
    version: 1,
    exportedAt: requireString(raw.exportedAt, new ImportError('exported_at')),
    settings: parseSettings(raw.settings),
    cars: requireArray(raw.cars, new ImportError('cars')).map(parseOwnCar),
    entries: requireArray(raw.entries, new ImportError('entries')).map(parseOwnEntry),
  }
}

function parseSettings(value: unknown): SettingsV1 {
  const error = new ImportError('settings')
  if (!isRecord(value)) throw error
  const themeMode = value.themeMode
  if (themeMode !== 'light' && themeMode !== 'dark' && themeMode !== 'system') {
    throw error
  }
  const seedColor = requireString(value.seedColor, error)
  if (!/^#[0-9A-Fa-f]{6}$/.test(seedColor)) throw error
  return { themeMode, seedColor }
}

function parseOwnCar(value: unknown, index: number): CarV1 {
  const error = new ImportError('car', index + 1)
  if (!isRecord(value)) throw error
  return {
    id: requireString(value.id, error),
    name: requireString(value.name, error),
    position: requireNumber(value.position, error),
    isDefault: requireBoolean(value.isDefault, error),
  }
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function parseOwnEntry(value: unknown, index: number): EntryV1 {
  const error = new ImportError('entry', index + 1)
  if (!isRecord(value)) throw error
  const date = requireString(value.date, error)
  if (!DATE_PATTERN.test(date)) throw error
  return {
    id: requireString(value.id, error),
    carId: requireString(value.carId, error),
    date,
    tripKm: requireNumber(value.tripKm, error),
    liters: requireNumber(value.liters, error),
    costCents: requireNumber(value.costCents, error),
    isFull: requireBoolean(value.isFull, error),
    countInStats: requireBoolean(value.countInStats, error),
    note: requireString(value.note, error),
  }
}

// --- reference format (SPEC.md section 6.2) ---------------------------------

function parseReferenceFormat(raw: Record<string, unknown>): DatabaseV1 {
  const refCars = requireArray(raw.cars, new ImportError('cars')).map(parseReferenceCar)
  const refEntries = requireArray(raw.fuelEntries, new ImportError('entries'))

  // The reference app's numeric ids are not stable across exports and must
  // never be used as keys; every car gets a fresh UUID.
  const idToUuid = new Map<number, string>()
  const cars: CarV1[] = [...refCars]
    .sort((a, b) => a.position - b.position)
    .map((refCar, index) => {
      const id = newId()
      idToUuid.set(refCar.id, id)
      // position is re-normalized to be gapless
      return { id, name: refCar.name, position: index, isDefault: false }
    })

  // Default car: the one with the newest entry; without entries, position 0.
  let newestDateMs = Number.NEGATIVE_INFINITY
  let defaultCarId = cars.length > 0 ? cars[0].id : null

  const entries: EntryV1[] = refEntries.map((value, index) => {
    const error = new ImportError('entry', index + 1)
    if (!isRecord(value)) throw error
    const refCarId = requireNumber(value.carId, error)
    const carId = idToUuid.get(refCarId)
    if (carId === undefined) {
      throw new ImportError('unknown_car', index + 1)
    }
    const dateMs = requireNumber(value.date, error)
    if (dateMs > newestDateMs) {
      newestDateMs = dateMs
      defaultCarId = carId
    }
    const tripKm = Math.round(requireNumber(value.km, error))
    // The reference export carries float32 artifacts; 3 decimals is the real precision.
    const liters = Math.round(requireNumber(value.liter, error) * 1000) / 1000
    const costCents = Math.round(requireNumber(value.price, error) * 100)
    return {
      id: newId(),
      carId,
      date: localCalendarDate(new Date(dateMs)),
      tripKm,
      liters,
      costCents,
      isFull: requireBoolean(value.isFull, error),
      countInStats: tripKm > 0 && liters > 0 && costCents > 0,
      note: value.text == null ? '' : requireString(value.text, error),
    }
  })

  for (const car of cars) {
    car.isDefault = car.id === defaultCarId
  }

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: { themeMode: 'system', seedColor: '#3159BD' },
    cars,
    entries,
  }
}

function parseReferenceCar(
  value: unknown,
  index: number,
): { id: number; name: string; position: number } {
  const error = new ImportError('car', index + 1)
  if (!isRecord(value)) throw error
  return {
    id: requireNumber(value.id, error),
    name: requireString(value.name, error),
    position: requireNumber(value.position, error),
  }
}

// --- validation helpers ------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requireArray(value: unknown, error: ImportError): unknown[] {
  if (!Array.isArray(value)) throw error
  return value
}

function requireNumber(value: unknown, error: ImportError): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw error
  return value
}

function requireBoolean(value: unknown, error: ImportError): boolean {
  if (typeof value !== 'boolean') throw error
  return value
}

function requireString(value: unknown, error: ImportError): string {
  if (typeof value !== 'string') throw error
  return value
}
