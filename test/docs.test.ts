import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { openDatabase } from '../server/db.ts'
import { createDocsHandler } from '../server/docs.ts'

let server: Server
let base: string

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const handle = createDocsHandler(openDatabase(':memory:'), 'test')
  server = createServer((req, res) => {
    void handle(req, res, new URL(req.url ?? '/', 'http://localhost'))
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => server.close())

function put(body: unknown, schema?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (schema !== undefined) headers['X-Client-Schema'] = schema
  return fetch(`${base}/docs/db`, { method: 'PUT', headers, body: JSON.stringify(body) })
}

describe('PUT /docs/db schema guard (SPEC-v2 5)', () => {
  it('rejects clients without X-Client-Schema: 2', async () => {
    for (const schema of [undefined, '1', '3']) {
      const res = await put({ data: { version: 1 }, rev: 0 }, schema)
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: 'unsupported_client' })
    }
    expect((await fetch(`${base}/docs/db`)).status).toBe(404)
  })

  it('accepts a v2 client and keeps the revision contract', async () => {
    const created = await put({ data: { version: 2 }, rev: 0 }, '2')
    expect(await created.json()).toEqual({ rev: 1 })
    const conflict = await put({ data: { version: 2, x: 1 }, rev: 0 }, '2')
    expect(conflict.status).toBe(409)
    expect(await conflict.json()).toMatchObject({ data: { version: 2 }, rev: 1 })
    const updated = await put({ data: { version: 2, x: 2 }, rev: 1 }, '2')
    expect(await updated.json()).toEqual({ rev: 2 })
    const got = (await (await fetch(`${base}/docs/db`)).json()) as { data: unknown; rev: number }
    expect(got).toMatchObject({ data: { version: 2, x: 2 }, rev: 2 })
  })
})
