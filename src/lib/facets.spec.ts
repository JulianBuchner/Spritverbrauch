import { describe, expect, it } from 'vitest'
import {
  applyFacets,
  isActive,
  ON,
  parseRange,
  rangeText,
  shortOptions,
  type FacetGroup,
  type FacetOption,
} from './facets'

interface Item {
  name: string
  price?: number
  liked?: boolean
  kind: string
  tags: string[]
}

const ITEMS: Item[] = [
  { name: 'a', kind: 'x', tags: ['1', '2'] },
  { name: 'b', kind: 'x', tags: ['2'] },
  { name: 'c', kind: 'y', tags: ['1'] },
  { name: 'd', kind: 'z', tags: [] },
]

const GROUPS: FacetGroup<Item>[] = [
  {
    key: 'kind',
    label: () => 'Kind',
    values: (i) => [i.kind],
    optionLabel: (v) => v,
    order: ['z', 'y', 'x'],
  },
  { key: 'tag', label: () => 'Tag', values: (i) => i.tags, optionLabel: (v) => `#${v}` },
]

const run = (selection: Record<string, string[]>) => {
  const { items, facets } = applyFacets(ITEMS, GROUPS, selection)
  return {
    names: items.map((i) => i.name).join(''),
    counts: facets.map((f) =>
      'options' in f ? f.options.map((o) => `${o.label}:${o.count}`).join(' ') : f.key,
    ),
  }
}

describe('applyFacets', () => {
  it('shows everything without a selection', () => {
    expect(run({})).toEqual({ names: 'abcd', counts: ['z:1 y:1 x:2', '#1:2 #2:2'] })
  })

  it('widens within a group and narrows between groups', () => {
    expect(run({ kind: ['x', 'y'] }).names).toBe('abc')
    expect(run({ kind: ['x', 'y'], tag: ['1'] }).names).toBe('ac')
  })

  it('counts with the other groups only and hides options without hits', () => {
    expect(run({ kind: ['y'] }).counts).toEqual(['z:1 y:1 x:2', '#1:1'])
  })

  it('keeps a selected option without hits, so it can be removed', () => {
    expect(run({ kind: ['z'], tag: ['1'] })).toEqual({
      names: '',
      counts: ['z:0 y:1 x:1', '#1:0'],
    })
  })
})

describe('range and switch', () => {
  const items: Item[] = [
    { name: 'a', kind: 'x', tags: [], price: 10, liked: true },
    { name: 'b', kind: 'x', tags: [], price: 25.5 },
    { name: 'c', kind: 'y', tags: [], liked: true },
  ]
  const groups: FacetGroup<Item>[] = [
    { key: 'liked', label: () => 'Liked', only: (i) => !!i.liked },
    { key: 'kind', label: () => 'Kind', values: (i) => [i.kind], optionLabel: (v) => v },
    { key: 'price', label: () => 'Price', number: (i) => i.price ?? null, format: String },
  ]
  const use = (selection: Record<string, string[]>, from = items) =>
    applyFacets(from, groups, selection)
  const names = (selection: Record<string, string[]>) => use(selection).items.map((i) => i.name)

  it('narrow like the options', () => {
    expect(names({ liked: [ON] })).toEqual(['a', 'c'])
    expect(names({ price: ['10-20'] })).toEqual(['a'])
    // Without a price nothing is in a range.
    expect(names({ price: ['5-'] })).toEqual(['a', 'b'])
    expect(names({ price: ['-25.5'], kind: ['x'] })).toEqual(['a', 'b'])
  })

  it('count with the other groups and say what is set', () => {
    const [liked, kind, price] = use({ price: ['20-'] }).facets
    expect(liked).toMatchObject({ on: false, count: 0 })
    expect(kind).toMatchObject({ options: [{ value: 'x', count: 1 }] })
    expect(price).toMatchObject({ range: { from: 20, to: null } })
    expect([liked, kind, price].map((f) => isActive(f!))).toEqual([false, false, true])
  })

  it('stay away without anything to filter', () => {
    expect(use({}, [items[1]!]).facets.map((f) => f.key)).toEqual(['kind', 'price'])
    expect(use({}, [items[2]!]).facets.map((f) => f.key)).toEqual(['liked', 'kind'])
  })

  it('keep a range in one text', () => {
    for (const text of ['20-50', '20-', '-50', '9.9-19.95']) {
      expect(rangeText(parseRange(text))).toBe(text)
    }
    expect(rangeText({ from: null, to: null })).toBe('')
    expect(parseRange('abc')).toEqual({ from: null, to: null })
  })
})

describe('shortOptions', () => {
  const option = (value: string, count: number, more: Partial<FacetOption> = {}): FacetOption => ({
    ...{ value, count, label: value, selected: false },
    ...more,
  })
  const values = (options: FacetOption[]) => shortOptions(options, 2).map((o) => o.value)

  it('keeps the usual order of the ones with the most hits', () => {
    const sizes = [
      option('s', 1),
      option('m', 9),
      option('l', 2),
      option('xl', 5),
      option('xxl', 0),
    ]
    expect(values(sizes)).toEqual(['m', 'xl'])
    sizes[4]!.selected = true
    expect(values(sizes)).toEqual(['m', 'xl', 'xxl'])
    expect(values(sizes.slice(0, 4))).toHaveLength(4)
  })

  it('shows the main ones where others are below them', () => {
    const tree = [
      option('tops', 3),
      option('shirt', 2, { sub: true }),
      option('polo', 1, { sub: true, selected: true }),
      option('shoes', 9),
      option('boots', 9, { sub: true }),
    ]
    expect(values(tree)).toEqual(['tops', 'polo', 'shoes'])
  })
})
