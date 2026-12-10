// Energy types and drivetrains (SPEC-v2 section 4).
import type { FuelType } from '../../server/shared/api.ts'
import type { Drivetrain, EnergyType } from './types'

export interface EnergyInfo {
  unit: 'l' | 'kg' | 'kWh'
  label: string // display label
  econtrolFuel: FuelType | null // E-Control fuelType; null = not offered by E-Control
  inV2Ui: boolean // offered by form and logic in v2
}

export const ENERGY: Readonly<Record<EnergyType, EnergyInfo>> = {
  diesel: { unit: 'l', label: 'Diesel', econtrolFuel: 'DIE', inV2Ui: true },
  petrol: { unit: 'l', label: 'Benzin (Super 95)', econtrolFuel: 'SUP', inV2Ui: true },
  cng: { unit: 'kg', label: 'CNG', econtrolFuel: 'GAS', inV2Ui: false },
  electricity: { unit: 'kWh', label: 'Strom', econtrolFuel: null, inV2Ui: false },
}

export const ENERGY_TYPES: readonly EnergyType[] = ['diesel', 'petrol', 'cng', 'electricity']
export const UI_ENERGY_TYPES: readonly EnergyType[] = ENERGY_TYPES.filter((e) => ENERGY[e].inV2Ui)

export const DRIVETRAINS: readonly Drivetrain[] = ['ice', 'hybrid', 'plugin_hybrid', 'electric']
export const UI_DRIVETRAINS: readonly Drivetrain[] = ['ice', 'hybrid']

export function isEnergyType(v: unknown): v is EnergyType {
  return typeof v === 'string' && (ENERGY_TYPES as readonly string[]).includes(v)
}

export function isDrivetrain(v: unknown): v is Drivetrain {
  return typeof v === 'string' && (DRIVETRAINS as readonly string[]).includes(v)
}
