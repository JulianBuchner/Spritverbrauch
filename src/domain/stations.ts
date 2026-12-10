// Stations derived from the user's own entries (SPEC-v2 sections 7.7, 7.8, 9.3, 9.4).
import type { Entry, EntryStation } from './types'

/** Case-, accent- and umlaut-tolerant form for search and name keys ("Turmöl" = "turmoel"). */
export function foldText(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ae/g, 'a')
    .replace(/oe/g, 'o')
    .replace(/ue/g, 'u')
    .replace(/\s+/g, ' ')
    .trim()
}

/** True when every word of the query occurs in one of the fields (folded). */
export function matchesSearch(query: string, fields: readonly (string | null)[]): boolean {
  const words = foldText(query).split(' ').filter(Boolean)
  if (words.length === 0) return true
  const haystack = foldText(fields.filter((f): f is string => f !== null).join(' '))
  return words.every((w) => haystack.includes(w))
}

/** Identity of a station: the E-Control id, otherwise the normalised name (7.7). */
export function stationKey(station: EntryStation): string {
  return station.econtrolId !== null ? `id:${station.econtrolId}` : `name:${foldText(station.name)}`
}

/** Sort key of an entry's moment; an unknown time counts as the start of the day. */
function momentKey(entry: Entry): string {
  return `${entry.date} ${entry.time ?? ''}`
}

export interface UsedStation {
  key: string
  station: EntryStation // snapshot of the most recent use
  count: number
  lastUsed: string // momentKey of the most recent use
}

function collect(entries: readonly Entry[]): Map<string, UsedStation> {
  const map = new Map<string, UsedStation>()
  for (const entry of entries) {
    if (entry.source !== 'station' || entry.station === null) continue
    const key = stationKey(entry.station)
    const moment = momentKey(entry)
    const used = map.get(key)
    if (!used) {
      map.set(key, { key, station: entry.station, count: 1, lastUsed: moment })
      continue
    }
    used.count++
    // `>=`: of two entries at the same moment, the later one in the array wins.
    if (moment >= used.lastUsed) {
      used.lastUsed = moment
      used.station = entry.station
    }
  }
  return map
}

function byCountThenRecent(a: UsedStation, b: UsedStation): number {
  if (a.count !== b.count) return b.count - a.count
  return a.lastUsed < b.lastUsed ? 1 : a.lastUsed > b.lastUsed ? -1 : 0
}

/** 9.4 "Meine Tankstellen": all cars, by number of entries, then most recently used. */
export function myStations(entries: readonly Entry[]): UsedStation[] {
  return [...collect(entries).values()].sort(byCountThenRecent)
}

/** 9.3: the n most recently used stations (all cars), newest first. */
export function recentStations(entries: readonly Entry[], n: number): UsedStation[] {
  return [...collect(entries).values()]
    .sort((a, b) => (a.lastUsed < b.lastUsed ? 1 : a.lastUsed > b.lastUsed ? -1 : 0))
    .slice(0, n)
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const shifted = new Date(Date.UTC(y, m - 1, d + days))
  return shifted.toISOString().slice(0, 10)
}

/**
 * 7.7 home station: most entries in the last 365 days over all cars; on a tie the most
 * recently used one. null without any entry with a station in that period.
 */
export function homeStation(entries: readonly Entry[], today: string): UsedStation | null {
  const from = addDays(today, -365)
  const recent = entries.filter((e) => e.date >= from && e.date <= today)
  return myStations(recent)[0] ?? null
}

/**
 * 7.8 usual quantity: median quantity of the last 10 entries (of the given car's entries) with
 * source 'station' and quantity > 0. null without such entries.
 */
export function usualQuantity(carEntries: readonly Entry[]): number | null {
  const last = carEntries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.source === 'station' && entry.quantity > 0)
    .sort((a, b) => {
      const ka = momentKey(a.entry)
      const kb = momentKey(b.entry)
      if (ka !== kb) return ka < kb ? 1 : -1
      return b.index - a.index
    })
    .slice(0, 10)
    .map(({ entry }) => entry.quantity)
    .sort((a, b) => a - b)
  if (last.length === 0) return null
  const mid = Math.floor(last.length / 2)
  return last.length % 2 === 1 ? last[mid] : (last[mid - 1] + last[mid]) / 2
}

/**
 * Labels that tell stations apart in a chart: the name, and for names that occur more than
 * once (two "BP", two "JET TANKSTELLE") the street after it, else the town.
 */
export function distinctStationLabels(
  stations: readonly { id: number; name: string; address: string | null; city: string | null }[],
): Map<number, string> {
  const count = new Map<string, number>()
  for (const s of stations) count.set(s.name, (count.get(s.name) ?? 0) + 1)
  return new Map(
    stations.map((s) => {
      const extra = s.address || s.city
      return [s.id, (count.get(s.name) ?? 0) > 1 && extra ? `${s.name} · ${extra}` : s.name]
    }),
  )
}

/** Address line of an E-Control station, "Pachergasse 14, Steyr"; null without both parts. */
export function stationAddressLine(address: string | null, city: string | null): string | null {
  const parts = [address, city].filter((part): part is string => part !== null && part !== '')
  return parts.length > 0 ? parts.join(', ') : null
}

/** Snapshot of an E-Control station for an entry (SPEC-v2 4, EntryStation). */
export function entryStationOf(station: {
  id: number
  name: string
  address: string | null
  city: string | null
}): EntryStation {
  return {
    econtrolId: station.id,
    name: station.name,
    address: stationAddressLine(station.address, station.city),
  }
}

export interface StationUsage {
  key: string
  name: string
  count: number
  quantity: number
}

/**
 * 9.6 "Wo ich tanke": per station the number of entries and the summed quantity, most used
 * first; entries without a station (canister, old entries) are only counted.
 */
export function stationUsage(entries: readonly Entry[]): {
  stations: StationUsage[]
  withoutStation: number
} {
  const map = new Map<string, StationUsage>()
  let withoutStation = 0
  for (const entry of entries) {
    if (!entry.station) {
      withoutStation++
      continue
    }
    const key = stationKey(entry.station)
    const usage = map.get(key) ?? { key, name: entry.station.name, count: 0, quantity: 0 }
    usage.count++
    usage.quantity = Math.round((usage.quantity + entry.quantity) * 1000) / 1000
    map.set(key, usage)
  }
  const stations = [...map.values()].sort(
    (a, b) => b.count - a.count || b.quantity - a.quantity || a.name.localeCompare(b.name, 'de'),
  )
  return { stations, withoutStation }
}
