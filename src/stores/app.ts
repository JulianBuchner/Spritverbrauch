/**
 * Cars and entries: a thin shell over the loaded document. It calls the domain functions and stores
 * the document (src/data/db.ts: in the browser at once, on the server as soon as it can be reached).
 * No calculations here.
 */
import { defineStore } from 'pinia'
import { errorFromResponse } from '@/api/client'
import { t, type MessageKey } from '@/i18n'
import {
  loadDatabase,
  saveDatabase,
  saveDatabaseDebounced,
  subscribeSync,
  type SyncEvent,
} from '@/data/db'
import { pickDefaultCarId } from '@/domain/cars'
import type { GraphMetric } from '@/domain/graph'
import { newId } from '@/domain/id'
import { createEmptyDatabase } from '@/domain/types'
import type { Car, Database, Entry, Settings } from '@/domain/types'
import { useUiStore } from './ui'

export type CarFields = Pick<Car, 'name' | 'isDefault' | 'archived' | 'drivetrain' | 'energyTypes'>

const fail = (key: MessageKey) => useUiStore().toast(t(key), { kind: 'error' })

export const useAppStore = defineStore('app', {
  state: () => ({
    database: createEmptyDatabase(),
    loaded: false,
    // Set only by navigation/appHistory.ts, which derives it from the address.
    activeCarId: null as string | null,
    // Metric of the statistics, for this visit; deliberately not stored.
    graphMetric: 'tripKm' as GraphMetric,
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
    activeEntries(state): Entry[] {
      return state.database.entries.filter((entry) => entry.carId === state.activeCarId)
    },
    /** Entries are only booked on cars that are not archived (SPEC-v2 9.7). */
    canAddEntry(state): boolean {
      return state.database.cars.some((car) => !car.archived)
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
        fail('data.loadError')
      }
      this.loaded = true
    },

    // Server state arrives after the local copy was rendered (src/data/db.ts).
    // A conflict replaces the local state without merging.
    handleSyncEvent(event: SyncEvent) {
      const ui = useUiStore()
      switch (event.type) {
        case 'remote':
          this.database = event.db
          break
        case 'conflict':
          this.database = event.db
          ui.toast(t('sync.conflict'), { timeoutMs: 6000 })
          break
        case 'offline':
          ui.toast(t('sync.offline'), { timeoutMs: 5000 })
          break
        case 'outdated':
          ui.toast(t('sync.outdated'), {
            kind: 'error',
            timeoutMs: 10_000,
            action: { label: t('sync.reload'), onClick: () => window.location.reload() },
          })
          break
        case 'unauthorized':
          // The same notice and way to the login as for every other request.
          errorFromResponse(401, null)
          break
      }
    },

    // Changes of cars and entries are written immediately; only the settings
    // in the document are debounced.
    persistNow() {
      saveDatabase(this.database).catch(() => fail('data.saveError'))
    },

    persistSettings() {
      saveDatabaseDebounced(this.database, () => fail('data.saveError'))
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

    /** Deletes the car with its entries at once; the toast takes it back. */
    deleteCar(carId: string) {
      const { cars, entries } = this.database
      const car = cars.find((c) => c.id === carId)
      if (!car) return
      const removed = entries.filter((entry) => entry.carId === carId)
      const wasDefault = car.isDefault
      const position = car.position
      this.database.cars = cars.filter((c) => c.id !== carId)
      this.database.entries = entries.filter((entry) => entry.carId !== carId)
      this.normalizeCarPositions()
      // The default role moves to the car the start-up selection rule
      // would pick next.
      const successorId = wasDefault ? pickDefaultCarId(this.database) : null
      const successor = this.database.cars.find((c) => c.id === successorId)
      if (successor) successor.isDefault = true
      this.persistNow()

      const restore = () => {
        if (wasDefault) for (const other of this.database.cars) other.isDefault = false
        // Half a place before the car that stands there now.
        this.database.cars.push({ ...car, isDefault: wasDefault, position: position - 0.5 })
        this.normalizeCarPositions()
        this.database.entries.push(...removed)
        this.persistNow()
      }
      useUiStore().undoToast(t('cars.deleted', { name: car.name }), restore, 'deleted')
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

    // Deletes at once; the toast is the safety net (SPEC.md section 9.2).
    // Restoring at the original array index keeps the display position,
    // because the display sort is stable and only orders by date.
    deleteEntry(entryId: string) {
      const index = this.database.entries.findIndex((entry) => entry.id === entryId)
      if (index === -1) return
      const [removed] = this.database.entries.splice(index, 1)
      this.persistNow()
      const restore = () => {
        this.database.entries.splice(Math.min(index, this.database.entries.length), 0, removed)
        this.persistNow()
      }
      useUiStore().undoToast(t('entry.deleted'), restore, 'deleted')
    },

    // Replaces the whole document (import).
    replaceDatabase(database: Database) {
      this.database = database
      this.persistNow()
    },

    markExported(timestamp: string) {
      this.database.settings.lastExportedAt = timestamp
      this.persistNow()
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
