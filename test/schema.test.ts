import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { migrate, MIGRATIONS } from '../server/schema.ts'

function userVersion(db: DatabaseSync): number {
  return (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
}

describe('migrate', () => {
  it('creates the price tables and seeds appendix A once', () => {
    const db = new DatabaseSync(':memory:')
    migrate(db)
    expect(userVersion(db)).toBe(MIGRATIONS.length)
    const points = db.prepare('SELECT label, lat, lon, active FROM query_points ORDER BY id').all()
    expect(points).toHaveLength(8)
    expect(points[0]).toEqual({
      label: 'Steinbach an der Steyr',
      lat: 47.9711,
      lon: 14.2669,
      active: 1,
    })
    expect(points[7]).toEqual({
      label: 'Steyr Ennser Straße/Dietach',
      lat: 48.075,
      lon: 14.425,
      active: 1,
    })
    const ids = (
      db.prepare('SELECT station_id FROM route_stations').all() as { station_id: number }[]
    )
      .map((r) => r.station_id)
      .sort((a, b) => a - b)
    expect(ids).toEqual([
      180, 326, 412, 4080, 4189, 33722, 35603, 35611, 591002, 1076805, 1254039, 1354690, 1354950,
      1473837, 1474008, 1476371, 1497652,
    ])
    const added = db.prepare('SELECT added_at FROM route_stations LIMIT 1').get() as {
      added_at: string
    }
    expect(added.added_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  })

  it('keeps an existing docs table and does not reseed deleted points', () => {
    const db = new DatabaseSync(':memory:')
    db.exec(
      'CREATE TABLE docs (key TEXT PRIMARY KEY, data TEXT NOT NULL, rev INTEGER NOT NULL, updated_at TEXT NOT NULL)',
    )
    db.prepare('INSERT INTO docs VALUES (?, ?, ?, ?)').run('db', '{"version":1}', 7, 'x')
    migrate(db)
    db.exec('DELETE FROM query_points')
    migrate(db)
    expect(db.prepare('SELECT COUNT(*) AS n FROM query_points').get()).toEqual({ n: 0 })
    expect(db.prepare('SELECT rev FROM docs').get()).toEqual({ rev: 7 })
  })
})
