/**
 * `npm run poll:once`: exactly one poller run against DB_PATH (same code as the scheduled runs,
 * no time window), e.g. to fill a dev database. Never point DB_PATH at production from dev.
 */
import { resolve } from 'node:path'
import { openDatabase } from './db.ts'
import { runOnce } from './poller.ts'

const DB_PATH = resolve(process.env.DB_PATH ?? 'data/spritverbrauch.db')
const db = openDatabase(DB_PATH)
console.log(`[poll:once] db: ${DB_PATH}`)
const s = await runOnce(db)
console.log(
  `[poll:once] run ${s.runId}: ${s.okRequests}/${s.requests} ok, ${s.emptyRequests} empty, ` +
    `${s.stationsSeen} stations, ${s.priceChanges} price changes`,
)
for (const e of s.errors) console.log(`[poll:once] error: ${e}`)
db.close()
