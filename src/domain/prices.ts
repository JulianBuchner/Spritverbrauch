// Price comparisons of entries (SPEC-v2 sections 7.1, 7.5, 7.6). Price history logic itself
// (price at an instant, best price) lives in server/shared/prices.ts and is shared with the server.
import type { PriceChange } from '../../server/shared/api.ts'
import { priceAt } from '../../server/shared/prices.ts'
import type { Entry, EntryStation } from './types'

/** 7.1: paid price per unit in tenths of a cent; null for quantity 0. */
export function paidMilli(costCents: number, quantity: number): number | null {
  if (quantity === 0) return null
  return Math.round((costCents * 10) / quantity)
}

/** Rounding tolerance of the price match, in tenths of a cent (SPEC-v2 7.5). */
export const MATCH_TOLERANCE_MILLI = 1

/**
 * 7.5: ids of all known stations whose price at t is within 1 tenth of a cent of the paid
 * price, in the order of `stationIds`.
 */
export function matchingStations(
  changesByStation: ReadonlyMap<number, readonly PriceChange[]>,
  stationIds: Iterable<number>,
  t: number,
  paid: number,
): number[] {
  const out: number[] = []
  for (const id of stationIds) {
    const changes = changesByStation.get(id)
    if (!changes) continue
    const p = priceAt(changes, t)
    if (p !== null && Math.abs(p - paid) <= MATCH_TOLERANCE_MILLI) out.push(id)
  }
  return out
}

export type PreselectionReason = 'user' | 'match' | 'lastUsed' | 'none'

/**
 * 7.5: which station the form shows. The user's choice (picked in the selection, `?station=`,
 * or the stored station of an edited entry) is never overwritten; a unique price match only
 * replaces the automatic "last used" preselection. Several matches become suggestion chips.
 */
export function stationPreselection(input: {
  userChoice: EntryStation | null
  lastUsed: EntryStation | null
  matches: readonly EntryStation[]
}): { station: EntryStation | null; reason: PreselectionReason; suggestions: EntryStation[] } {
  const suggestions = input.matches.length > 1 ? [...input.matches] : []
  if (input.userChoice) return { station: input.userChoice, reason: 'user', suggestions }
  if (input.matches.length === 1) return { station: input.matches[0], reason: 'match', suggestions }
  if (input.lastUsed) return { station: input.lastUsed, reason: 'lastUsed', suggestions }
  return { station: null, reason: 'none', suggestions }
}

/** 7.6: paid minus best price; null without either value. */
export function diffToBest(paid: number | null, best: number | null): number | null {
  if (paid === null || best === null) return null
  return paid - best
}

/**
 * 7.6 "Mehrkosten": extra cost over the best price without floats. Quantities become whole
 * millilitres, only positive differences count, rounded once at the end.
 */
export function extraCents(items: readonly { diffMilli: number; quantity: number }[]): number {
  let sum = 0
  for (const { diffMilli, quantity } of items) {
    if (diffMilli > 0) sum += diffMilli * Math.round(quantity * 1000)
  }
  return Math.round(sum / 10000)
}

/** Paid price of an entry in tenths of a cent (shortcut for 7.1). */
export function entryPaidMilli(entry: Entry): number | null {
  return paidMilli(entry.costCents, entry.quantity)
}
