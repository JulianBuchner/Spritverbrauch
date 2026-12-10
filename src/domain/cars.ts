import type { Database } from './types'

// Default car (start-up selection rule): the default car; otherwise the car
// with the youngest entry; otherwise the car with the lowest position.
// Archived cars are skipped (SPEC-v2 4); with only archived cars there is no
// default car. The active car itself follows the URL
// (src/navigation/useAppHistory.ts) and falls back to this car.
export function pickDefaultCarId(db: Database): string | null {
  const cars = db.cars.filter((car) => !car.archived)
  if (cars.length === 0) return null
  const defaultCar = cars.find((car) => car.isDefault)
  if (defaultCar) return defaultCar.id
  let youngestCarId: string | null = null
  let youngestDate = ''
  for (const entry of db.entries) {
    if (entry.date > youngestDate && cars.some((car) => car.id === entry.carId)) {
      youngestDate = entry.date
      youngestCarId = entry.carId
    }
  }
  if (youngestCarId) return youngestCarId
  return [...cars].sort((a, b) => a.position - b.position)[0].id
}
