// Reads the app's own backup format (v2, and v1 + migration) and the
// reference app's export format + migration (SPEC-v2 section 6, SPEC.md
// section 6). Invalid input throws an Error whose message can be shown in
// the UI — nothing is dropped silently.
//
// The German error messages live here instead of src/strings.ts because
// src/domain/ must not import from the rest of src/.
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

export type ImportResult = {
  database: Database
  stats: { cars: number; entries: number; excluded: number }
}

export function importBackup(raw: unknown): ImportResult {
  if (!isRecord(raw)) {
    throw new Error('Die Datei enthält kein gültiges Backup.')
  }
  if ('version' in raw) {
    if (raw.version === 2) return withStats(parseOwnFormatV2(raw))
    if (raw.version === 1) return withStats(migrateV1ToV2(parseOwnFormatV1(raw)))
    throw new Error(
      'Das Backup hat eine nicht unterstützte Version. Unterstützt werden Version 1 und 2.',
    )
  }
  if ('fuelEntries' in raw) {
    return withStats(migrateV1ToV2(parseReferenceFormat(raw)))
  }
  throw new Error(
    'Unbekanntes Dateiformat: weder ein Backup dieser App noch ein Export der Referenz-App.',
  )
}

/**
 * The v1 import path without migration (own format v1 or reference format), kept separately
 * so tests can compare the v1 result with its migration.
 */
export function importBackupV1(raw: unknown): DatabaseV1 {
  if (!isRecord(raw)) throw new Error('Die Datei enthält kein gültiges Backup.')
  if (raw.version === 1) return parseOwnFormatV1(raw)
  if ('fuelEntries' in raw) return parseReferenceFormat(raw)
  throw new Error('Kein Backup im Format von Version 1.')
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
    exportedAt: requireString(raw.exportedAt, 'Dem Backup fehlt der Exportzeitpunkt.'),
    settings: parseSettingsV2(raw.settings),
    cars: requireArray(raw.cars, 'Dem Backup fehlt die Fahrzeugliste.').map(parseCarV2),
    entries: requireArray(raw.entries, 'Dem Backup fehlt die Eintragsliste.').map(parseEntryV2),
  }
}

// Like v1, the export stamp of the exporting installation is not carried over.
// Favourite stations and the accent colour are carried over.
function parseSettingsV2(value: unknown): Settings {
  const message = 'Die Einstellungen im Backup sind ungültig.'
  if (!isRecord(value)) throw new Error(message)
  const themeMode = value.themeMode
  if (themeMode !== 'light' && themeMode !== 'dark' && themeMode !== 'system') {
    throw new Error(message)
  }
  const settings: Settings = { themeMode }
  const favorites = value.favoriteStationIds
  if (favorites !== undefined) {
    if (!Array.isArray(favorites) || !favorites.every((id) => Number.isSafeInteger(id) && id > 0)) {
      throw new Error(message)
    }
    settings.favoriteStationIds = [...new Set(favorites as number[])]
  }
  const accentColor = value.accentColor
  if (accentColor !== undefined) {
    if (typeof accentColor !== 'string' || !/^#[0-9a-f]{6}$/.test(accentColor)) {
      throw new Error(message)
    }
    settings.accentColor = accentColor
  }
  return settings
}

function parseCarV2(value: unknown, index: number): Car {
  const message = `Fahrzeug ${index + 1} im Backup ist unvollständig oder ungültig.`
  if (!isRecord(value)) throw new Error(message)
  const name = requireString(value.name, message)
  const energyTypes = requireArray(value.energyTypes, message)
  if (name.trim() === '' || energyTypes.length === 0 || !energyTypes.every(isEnergyType)) {
    throw new Error(message)
  }
  if (!isDrivetrain(value.drivetrain)) throw new Error(message)
  const car: Car = {
    id: requireString(value.id, message),
    name,
    position: requireNumber(value.position, message),
    isDefault: requireBoolean(value.isDefault, message),
    archived: requireBoolean(value.archived, message),
    drivetrain: value.drivetrain,
    energyTypes,
  }
  if (car.archived && car.isDefault) throw new Error(message)
  return car
}

function parseEntryV2(value: unknown, index: number): Entry {
  const message = `Eintrag ${index + 1} im Backup ist unvollständig oder ungültig.`
  if (!isRecord(value)) throw new Error(message)
  const date = requireString(value.date, message)
  if (!DATE_PATTERN.test(date)) throw new Error(message)
  const time = value.time
  if (time !== null && (typeof time !== 'string' || !isValidTime(time))) throw new Error(message)
  if (!isEnergyType(value.energyType)) throw new Error(message)
  const source = value.source
  if (source !== 'station' && source !== 'canister') throw new Error(message)
  const station = value.station === null ? null : parseEntryStation(value.station, message)
  if (source === 'canister' && station !== null) throw new Error(message)
  return {
    id: requireString(value.id, message),
    carId: requireString(value.carId, message),
    date,
    time,
    energyType: value.energyType,
    source,
    station,
    tripKm: requireNumber(value.tripKm, message),
    quantity: requireNumber(value.quantity, message),
    costCents: requireNumber(value.costCents, message),
    isFull: requireBoolean(value.isFull, message),
    countInStats: requireBoolean(value.countInStats, message),
    note: requireString(value.note, message),
  }
}

