// Client document, version 2 (SPEC-v2 section 4). Pure TypeScript.

// Energy carrier. In v2, form and logic offer only 'diesel' and 'petrol'.
export type EnergyType = 'diesel' | 'petrol' | 'cng' | 'electricity'

// Drivetrain. In v2, the UI offers only 'ice' and 'hybrid'.
//   ice            combustion engine
//   hybrid         full/mild hybrid without plug (fuel only)
//   plugin_hybrid  plug-in hybrid (fuel + electricity)
//   electric       electric
export type Drivetrain = 'ice' | 'hybrid' | 'plugin_hybrid' | 'electric'

export interface Car {
  id: string // UUID v4 (newId())
  name: string // not empty
  position: number // order, 0-based, gapless (over all cars)
  isDefault: boolean // at most one car is true; never when archived
  archived: boolean
  drivetrain: Drivetrain
  energyTypes: EnergyType[] // at least 1; [0] is the main energy type. v2: exactly 1
}

export type EntrySource = 'station' | 'canister'

// Snapshot of the station inside the entry, so display and "Meine Tankstellen" work offline.
export interface EntryStation {
  econtrolId: number | null // E-Control id; null for a freely entered name
  name: string // not empty
  address: string | null // e.g. "Pachergasse 14, Steyr"
}

export interface Entry {
  id: string // UUID
  carId: string
  date: string // 'YYYY-MM-DD', local calendar date
  time: string | null // 'HH:MM' local (Europe/Vienna); null = unknown
  energyType: EnergyType
  source: EntrySource
  station: EntryStation | null // null for source 'canister' and for old entries
  tripKm: number // integer, >= 0
  quantity: number // in the unit of the energy type (l, l, kg, kWh), >= 0, max. 3 decimals
  costCents: number // integer, >= 0
  isFull: boolean
  countInStats: boolean
  note: string // '' allowed
}

export interface Settings {
  lastExportedAt?: string // ISO-8601, absent until the first export
  /**
   * E-Control ids of the stations Julian marked as favourites; they are only
   * highlighted in the lists (not part of SPEC-v2, Julian 10.12.2026). Absent = none.
   */
  favoriteStationIds?: number[]
  /**
   * Only in documents from before 2026-12-29: the theme now belongs to the device and the accent
   * colour to the person (src/stores/settings.ts). src/data/oldSettings.ts takes them over once,
   * backups no longer contain them.
   */
  themeMode?: 'light' | 'dark' | 'system'
  accentColor?: string
}

export interface Database {
  version: 2
  exportedAt: string // ISO-8601
  settings: Settings
  cars: Car[]
  entries: Entry[]
}

export function createEmptyDatabase(): Database {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: {},
    cars: [],
    entries: [],
  }
}

// ---- version 1 (SPEC.md section 4), only for import and migration ----------

export interface CarV1 {
  id: string
  name: string
  position: number
  isDefault: boolean
}

export interface EntryV1 {
  id: string
  carId: string
  date: string
  tripKm: number
  liters: number
  costCents: number
  isFull: boolean
  countInStats: boolean
  note: string
}

export interface SettingsV1 {
  themeMode: 'light' | 'dark' | 'system'
  seedColor: string // '#RRGGBB'
  lastExportedAt?: string
}

export interface DatabaseV1 {
  version: 1
  exportedAt: string
  settings: SettingsV1
  cars: CarV1[]
  entries: EntryV1[]
}
