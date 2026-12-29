/**
 * The backend for development, with the settings of `.env` (HOST, PORT, DB_PATH). It refuses the ports
 * and the data of production, and the poller stays off.
 *
 *   npm run dev:server                 the API, restarts after a change
 *   npm run dev:poll                   exactly one poller run, so that there are fresh prices (keep at
 *                                      least 10 minutes between two)
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseEnv } from 'node:util'

const env = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {}
const port = Number(process.env.PORT ?? env.PORT)
const dbPath = resolve(process.env.DB_PATH ?? env.DB_PATH ?? '')

// Dev ports on the M3 are 5000 to 9999 (~/dev/CLAUDE.md), production uses the ones below.
if (!(port >= 5000 && port < 10_000 && port !== 8100)) {
  throw new Error(`PORT in .env must be a dev port, got ${port}`)
}
if (!(process.env.DB_PATH ?? env.DB_PATH)) throw new Error('DB_PATH is missing in .env')
if (dbPath.startsWith('/srv/')) throw new Error('DB_PATH points into /srv (production)')

Object.assign(process.env, {
  HOST: '127.0.0.1',
  PORT: String(port),
  DB_PATH: dbPath,
  POLLER: 'off',
})
await import(process.argv.includes('--poll-once') ? '../server/poll-once.ts' : '../server/index.ts')
