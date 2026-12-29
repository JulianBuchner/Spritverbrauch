import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { openDatabase } from '../server/db.ts'
import { handleSettings } from '../server/settings.ts'

let server: Server
let base: string

beforeAll(async () => {
  const db = openDatabase(':memory:')
  server = createServer((req, res) => {
    void handleSettings(db, req, res, new URL(req.url ?? '/', 'http://localhost'))
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => server.close())

async function call(method: string, user?: string, body?: unknown) {
  const res = await fetch(`${base}/settings`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(user ? { 'X-Hub-User': user } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json()) as unknown }
}

const STANDARD = { accentColor: null, language: 'de' }

describe('/settings', () => {
  it('belong to the person', async () => {
    const own = { accentColor: '#ff8800', language: 'en' }
    expect((await call('PATCH', 'julian', own)).body).toEqual(own)
    expect((await call('GET', 'julian')).body).toEqual(own)
    expect((await call('GET', 'anna')).body).toEqual(STANDARD)
    expect((await call('GET')).body).toEqual(STANDARD)
  })

  it('change one at a time, null is the standard again', async () => {
    await call('PATCH', 'max', { accentColor: '#112233' })
    await call('PATCH', 'max', { language: 'en' })
    expect((await call('GET', 'max')).body).toEqual({ accentColor: '#112233', language: 'en' })
    await call('PATCH', 'max', { accentColor: null })
    expect((await call('GET', 'max')).body).toEqual({ accentColor: null, language: 'en' })
  })

  it('refuse what is not a setting and change nothing then', async () => {
    const wrong: [unknown, string | null][] = [
      [{ accentColor: '#FFF' }, 'accentColor'],
      [{ language: 'fr' }, 'language'],
      [{ language: 'en', toString: 'x' }, 'toString'],
      [['de'], '0'],
      ['de', null],
    ]
    for (const [body, field] of wrong) {
      const res = await call('PATCH', 'eva', body)
      expect(res.status).toBe(400)
      expect(res.body).toEqual({
        error: 'bad_request',
        ...(field && !Array.isArray(body) ? { details: { [field]: 'invalid' } } : {}),
      })
    }
    expect((await call('GET', 'eva')).body).toEqual(STANDARD)
    expect((await call('DELETE', 'eva')).status).toBe(405)
  })
})
