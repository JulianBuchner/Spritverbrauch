/**
 * Document store routes (GET/PUT /docs/:key, contract in server/index.ts). The only document is
 * `db`. PUT requires `X-Client-Schema: 2` (SPEC-v2 5).
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { DatabaseSync } from 'node:sqlite'
import { readJson, send, sendError } from './http.ts'

const ALLOWED_KEYS: ReadonlySet<string> = new Set(['db'])
/** Document schema a client must declare on PUT; older cached clients get 400. */
export const CLIENT_SCHEMA = '2'

type DocRow = { data: string; rev: number; updated_at: string }

/** `data` is stored as JSON text and spliced in verbatim to avoid re-parsing large documents. */
function docJson(row: DocRow): string {
  return `{"data":${row.data},"rev":${row.rev},"updatedAt":${JSON.stringify(row.updated_at)}}`
}

export function createDocsHandler(
  db: DatabaseSync,
  appName: string,
): (req: IncomingMessage, res: ServerResponse, url: URL) => Promise<boolean> {
  const selectDoc = db.prepare('SELECT data, rev, updated_at FROM docs WHERE key = ?')
  const updateDoc = db.prepare(
    'UPDATE docs SET data = ?, rev = rev + 1, updated_at = ? WHERE key = ? AND rev = ?',
  )
  const insertDoc = db.prepare('INSERT INTO docs (key, data, rev, updated_at) VALUES (?, ?, 1, ?)')

  return async (req, res, url) => {
    const match = /^\/docs\/([A-Za-z0-9_-]{1,64})$/.exec(url.pathname)
    if (!match) return false
    const key = match[1]
    if (!ALLOWED_KEYS.has(key)) {
      sendError(res, 400, 'unknown_key')
      return true
    }

    if (req.method === 'GET') {
      const row = selectDoc.get(key) as DocRow | undefined
      if (!row) sendError(res, 404, 'not_found')
      else send(res, 200, docJson(row))
      return true
    }

    if (req.method === 'PUT') {
      const schema = req.headers['x-client-schema']
      if (schema !== CLIENT_SCHEMA) {
        console.log(`[${appName}] PUT ${key} rejected: X-Client-Schema ${String(schema)}`)
        sendError(res, 400, 'unsupported_client')
        return true
      }
      const parsed = await readJson(req, res)
      if (parsed === undefined) return true
      const body = parsed as { data?: unknown; rev?: unknown }
      if (
        body === null ||
        typeof body !== 'object' ||
        !('data' in body) ||
        body.data === undefined
      ) {
        sendError(res, 400, 'missing_data')
        return true
      }
      const rev = body.rev
      if (typeof rev !== 'number' || !Number.isInteger(rev) || rev < 0) {
        sendError(res, 400, 'invalid_rev')
        return true
      }
      const data = JSON.stringify(body.data)
      const now = new Date().toISOString()

      // DatabaseSync is synchronous, so select + write cannot interleave with other requests.
      const current = selectDoc.get(key) as DocRow | undefined
      if (!current) {
        if (rev !== 0) {
          send(res, 409, `{"data":null,"rev":0,"updatedAt":null}`)
          return true
        }
        insertDoc.run(key, data, now)
        console.log(`[${appName}] PUT ${key} created rev 1 (${data.length} chars)`)
        send(res, 200, JSON.stringify({ rev: 1 }))
        return true
      }
      const result = updateDoc.run(data, now, key, rev)
      if (result.changes === 0) {
        console.log(
          `[${appName}] PUT ${key} conflict: client rev ${rev}, server rev ${current.rev}`,
        )
        send(res, 409, docJson(current))
        return true
      }
      console.log(`[${appName}] PUT ${key} rev ${rev} -> ${rev + 1} (${data.length} chars)`)
      send(res, 200, JSON.stringify({ rev: rev + 1 }))
      return true
    }

    res.setHeader('Allow', 'GET, PUT')
    sendError(res, 405, 'method_not_allowed')
    return true
  }
}
