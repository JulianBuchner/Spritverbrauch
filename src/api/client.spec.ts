import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, apiUrl } from './client'

afterEach(() => vi.unstubAllGlobals())

describe('apiUrl', () => {
  it('leaves out empty values of the query', () => {
    const query = {
      q: 'a b',
      page: 2,
      open: true,
      done: false,
      genre: null,
      from: '',
      to: undefined,
    }
    expect(apiUrl('/books', query)).toBe('/api/books?q=a+b&page=2&open=1')
    expect(apiUrl('books')).toBe('/api/books')
  })
})

describe('api', () => {
  const answer = (body: string | null, status: number) =>
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(body, { status })))

  it('resolves with undefined for an empty answer', async () => {
    answer(null, 204)
    expect(await api.del('/books/1')).toBeUndefined()
  })

  it('turns the code of the server into an ApiError', async () => {
    answer('{"error":"conflict","details":{"title":"required"}}', 409)
    const err = await api.post('/books', {}).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 409, code: 'conflict', details: { title: 'required' } })
  })
})
