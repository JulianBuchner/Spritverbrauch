/**
 * Settings of the person (header `X-Hub-User`): accent colour and language, on all devices. The same
 * contract as in the other apps behind the hub (App-Design, server/routes/settings.ts).
 *
 *   GET   /settings  -> 200 { accentColor, language }
 *   PATCH /settings  body: only what changes; null = back to the standard
 *                    -> 200 with all settings | 400 { error: "bad_request", details }
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { DatabaseSync } from 'node:sqlite'
// Only a type: the deploy ships nothing outside of server/.
import type { Locale, UserSettings } from '../shared/base.ts'
import { readJson, send, sendError, sendJson } from './http.ts'

const LOCALES: readonly unknown[] = ['de', 'en'] satisfies Locale[]

/** Every setting with its check. */
const VALID: { [K in keyof UserSettings]: (value: unknown) => boolean } = {
  accentColor: (value) =>
    value === null || (typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value)),
  language: (value) => LOCALES.includes(value),
}

/** Without the hub (development) there is one person. */
function userOf(req: IncomingMessage): string {
  const user = [req.headers['x-hub-user']].flat()[0]?.trim()
  return user || 'local'
}

export function readSettings(db: DatabaseSync, user: string): UserSettings {
  const rows = db.prepare('SELECT key, value FROM user_settings WHERE user = ?').all(user) as {
    key: string
    value: string
  }[]
  const stored = Object.fromEntries(rows.map((row) => [row.key, row.value]))
  return {
    accentColor: stored.accentColor ?? null,
    language: (stored.language as Locale | undefined) ?? 'de',
  }
}

function writeSettings(db: DatabaseSync, user: string, changes: [string, unknown][]): void {
  db.exec('BEGIN')
  try {
    for (const [key, value] of changes) {
      if (value === null) {
        db.prepare('DELETE FROM user_settings WHERE user = ? AND key = ?').run(user, key)
      } else {
        db.prepare(
          `INSERT INTO user_settings (user, key, value) VALUES (?, ?, ?)
           ON CONFLICT (user, key) DO UPDATE SET value = excluded.value`,
        ).run(user, key, value as string)
      }
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

/** Handles the request if it is for the settings; returns false otherwise. */
export async function handleSettings(
  db: DatabaseSync,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<boolean> {
  if (url.pathname !== '/settings') return false
  const user = userOf(req)
  if (req.method === 'GET') {
    sendJson(res, 200, readSettings(db, user))
    return true
  }
  if (req.method !== 'PATCH') {
    res.setHeader('Allow', 'GET, PATCH')
    sendError(res, 405, 'method_not_allowed')
    return true
  }
  const body = await readJson(req, res)
  if (body === undefined) return true
  const changes =
    typeof body === 'object' && body !== null && !Array.isArray(body) ? Object.entries(body) : null
  const wrong = changes?.find(
    ([key, value]) => !Object.hasOwn(VALID, key) || !VALID[key as keyof UserSettings](value),
  )
  if (!changes || wrong) {
    const details = wrong ? { [wrong[0]]: 'invalid' } : undefined
    send(res, 400, JSON.stringify({ error: 'bad_request', details }))
    return true
  }
  writeSettings(db, user, changes)
  sendJson(res, 200, readSettings(db, user))
  return true
}
