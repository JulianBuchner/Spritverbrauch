import { describe, expect, it } from 'vitest'
import {
  foldText,
  homeStation,
  matchesSearch,
  myStations,
  recentStations,
  stationKey,
  usualQuantity,
  entryStationOf,
  stationAddressLine,
  stationUsage,
  distinctStationLabels,
} from './stations'
import type { Entry, EntryStation } from './types'

const omv: EntryStation = { econtrolId: 326, name: 'OMV', address: 'Haagerstraße 38a, Steyr' }
const turm: EntryStation = { econtrolId: 1473837, name: 'Turmöl', address: 'Pachergasse 14, Steyr' }
const free: EntryStation = { econtrolId: null, name: 'Lagerhaus  Grünburg', address: null }

let n = 0
function e(
  date: string,
  time: string | null,
  station: EntryStation | null,
  extra: Partial<Entry> = {},
): Entry {
  return {
    id: `e${n++}`,
    carId: 'car',
    date,
    time,
    energyType: 'diesel',
    source: station ? 'station' : 'canister',
    station,
    tripKm: 500,
    quantity: 40,
    costCents: 6000,
    isFull: true,
    countInStats: true,
    note: '',
    ...extra,
  }
}

describe('foldText / matchesSearch (SPEC-v2 9.4)', () => {
  it('ignores case, accents and umlaut spelling', () => {
    expect(foldText('Turmöl')).toBe(foldText('TURMOEL'))
    expect(foldText('Turmöl')).toBe(foldText('turmol'))
    expect(foldText('Straße')).toBe(foldText('strasse'))
    expect(foldText('  Bad   Haller ')).toBe('bad haller')
  })

  it('needs every word somewhere in the fields', () => {
    expect(matchesSearch('turmol pacher', [turm.name, turm.address])).toBe(true)
    expect(matchesSearch('Haagerstrasse', [omv.name, omv.address])).toBe(true)
    expect(matchesSearch('omv sierning', [omv.name, omv.address])).toBe(false)
    expect(matchesSearch('  ', [omv.name])).toBe(true)
  })
})

describe('stationKey', () => {
  it('uses the E-Control id, else the folded name', () => {
    expect(stationKey(omv)).toBe('id:326')
    expect(stationKey(free)).toBe(
      stationKey({ econtrolId: null, name: 'lagerhaus grunburg', address: 'x' }),
    )
  })
})

describe('myStations / recentStations', () => {
  const entries = [
    e('2026-11-01', '07:00', omv),
    e('2026-11-10', '07:00', turm),
    e('2026-11-20', null, turm),
    e('2026-12-01', '18:00', omv),
    e('2026-12-05', '07:00', null), // canister
    e('2026-12-06', '07:00', free),
  ]

  it('sorts by count, then most recent; ignores canister entries', () => {
    expect(myStations(entries).map((s) => [s.key, s.count])).toEqual([
      ['id:326', 2], // last used 2026-12-01
      ['id:1473837', 2], // last used 2026-11-20
      ['name:lagerhaus grunburg', 1],
    ])
  })

  it('keeps the snapshot of the most recent use', () => {
    const renamed = { ...omv, name: 'OMV Steyr' }
    const list = myStations([...entries, e('2026-12-08', '07:00', renamed)])
    expect(list[0].station.name).toBe('OMV Steyr')
  })

  it('lists the n most recent stations', () => {
    expect(recentStations(entries, 2).map((s) => s.key)).toEqual([
      'name:lagerhaus grunburg',
      'id:326',
    ])
  })
})

describe('homeStation (SPEC-v2 7.7)', () => {
  it('counts only the last 365 days', () => {
    const entries = [
      e('2025-12-09', '07:00', omv), // 366 days before 2026-12-10
      e('2025-12-08', '07:00', omv),
      e('2026-03-01', '07:00', turm),
    ]
    expect(homeStation(entries, '2026-12-10')?.key).toBe('id:1473837')
  })

  it('takes the most recently used one on a tie', () => {
    const entries = [e('2026-06-01', '07:00', omv), e('2026-06-02', '07:00', turm)]
    expect(homeStation(entries, '2026-12-10')?.key).toBe('id:1473837')
  })

  it('is null without any entry with a station', () => {
    expect(homeStation([e('2026-06-01', '07:00', null)], '2026-12-10')).toBeNull()
  })
})

