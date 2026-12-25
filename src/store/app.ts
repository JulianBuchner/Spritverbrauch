import { defineStore } from 'pinia'
import { createEmptyDatabase } from '../domain/types'
import type { Car, Database, Entry, Settings } from '../domain/types'

export type CarFields = Pick<Car, 'name' | 'isDefault' | 'archived' | 'drivetrain' | 'energyTypes'>
import type { GraphMetric } from '../domain/graph'
import { newId } from '../domain/id'
import { pickDefaultCarId } from '../domain/cars'
import { loadDatabase, saveDatabase, saveDatabaseDebounced, subscribeSync } from '../persistence/db'
import type { SyncEvent } from '../persistence/db'
import { strings } from '../strings'

export interface SnackbarAction {
  label: string
  onAction: () => void
}

export interface SnackbarMessage {
  id: number
  text: string
  timeoutMs: number
  action?: SnackbarAction
}

const DEFAULT_SNACKBAR_TIMEOUT_MS = 4000

let nextSnackbarId = 1

// Thin shell over the loaded Database document: holds state, calls domain
// functions, writes to IndexedDB. No computation logic lives here.
export const useAppStore = defineStore('app', {
  state: () => ({
    database: createEmptyDatabase(),
    loaded: false,
    // Set only by useAppHistory, which derives it from the URL.
    activeCarId: null as string | null,
    // Session-only graph metric selection; deliberately not persisted.
    graphMetric: 'tripKm' as GraphMetric,
    snackbarQueue: [] as SnackbarMessage[],
  }),

  getters: {
    settings(state): Settings {
      return state.database.settings
    },
    defaultCarId(state): string | null {
      return pickDefaultCarId(state.database)
    },
    favoriteStationIds(state): ReadonlySet<number> {
      return new Set(state.database.settings.favoriteStationIds ?? [])
    },
    carsByPosition(state): Car[] {
      return [...state.database.cars].sort((a, b) => a.position - b.position)
    },
    activeCar(state): Car | null {
      return state.database.cars.find((car) => car.id === state.activeCarId) ?? null
    },
    entryCountOfCar(state): (carId: string) => number {
      return (carId) => state.database.entries.filter((entry) => entry.carId === carId).length
    },
  },

  actions: {
    async initialize() {
      subscribeSync((event) => this.handleSyncEvent(event))
      try {
        const stored = await loadDatabase()
        if (stored) this.database = stored
      } catch {
        this.showSnackbar(strings.loadError)
      }
      this.loaded = true
    },

    // Server state arrives after the local copy was rendered (see
    // persistence/db.ts). A conflict replaces the local state without merging.
    handleSyncEvent(event: SyncEvent) {
      switch (event.type) {
        case 'remote':
          this.database = event.db
          break
        case 'conflict':
          this.database = event.db
          this.showSnackbar(strings.syncConflict, { timeoutMs: 6000 })
          break
        case 'offline':
          this.showSnackbar(strings.syncOffline)
          break
        case 'outdated':
          this.showSnackbar(strings.appOutdated, { timeoutMs: 10000 })
          break
        case 'unauthorized':
          this.showSnackbar(strings.sessionExpired)
          // Long enough to read the snackbar; the hub's login page brings the
          // user back here via `next`.
          setTimeout(() => {
            location.assign(
              '/login?next=' +
                encodeURIComponent(location.pathname + location.search + location.hash),
            )
          }, 1500)
          break
      }
    },

    // Cars and entries changes are written immediately; only settings
    // changes are debounced (theme toggle).
    persistNow() {
      saveDatabase(this.database).catch(() => this.showSnackbar(strings.saveError))
    },

    persistSettings() {
      saveDatabaseDebounced(this.database, () => this.showSnackbar(strings.saveError))
    },

    showSnackbar(text: string, options?: { timeoutMs?: number; action?: SnackbarAction }) {
      this.snackbarQueue.push({
        id: nextSnackbarId++,
        text,
        timeoutMs: options?.timeoutMs ?? DEFAULT_SNACKBAR_TIMEOUT_MS,
        action: options?.action,
      })
    },

    dismissSnackbar() {
      this.snackbarQueue.shift()
    },

    setActiveCar(carId: string | null) {
      this.activeCarId = carId
    },

    setGraphMetric(metric: GraphMetric) {
      this.graphMetric = metric
    },

    addCar(fields: CarFields) {
      const car: Car = {
        id: newId(),
        name: fields.name,
        position: this.database.cars.length,
        // An archived car is never the default (SPEC-v2 4).
        isDefault: fields.isDefault && !fields.archived,
        archived: fields.archived,
        drivetrain: fields.drivetrain,
        energyTypes: fields.energyTypes,
      }
      if (car.isDefault) {
        for (const other of this.database.cars) other.isDefault = false
      }
      this.database.cars.push(car)
      this.normalizeCarPositions()
      this.persistNow()
    },

    // `convertEntries`: the answer to the energy type question (SPEC-v2 4.1),
    // moves all entries of the car to the new main energy type.
    updateCar(carId: string, fields: CarFields, convertEntries = false) {
      const car = this.database.cars.find((c) => c.id === carId)
      if (!car) return
      car.name = fields.name
      car.drivetrain = fields.drivetrain
      car.energyTypes = fields.energyTypes
      car.archived = fields.archived
      const isDefault = fields.isDefault && !fields.archived
      if (isDefault) {
        for (const other of this.database.cars) other.isDefault = other.id === carId
      } else {
        car.isDefault = false
      }
      if (convertEntries) {
        for (const entry of this.database.entries) {
          if (entry.carId === carId) entry.energyType = fields.energyTypes[0]
        }
      }
      this.persistNow()
    },

    deleteCar(carId: string) {
      const wasDefault = this.database.cars.some((car) => car.id === carId && car.isDefault)
      this.database.cars = this.database.cars.filter((car) => car.id !== carId)
      this.database.entries = this.database.entries.filter((entry) => entry.carId !== carId)
      this.normalizeCarPositions()
      // The default role moves to the car the start-up selection rule
      // would pick next.
      if (wasDefault) {
        const successorId = pickDefaultCarId(this.database)
        const successor = this.database.cars.find((car) => car.id === successorId)
        if (successor) successor.isDefault = true
      }
      this.persistNow()
    },

    // Keeps positions 0-based and gapless in the current order.
    normalizeCarPositions() {
      this.database.cars
        .slice()
        .sort((a, b) => a.position - b.position)
        .forEach((car, index) => {
          car.position = index
        })
    },

    addEntry(entry: Entry) {
      this.database.entries.push(entry)
      this.persistNow()
    },

    updateEntry(updated: Entry) {
      const index = this.database.entries.findIndex((entry) => entry.id === updated.id)
      if (index === -1) return
      this.database.entries.splice(index, 1, updated)
      this.persistNow()
    },

    // Deletes immediately, no confirmation dialog; the snackbar's undo action
    // is the safety net (SPEC.md section 9.2). Restoring at the original
    // array index keeps the display position, because the display sort is
    // stable and only orders by date.
    deleteEntry(entryId: string) {
      const index = this.database.entries.findIndex((entry) => entry.id === entryId)
      if (index === -1) return
      const [removed] = this.database.entries.splice(index, 1)
      this.persistNow()
      this.showSnackbar(strings.entryDeleted, {
        timeoutMs: 6000,
        action: { label: strings.undo, onAction: () => this.restoreEntry(removed, index) },
      })
    },

    restoreEntry(entry: Entry, index: number) {
      const insertAt = Math.min(index, this.database.entries.length)
      this.database.entries.splice(insertAt, 0, entry)
      this.persistNow()
    },

    // Replaces the whole document (dev fixture loading now, import later).
    replaceDatabase(database: Database) {
      this.database = database
      this.persistNow()
    },

    // Stamps the export time. Written immediately: exporting is a rare,
    // deliberate action, not the high-frequency color-picker path the
    // settings debounce exists for.
    markExported(timestamp: string) {
      this.database.settings.lastExportedAt = timestamp
      this.persistNow()
    },

    setThemeMode(mode: Settings['themeMode']) {
      this.database.settings.themeMode = mode
      this.persistSettings()
    },

    /** undefined = standard. */
    setAccentColor(color: string | undefined) {
      if (color) this.database.settings.accentColor = color
      else delete this.database.settings.accentColor
      this.persistSettings()
    },

    toggleFavoriteStation(stationId: number) {
      const ids = this.database.settings.favoriteStationIds ?? []
      this.database.settings.favoriteStationIds = ids.includes(stationId)
        ? ids.filter((id) => id !== stationId)
        : [...ids, stationId]
      this.persistSettings()
    },
  },
})
