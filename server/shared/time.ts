/**
 * Europe/Vienna wall-clock helpers, shared by client and server (pure, no Node imports).
 * All instants are milliseconds since the epoch (UTC); wall-clock values are Vienna local.
 */

export const TIME_ZONE = 'Europe/Vienna'

export interface WallClock {
  year: number
  month: number // 1-12
  day: number
  hour: number // 0-23
  minute: number
  second: number
}

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
})

/** Vienna wall clock of an instant. */
export function viennaWallClock(instant: number): WallClock {
  const out: Record<string, number> = {}
  for (const part of partsFormat.formatToParts(new Date(instant))) {
    if (part.type !== 'literal') out[part.type] = Number(part.value)
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour,
    minute: out.minute,
    second: out.second,
  }
}

/** Offset of Vienna from UTC at an instant, in ms (+1 h in winter, +2 h in summer). */
function offsetAt(instant: number): number {
  const w = viennaWallClock(instant)
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second)
  return asUtc - Math.floor(instant / 1000) * 1000
}

/**
 * Instant of a Vienna wall-clock time. In the autumn hour that occurs twice, the earlier
 * (summer time) instant is returned; a time inside the spring gap maps to the instant one hour
 * later on the wall clock (02:30 -> 03:30 CEST). Neither case occurs inside the poller window.
 */
export function viennaToInstant(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): number {
  const naive = Date.UTC(year, month - 1, day, hour, minute)
  // The two offsets around this date (equal except on DST change days).
  const offsets = [offsetAt(naive - 12 * 3600_000), offsetAt(naive + 12 * 3600_000)]
  const candidates = offsets.map((o) => naive - o)
  const valid = candidates.filter((c) => {
    const w = viennaWallClock(c)
    return w.day === day && w.hour === hour && w.minute === minute
  })
  return valid.length > 0 ? Math.min(...valid) : Math.max(...candidates)
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

/** True for 'HH:MM' (00:00-23:59). */
export function isValidTime(time: string): boolean {
  return TIME_RE.test(time)
}

/**
 * SPEC-v2 7.2: instant of an entry's local date and time in Europe/Vienna; null without a time
 * (or with a malformed date/time).
 */
export function entryInstant(date: string, time: string | null): number | null {
  if (time === null) return null
  const d = DATE_RE.exec(date)
  const t = TIME_RE.exec(time)
  if (!d || !t) return null
  return viennaToInstant(Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2]))
}