describe('usualQuantity (SPEC-v2 7.8)', () => {
  it('is the median of the last 10 station entries with quantity > 0', () => {
    const entries = [
      e('2026-01-01', null, omv, { quantity: 99 }), // 11th newest -> ignored
      ...[40, 42, 44, 46, 48, 50, 52, 54, 56].map((q, i) =>
        e(`2026-02-${String(i + 1).padStart(2, '0')}`, null, omv, { quantity: q }),
      ),
      e('2026-03-01', null, omv, { quantity: 30 }),
      e('2026-03-02', null, null, { quantity: 5 }), // canister
      e('2026-03-03', null, omv, { quantity: 0 }),
    ]
    // last 10: 30, 56, 54, 52, 50, 48, 46, 44, 42, 40 -> median (46 + 48) / 2
    expect(usualQuantity(entries)).toBe(47)
  })

  it('takes the middle value for an odd count', () => {
    expect(
      usualQuantity([
        e('2026-01-01', null, omv, { quantity: 40 }),
        e('2026-01-02', null, omv, { quantity: 48.5 }),
        e('2026-01-03', null, omv, { quantity: 45 }),
      ]),
    ).toBe(45)
  })

  it('is null without suitable entries', () => {
    expect(usualQuantity([e('2026-01-01', null, null)])).toBeNull()
    expect(usualQuantity([])).toBeNull()
  })
})

describe('stationAddressLine / entryStationOf', () => {
  it('joins street and town, skipping missing parts', () => {
    expect(stationAddressLine('Pachergasse 14', 'Steyr')).toBe('Pachergasse 14, Steyr')
    expect(stationAddressLine(null, 'Steyr')).toBe('Steyr')
    expect(stationAddressLine(null, null)).toBeNull()
  })

  it('builds the entry snapshot from an E-Control station', () => {
    expect(
      entryStationOf({ id: 4189, name: 'Turmöl', address: 'Pachergasse 14', city: 'Steyr' }),
    ).toEqual({
      econtrolId: 4189,
      name: 'Turmöl',
      address: 'Pachergasse 14, Steyr',
    })
  })
})

describe('stationUsage (SPEC-v2 9.6)', () => {
  it('counts and sums per station, most used first; entries without station only counted', () => {
    const result = stationUsage([
      e('2026-12-01', null, turm, { quantity: 40.5 }),
      e('2026-12-02', null, omv, { quantity: 30 }),
      e('2026-12-03', null, turm, { quantity: 42.25 }),
      e('2026-12-04', null, null, { quantity: 10 }),
      e('2026-12-05', null, { ...free, name: 'lagerhaus grünburg' }, { quantity: 5 }),
      e('2026-12-06', null, free, { quantity: 6 }),
      e('2026-12-07', null, null, { source: 'station', quantity: 20 }),
    ])
    expect(result.withoutStation).toBe(2)
    expect(result.stations.map((s) => [s.name, s.count, s.quantity])).toEqual([
      ['Turmöl', 2, 82.75],
      ['lagerhaus grünburg', 2, 11],
      ['OMV', 1, 30],
    ])
  })
})

describe('distinctStationLabels', () => {
  it('keeps unique names and adds the street to names that occur twice', () => {
    const labels = distinctStationLabels([
      { id: 1, name: 'BP', address: 'Steyrerstrasse 29', city: 'Sierning' },
      { id: 2, name: 'BP', address: 'Ennser Strasse 10 A', city: 'Steyr' },
      { id: 3, name: 'eni', address: 'Dietach - Ennser Strasse 152a', city: 'Dietach' },
    ])
    expect(labels.get(1)).toBe('BP · Steyrerstrasse 29')
    expect(labels.get(2)).toBe('BP · Ennser Strasse 10 A')
    expect(labels.get(3)).toBe('eni')
  })

  it('falls back to the town without a street', () => {
    const labels = distinctStationLabels([
      { id: 1, name: 'Turmöl', address: null, city: 'Steyr' },
      { id: 2, name: 'Turmöl', address: null, city: null },
    ])
    expect(labels.get(1)).toBe('Turmöl · Steyr')
    expect(labels.get(2)).toBe('Turmöl')
  })
})
