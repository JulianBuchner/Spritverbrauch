/** Filter groups of a collection as pure functions: which items stay, and the count per option. */

interface GroupBase {
  /** Also the name of the query parameter. */
  key: string
  label: () => string
  /** Starts folded, for the later ones of many groups. */
  folded?: boolean
}

/** Options with their counts. */
export interface OptionGroup<T> extends GroupBase {
  /** The values of one item, e.g. its genre. */
  values: (item: T) => readonly string[]
  optionLabel: (value: string) => string
  /** Fixed order of the options; default: most hits first. */
  order?: readonly string[]
  /** Filled dot in front of the option (data colour). */
  color?: (value: string) => string
}

/** A number from … to …, like a price. */
export interface RangeGroup<T> extends GroupBase {
  number: (item: T) => number | null
  /** The number with its unit, on the chip above the results. */
  format: (value: number) => string
}

/** One thing that is on or off, like "Nur Favoriten". */
export interface SwitchGroup<T> extends GroupBase {
  only: (item: T) => boolean
}

export type FacetGroup<T> = OptionGroup<T> | RangeGroup<T> | SwitchGroup<T>

/** Per group: the chosen options, `ON` of a switch, or one text of `rangeText`. */
export type Selection = Record<string, readonly string[]>

export interface FacetOption {
  value: string
  label: string
  count: number
  selected: boolean
  color?: string
  /** On the chip above the results, where the label alone says too little ("M" → "Größe M"). */
  chip?: string
  /** Belongs to the option above it. */
  sub?: boolean
}

interface FacetBase {
  key: string
  label: string
  folded?: boolean
}

export interface OptionFacet extends FacetBase {
  options: FacetOption[]
}

export interface Range {
  from: number | null
  to: number | null
}

export interface RangeFacet extends FacetBase {
  range: Range
  format: (value: number) => string
}

export interface SwitchFacet extends FacetBase {
  on: boolean
  count: number
  /** Shows more instead of less, so it is no active filter: no chip, and a reset leaves it alone. */
  widens?: boolean
}

export type Facet = OptionFacet | RangeFacet | SwitchFacet

export const ON = '1'

/** "20-50", "20-" and "-50", as it stands in the address; '' for no limit at all. */
export const rangeText = ({ from, to }: Range): string =>
  from === null && to === null ? '' : `${from ?? ''}-${to ?? ''}`

export function parseRange(text: string | undefined): Range {
  const [, from, to] = /^(\d+(?:\.\d+)?)?-(\d+(?:\.\d+)?)?$/.exec(text ?? '') ?? []
  return { from: from ? Number(from) : null, to: to ? Number(to) : null }
}

const inRange = (value: number | null, { from, to }: Range) =>
  value !== null && value >= (from ?? -Infinity) && value <= (to ?? Infinity)

/**
 * Several options of one group widen the result, several groups narrow it. The count of an option
 * says how many items it would show with the other groups as they are.
 */
export function applyFacets<T>(
  items: readonly T[],
  groups: readonly FacetGroup<T>[],
  selection: Selection,
): { items: T[]; facets: Facet[] } {
  const matches = (item: T, group: FacetGroup<T>) => {
    const wanted = selection[group.key] ?? []
    if (!wanted.length) return true
    if ('only' in group) return group.only(item)
    if ('number' in group) return inRange(group.number(item), parseRange(wanted[0]))
    return group.values(item).some((value) => wanted.includes(value))
  }

  const facets = groups.map((group): Facet | null => {
    const others = groups.filter((g) => g !== group)
    const counts = (item: T) => others.every((other) => matches(item, other))
    const selected = selection[group.key] ?? []
    const base = { key: group.key, label: group.label(), folded: group.folded }
    if ('only' in group) {
      const on = selected.length > 0
      const hits = items.filter((item) => group.only(item))
      return hits.length || on ? { ...base, on, count: hits.filter(counts).length } : null
    }
    if ('number' in group) {
      const useful = selected.length || items.some((item) => group.number(item) !== null)
      return useful ? { ...base, range: parseRange(selected[0]), format: group.format } : null
    }
    const options = optionsOf(items, group, selected, counts)
    return options.length ? { ...base, options } : null
  })

  return {
    items: items.filter((item) => groups.every((group) => matches(item, group))),
    facets: facets.filter((facet) => facet !== null),
  }
}

function optionsOf<T>(
  items: readonly T[],
  group: OptionGroup<T>,
  selected: readonly string[],
  counted: (item: T) => boolean,
): FacetOption[] {
  const counts = new Map<string, number>(selected.map((value) => [value, 0]))
  for (const item of items) {
    const hit = counted(item) ? 1 : 0
    for (const value of group.values(item)) counts.set(value, (counts.get(value) ?? 0) + hit)
  }
  const options = [...counts]
    .filter(([value, count]) => count > 0 || selected.includes(value))
    .map(([value, count]) => ({
      value,
      count,
      label: group.optionLabel(value),
      selected: selected.includes(value),
      color: group.color?.(value),
    }))
  const { order } = group
  return options.sort((a, b) =>
    order
      ? order.indexOf(a.value) - order.indexOf(b.value)
      : b.count - a.count || a.label.localeCompare(b.label),
  )
}

/**
 * The options of a long group before "Alle … anzeigen", in their usual order: the main ones of a group
 * with subordinate options, else the `most` with the most hits. Selected ones are always there.
 */
export function shortOptions(options: readonly FacetOption[], most: number): FacetOption[] {
  // "Alle anzeigen" for one or two more would not save any room.
  if (options.length <= most + 2) return [...options]
  if (options.some((o) => o.sub)) return options.filter((o) => !o.sub || o.selected)
  const top = new Set([...options].sort((a, b) => b.count - a.count).slice(0, most))
  return options.filter((o) => top.has(o) || o.selected)
}

/** Whether a facet narrows the list now. */
export function isActive(facet: Facet): boolean {
  if ('on' in facet) return facet.on && !facet.widens
  if ('range' in facet) return !!rangeText(facet.range)
  return facet.options.some((o) => o.selected)
}
