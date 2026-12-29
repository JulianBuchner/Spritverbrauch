/**
 * Spritverbrauch backend: document store + price API + poller (SPEC-v2 8), node:http +
 * node:sqlite, zero dependencies.
 *
 * Copied from Home-Dashboard/templates/docstore-server.ts (hub contract,
 * docs/app-integration.md there). Run with `npm run server`
 * (`node server/index.ts`, Node >= 22.18 or 24; only erasable TypeScript
 * syntax is used so Node can strip the types).
 *
 * Contract (the hub forwards `/Spritverbrauch/api/*` here with the prefix removed):
 *   GET  /health          -> 200 { ok: true }
 *   GET  /docs/:key       -> 200 { data, rev, updatedAt } | 404 { error: "not_found" }
 *   PUT  /docs/:key       body { data, rev }  (rev = last known revision, 0 for new)
 *                         -> 200 { rev }                       (saved, new revision)
 *                         -> 409 { data, rev, updatedAt }      (conflict: current state)
 *                         -> 400 { error }                      (bad key / body)
 *                         -> 400 { error: "unsupported_client" } (header X-Client-Schema
 *                            missing or not 2, SPEC-v2 5: keeps cached v1 clients from
 *                            overwriting the v2 document)
 *
 * The only document is `db`: the whole `Database` JSON (SPEC-v2 section 4),
 * stored as text. The server trusts the hub for authentication and therefore
 * binds to 127.0.0.1 only. The hub sets X-Hub-User / X-Hub-Email / X-Hub-Groups.
 *
 * Server sync is outside SPEC v1 ("Nicht in v1", section 13/14); Julian granted
 * an explicit exception on 2026-10-25 for this backend and the IndexedDB copy.
 *
 * Document store routes: server/docs.ts. Price API routes: server/price-api.ts. Settings per person:
 * server/settings.ts. The poller (server/poller.ts) runs in this process when POLLER=on (default off).
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { openDatabase } from './db.ts'
import { createDocsHandler } from './docs.ts'
import { send, sendError } from './http.ts'
import { createNearby } from './nearby.ts'
import { REQUEST_TIMEOUT_MS, startPoller, type Poller } from './poller.ts'
import { handlePriceApi, type PriceApiContext } from './price-api.ts'
import { handleSettings } from './settings.ts'
import { routeStationIds } from './store.ts'

// ---- CONFIG (adjust per app) ------------------------------------------------
const APP_NAME = 'spritverbrauch'
const DEFAULT_PORT = 3200
const DEFAULT_DB_PATH = 'data/spritverbrauch.db'
// -----------------------------------------------------------------------------

const HOST = process.env.HOST ?? '127.0.0.1'
const PORT = Number(process.env.PORT ?? DEFAULT_PORT)
const DB_PATH = resolve(process.env.DB_PATH ?? DEFAULT_DB_PATH)
const POLLER = process.env.POLLER ?? 'off'

const db = openDatabase(DB_PATH)

const handleDocs = createDocsHandler(db, APP_NAME)
const poller: Poller | null = POLLER === 'on' ? startPoller(db) : null
const priceApi: PriceApiContext = {
  db,
  poller,
  nearby: createNearby({
    timeoutMs: REQUEST_TIMEOUT_MS,
    routeStationIds: () => routeStationIds(db),
  }),
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const path = url.pathname

  if (path === '/health' && req.method === 'GET') {
    send(res, 200, JSON.stringify({ ok: true, app: APP_NAME }))
    return
  }

  if (await handlePriceApi(priceApi, req, res, url)) return

  if (await handleSettings(db, req, res, url)) return
  if (await handleDocs(req, res, url)) return
  sendError(res, 404, 'not_found')
}

const server = createServer((req, res) => {
  handle(req, res).catch((err: unknown) => {
    console.error(`[${APP_NAME}] unhandled error`, err)
    if (!res.headersSent) sendError(res, 500, 'internal_error')
    else res.destroy()
  })
})

server.listen(PORT, HOST, () => {
  console.log(
    `[${APP_NAME}] listening on http://${HOST}:${PORT} (db: ${DB_PATH}, poller: ${poller ? 'on' : 'off'})`,
  )
})

function shutdown(signal: string): void {
  console.log(`[${APP_NAME}] ${signal} received, shutting down`)
  poller?.stop()
  server.close(() => {
    db.close()
    process.exit(0)
  })
  setTimeout(() => process.exit(0), 3000).unref()
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
