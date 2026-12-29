import { describe, expect, it } from 'vitest'
import { withoutHash } from './oldAddress'

describe('withoutHash', () => {
  it('turns an old address into the path of today', () => {
    expect(withoutHash('/Spritverbrauch/', '#/prices?view=map')).toBe(
      '/Spritverbrauch/prices?view=map',
    )
    expect(withoutHash('/Spritverbrauch/', '#/')).toBe('/Spritverbrauch/')
    expect(withoutHash('/', '#/log')).toBe('/log')
  })

  it('leaves the link to a part of a page alone', () => {
    expect(withoutHash('/Spritverbrauch/', '#preisdaten')).toBeNull()
    expect(withoutHash('/Spritverbrauch/', '')).toBeNull()
  })
})