function parseEntryStation(value: unknown, message: string): EntryStation {
  if (!isRecord(value)) throw new Error(message)
  const econtrolId = value.econtrolId
  if (econtrolId !== null && (typeof econtrolId !== 'number' || !Number.isInteger(econtrolId))) {
    throw new Error(message)
  }
  const name = requireString(value.name, message)
  if (name.trim() === '') throw new Error(message)
  const address = value.address
  if (address !== null && typeof address !== 'string') throw new Error(message)
  return { econtrolId, name, address }
}

// --- own format v1 (SPEC.md section 6.1) ------------------------------------

function parseOwnFormatV1(raw: Record<string, unknown>): DatabaseV1 {
  return {
    version: 1,
    exportedAt: requireString(raw.exportedAt, 'Dem Backup fehlt der Exportzeitpunkt.'),
    settings: parseSettings(raw.settings),
    cars: requireArray(raw.cars, 'Dem Backup fehlt die Fahrzeugliste.').map(parseOwnCar),
    entries: requireArray(raw.entries, 'Dem Backup fehlt die Eintragsliste.').map(parseOwnEntry),
  }
}

function parseSettings(value: unknown): SettingsV1 {
  const message = 'Die Einstellungen im Backup sind ungültig.'
  if (!isRecord(value)) throw new Error(message)
  const themeMode = value.themeMode
  if (themeMode !== 'light' && themeMode !== 'dark' && themeMode !== 'system') {
    throw new Error(message)
  }
  const seedColor = requireString(value.seedColor, message)
  if (!/^#[0-9A-Fa-f]{6}$/.test(seedColor)) throw new Error(message)
  return { themeMode, seedColor }
}

function parseOwnCar(value: unknown, index: number): CarV1 {
  const message = `Fahrzeug ${index + 1} im Backup ist unvollständig oder ungültig.`
  if (!isRecord(value)) throw new Error(message)
  return {
    id: requireString(value.id, message),
    name: requireString(value.name, message),
    position: requireNumber(value.position, message),
    isDefault: requireBoolean(value.isDefault, message),
  }
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function parseOwnEntry(value: unknown, index: number): EntryV1 {
  const message = `Eintrag ${index + 1} im Backup ist unvollständig oder ungültig.`
  if (!isRecord(value)) throw new Error(message)
  const date = requireString(value.date, message)
  if (!DATE_PATTERN.test(date)) throw new Error(message)
  return {
    id: requireString(value.id, message),
    carId: requireString(value.carId, message),
    date,
    tripKm: requireNumber(value.tripKm, message),
    liters: requireNumber(value.liters, message),
    costCents: requireNumber(value.costCents, message),
    isFull: requireBoolean(value.isFull, message),
    countInStats: requireBoolean(value.countInStats, message),
    note: requireString(value.note, message),
  }
}

// --- reference format (SPEC.md section 6.2) ---------------------------------

function parseReferenceFormat(raw: Record<string, unknown>): DatabaseV1 {
  const refCars = requireArray(raw.cars, 'Dem Referenz-Backup fehlt die Fahrzeugliste.').map(
    parseReferenceCar,
  )
  const refEntries = requireArray(raw.fuelEntries, 'Dem Referenz-Backup fehlt die Eintragsliste.')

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
    const message = `Eintrag ${index + 1} im Referenz-Backup ist unvollständig oder ungültig.`
    if (!isRecord(value)) throw new Error(message)
    const refCarId = requireNumber(value.carId, message)
    const carId = idToUuid.get(refCarId)
    if (carId === undefined) {
      throw new Error(
        `Eintrag ${index + 1} im Referenz-Backup verweist auf ein unbekanntes Fahrzeug (carId ${refCarId}).`,
      )
    }
    const dateMs = requireNumber(value.date, message)
    if (dateMs > newestDateMs) {
      newestDateMs = dateMs
      defaultCarId = carId
    }
    const tripKm = Math.round(requireNumber(value.km, message))
    // The reference export carries float32 artifacts; 3 decimals is the real precision.
    const liters = Math.round(requireNumber(value.liter, message) * 1000) / 1000
    const costCents = Math.round(requireNumber(value.price, message) * 100)
    return {
      id: newId(),
      carId,
      date: localCalendarDate(new Date(dateMs)),
      tripKm,
      liters,
      costCents,
      isFull: requireBoolean(value.isFull, message),
      countInStats: tripKm > 0 && liters > 0 && costCents > 0,
      note: value.text == null ? '' : requireString(value.text, message),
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
  const message = `Fahrzeug ${index + 1} im Referenz-Backup ist unvollständig oder ungültig.`
  if (!isRecord(value)) throw new Error(message)
  return {
    id: requireNumber(value.id, message),
    name: requireString(value.name, message),
    position: requireNumber(value.position, message),
  }
}

// --- validation helpers ------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requireArray(value: unknown, message: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(message)
  return value
}

function requireNumber(value: unknown, message: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(message)
  return value
}

function requireBoolean(value: unknown, message: string): boolean {
  if (typeof value !== 'boolean') throw new Error(message)
  return value
}

function requireString(value: unknown, message: string): string {
  if (typeof value !== 'string') throw new Error(message)
  return value
}
