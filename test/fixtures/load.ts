import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/**
 * Real E-Control `by-address` answers (Diesel, includeClosed=true), fetched on 2026-12-10
 * around 19:06-19:07 UTC at query points P1, P6 and P7 of SPEC-v2 appendix A.
 */
export const FIXTURES = {
  p1: 'by-address-p1-2026-12-10T1906Z.json',
  p6: 'by-address-p6-2026-12-10T1907Z.json',
  p7: 'by-address-p7-2026-12-10T1907Z.json',
} as const

export function loadFixture(name: keyof typeof FIXTURES): unknown {
  return JSON.parse(readFileSync(fileURLToPath(new URL(FIXTURES[name], import.meta.url)), 'utf8'))
}
