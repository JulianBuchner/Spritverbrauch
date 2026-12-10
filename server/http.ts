import type { IncomingMessage, ServerResponse } from 'node:http'

export const BODY_LIMIT = Number(process.env.BODY_LIMIT_BYTES ?? 25 * 1024 * 1024)

export function send(
  res: ServerResponse,
  status: number,
  json: string,
  extraHeaders: Record<string, string> = {},
): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(json),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  })
  res.end(json)
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  send(res, status, JSON.stringify(body))
}

export function sendError(res: ServerResponse, status: number, error: string): void {
  send(res, status, JSON.stringify({ error }))
}

export function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > BODY_LIMIT) {
        req.pause()
        reject(Object.assign(new Error('payload too large'), { status: 413 }))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolvePromise(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** Reads a JSON body; answers 413/400 itself and returns undefined in that case. */
export async function readJson(req: IncomingMessage, res: ServerResponse): Promise<unknown> {
  try {
    return JSON.parse(await readBody(req)) as unknown
  } catch (err) {
    if ((err as { status?: number }).status === 413) {
      // Answer, then drop the connection instead of draining the rest of the body.
      res.once('finish', () => req.destroy())
      send(res, 413, JSON.stringify({ error: 'payload_too_large' }), { Connection: 'close' })
      return undefined
    }
    sendError(res, 400, 'invalid_json')
    return undefined
  }
}
