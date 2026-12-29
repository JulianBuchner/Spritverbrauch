import { describe, expect, it } from 'vitest'
import {
  applyAction,
  applyActions,
  entriesOf,
  isFormPath,
  joinLocation,
  loneEntry,
  normalize,
  planTransition,
  ROOT,
  splitLocation,
  stackFromUrl,
} from './rules'
import type { CarContext, HistoryAction, HistoryStack } from './rules'

// Golf 7 is the default car, Golf 5 another car, "test" a third one — the
// setup of the acceptance list in docs/bugs/02-zurueck-navigation.md.
const GOLF7 = 'golf7'
const GOLF5 = 'golf5'
const TEST = 'test'
const cars: CarContext = { defaultCarId: GOLF7, carIds: [GOLF5, GOLF7, TEST] }

const home = (car: string | null = null): HistoryStack => ({ car, page: null, form: null })
const page = (path: string, car: string | null = null): HistoryStack => ({
  car,
  page: path,
  form: null,
})
const form = (path: string, on: HistoryStack = ROOT): HistoryStack => ({ ...on, form: path })

function run(start: HistoryStack, actions: HistoryAction[], ctx: CarContext = cars) {
  return actions.reduce((stack, action) => applyAction(stack, action, ctx), start)
}

describe('table "Fahrzeug wählen"', () => {
  it('default car active, other car chosen: creates level 2', () => {
    expect(applyAction(ROOT, { type: 'selectCar', carId: GOLF5 }, cars)).toEqual(home(GOLF5))
  })

  it('other car active, third car chosen: replaces level 2, no further level', () => {
    expect(applyAction(home(GOLF5), { type: 'selectCar', carId: TEST }, cars)).toEqual(home(TEST))
  })

  it('other car active, default car chosen: removes level 2', () => {
    expect(applyAction(home(GOLF5), { type: 'selectCar', carId: GOLF7 }, cars)).toEqual(ROOT)
  })

  it('same car as active: nothing changes', () => {
    expect(applyAction(home(GOLF5), { type: 'selectCar', carId: GOLF5 }, cars)).toEqual(home(GOLF5))
    expect(applyAction(ROOT, { type: 'selectCar', carId: GOLF7 }, cars)).toEqual(ROOT)
  })

  it('switching back and forth never creates more than one car level', () => {
    const result = run(ROOT, [
      { type: 'selectCar', carId: GOLF5 },
      { type: 'selectCar', carId: GOLF7 },
      { type: 'selectCar', carId: GOLF5 },
      { type: 'selectCar', carId: TEST },
      { type: 'selectCar', carId: GOLF5 },
    ])
    expect(result).toEqual(home(GOLF5))
    expect(entriesOf(result)).toHaveLength(2)
  })

  it('closes an open form and keeps the page below it', () => {
    const onLog = form('/entry/1', page('/log'))
    expect(applyAction(onLog, { type: 'selectCar', carId: GOLF5 }, cars)).toEqual(
      page('/log', GOLF5),
    )
  })
})

describe('subpages', () => {
  it('opens a new level 3 from the home page', () => {
    expect(applyAction(ROOT, { type: 'openPage', path: '/graph' }, cars)).toEqual(page('/graph'))
    expect(applyAction(home(GOLF5), { type: 'openPage', path: '/cars' }, cars)).toEqual(
      page('/cars', GOLF5),
    )
  })

  it('replaces the open subpage when opened from a subpage', () => {
    const result = applyAction(page('/graph', GOLF5), { type: 'openPage', path: '/cars' }, cars)
    expect(result).toEqual(page('/cars', GOLF5))
    expect(entriesOf(result)).toHaveLength(3)
  })

  it('closes an open form', () => {
    const onHome = form('/entry/new', home(GOLF5))
    expect(applyAction(onHome, { type: 'openPage', path: '/log' }, cars)).toEqual(
      page('/log', GOLF5),
    )
  })

  it('leaving returns to the home page with the car active before', () => {
    expect(applyAction(page('/graph'), { type: 'leavePage' }, cars)).toEqual(ROOT)
    expect(applyAction(page('/graph', GOLF5), { type: 'leavePage' }, cars)).toEqual(home(GOLF5))
  })

  it('the overview leaves the page and the form on it', () => {
    const onLog = form('/entry/1', page('/log', GOLF5))
    expect(applyAction(onLog, { type: 'leavePage' }, cars)).toEqual(home(GOLF5))
  })
})

describe('entry form', () => {
  it('lies on the page it was opened from', () => {
    for (const below of [ROOT, home(GOLF5), page('/log'), page('/prices?view=map', GOLF5)]) {
      const open = applyAction(below, { type: 'openForm', path: '/entry/new' }, cars)
      expect(open).toEqual(form('/entry/new', below))
      expect(entriesOf(open)).toHaveLength(entriesOf(below).length + 1)
      // Back and saving both lead to where it was opened.
      expect(applyAction(open, { type: 'back' }, cars)).toEqual(below)
      expect(applyAction(open, { type: 'leaveForm' }, cars)).toEqual(below)
    }
  })

  it('replaces an open form instead of stacking a second one', () => {
    const open = form('/entry/1', page('/log'))
    expect(applyAction(open, { type: 'openForm', path: '/entry/new' }, cars)).toEqual(
      form('/entry/new', page('/log')),
    )
  })

  it('saving leaves the form exactly like back', () => {
    const open = form('/entry/new', page('/log', GOLF5))
    expect(applyAction(open, { type: 'leaveForm', carId: GOLF5 }, cars)).toEqual(
      applyAction(open, { type: 'back' }, cars),
    )
  })

  it('saving with another car applies the car table after leaving', () => {
    const save = (stack: HistoryStack, carId: string) =>
      applyAction(stack, { type: 'leaveForm', carId }, cars)
    // default active, other car chosen in the form: level 2 is created
    expect(save(form('/entry/new'), GOLF5)).toEqual(home(GOLF5))
    // the page below stays open and shows the chosen car
    expect(save(form('/entry/new', page('/log')), GOLF5)).toEqual(page('/log', GOLF5))
    // other car active, third car chosen: level 2 replaced
    expect(save(form('/entry/new', home(GOLF5)), TEST)).toEqual(home(TEST))
    // other car active, default chosen: level 2 removed
    expect(save(form('/entry/new', home(GOLF5)), GOLF7)).toEqual(ROOT)
    // same car as active: nothing beyond leaving
    expect(save(form('/entry/1', home(GOLF5)), GOLF5)).toEqual(home(GOLF5))
  })

  it('is told apart from the pages by its path', () => {
    expect(['/entry/new', '/entry/new?station=4189', '/entry/abc'].every(isFormPath)).toBe(true)
    expect(['/', '/log', '/prices?view=map', '/einstellungen'].some(isFormPath)).toBe(false)
  })
})

describe('back', () => {
  it('closes only the form when one is open', () => {
    expect(applyAction(form('/entry/new'), { type: 'back' }, cars)).toEqual(ROOT)
    expect(applyAction(form('/entry/1', page('/log', GOLF5)), { type: 'back' }, cars)).toEqual(
      page('/log', GOLF5),
    )
  })

  it('leaves a subpage to the home page with the car active before', () => {
    expect(applyAction(page('/cars', GOLF5), { type: 'back' }, cars)).toEqual(home(GOLF5))
    expect(applyAction(page('/cars'), { type: 'back' }, cars)).toEqual(ROOT)
  })

  it('switches from another car to the default car', () => {
    expect(applyAction(home(GOLF5), { type: 'back' }, cars)).toEqual(ROOT)
  })

  it('leaves the stack alone on level 1 (the app closes)', () => {
    expect(applyAction(ROOT, { type: 'back' }, cars)).toEqual(ROOT)
  })
})

describe('self-correction', () => {
  it('removes level 2 immediately when its car becomes the default on the home page', () => {
    const nowDefault: CarContext = { ...cars, defaultCarId: GOLF5 }
    expect(applyAction(home(GOLF5), { type: 'defaultCarChanged' }, nowDefault)).toEqual(ROOT)
    expect(normalize(home(GOLF5), nowDefault)).toEqual(ROOT)
  })

  it('removes level 2 immediately when its car is deleted on the home page', () => {
    expect(applyAction(home(TEST), { type: 'carDeleted', carId: TEST }, cars)).toEqual(ROOT)
    const without: CarContext = { ...cars, carIds: [GOLF5, GOLF7] }
    expect(normalize(home(TEST), without)).toEqual(ROOT)
  })

  it('keeps a valid level 2', () => {
    expect(applyAction(home(GOLF5), { type: 'defaultCarChanged' }, cars)).toEqual(home(GOLF5))
    expect(applyAction(home(GOLF5), { type: 'carDeleted', carId: TEST }, cars)).toEqual(home(GOLF5))
  })

  it('waits while a subpage is open and corrects on return (default changed)', () => {
    const nowDefault: CarContext = { ...cars, defaultCarId: GOLF5 }
    const onCars = applyAction(page('/cars', GOLF5), { type: 'defaultCarChanged' }, nowDefault)
    expect(onCars).toEqual(page('/cars', GOLF5))
    expect(applyAction(onCars, { type: 'leavePage' }, nowDefault)).toEqual(ROOT)
    expect(applyAction(onCars, { type: 'back' }, nowDefault)).toEqual(ROOT)
  })

  it('waits while a subpage is open and corrects on return (car deleted)', () => {
    const without: CarContext = { ...cars, carIds: [GOLF5, GOLF7] }
    const onCars = applyAction(page('/cars', TEST), { type: 'carDeleted', carId: TEST }, cars)
    expect(onCars).toEqual(page('/cars', TEST))
    expect(applyAction(onCars, { type: 'leavePage' }, without)).toEqual(ROOT)
    expect(applyAction(onCars, { type: 'back' }, without)).toEqual(ROOT)
  })

  it('a later default change can make level 2 valid again before returning', () => {
    const onCars = page('/cars', GOLF5)
    const golf5Default: CarContext = { ...cars, defaultCarId: GOLF5 }
    const afterFirst = applyAction(onCars, { type: 'defaultCarChanged' }, golf5Default)
    const afterSecond = applyAction(afterFirst, { type: 'defaultCarChanged' }, cars)
    expect(applyAction(afterSecond, { type: 'leavePage' }, cars)).toEqual(home(GOLF5))
  })

  it('waits while the form is open on the home page and corrects when it closes', () => {
    const open = form('/entry/new', home(TEST))
    const without: CarContext = { ...cars, carIds: [GOLF5, GOLF7] }
    expect(applyAction(open, { type: 'carDeleted', carId: TEST }, cars)).toEqual(open)
    expect(applyAction(open, { type: 'leaveForm' }, without)).toEqual(ROOT)
    expect(applyAction(open, { type: 'back' }, without)).toEqual(ROOT)
  })

  it('never leaves a home entry whose back press would have no visible effect', () => {
    const nowDefault: CarContext = { ...cars, defaultCarId: GOLF5 }
    for (const stack of [home(GOLF5), page('/graph', GOLF5)]) {
      const result = applyAction(stack, { type: 'leavePage' }, nowDefault)
      expect(result.car).toBeNull()
    }
  })
})

describe('special cases', () => {
  it('cold start begins on / with the default car', () => {
    expect(stackFromUrl('/', null)).toEqual(ROOT)
    expect(planTransition([loneEntry('/', null)], entriesOf(ROOT))).toEqual({
      pop: 0,
      replace: null,
      push: [],
    })
  })

  it('a deep link to a subpage is rebuilt as if opened from /', () => {
    const target = normalize(stackFromUrl('/graph', null), cars)
    const plan = planTransition([loneEntry('/graph', null)], entriesOf(target))
    expect(plan.pop).toBe(0)
    expect(plan.replace).toMatchObject({ path: '/', car: null })
    expect(plan.push.map((entry) => entry.path)).toEqual(['/graph'])
  })

  it('a deep link to /?car=<id> is rebuilt as if the car had been chosen from /', () => {
    const target = normalize(stackFromUrl('/', GOLF5), cars)
    const plan = planTransition([loneEntry('/', GOLF5)], entriesOf(target))
    expect(plan.pop).toBe(0)
    expect(plan.replace).toMatchObject({ path: '/', car: null })
    expect(plan.push).toHaveLength(1)
    expect(plan.push[0]).toMatchObject({ path: '/', car: GOLF5 })
  })

  it('a deep link to /?car=<default> or to an unknown car collapses to /', () => {
    for (const car of [GOLF7, 'unknown']) {
      const target = normalize(stackFromUrl('/', car), cars)
      expect(target).toEqual(ROOT)
      const plan = planTransition([loneEntry('/', car)], entriesOf(target))
      expect(plan).toMatchObject({ pop: 0, push: [] })
      expect(plan.replace).toMatchObject({ path: '/', car: null })
    }
  })

  it('a reload keeps the stack stored with the entry', () => {
    // The composable reads `history.state.sv`; the entry list carries exactly
    // the stack each entry must store.
    const entries = entriesOf(form('/entry/1', page('/graph', GOLF5)))
    expect(entries.map((entry) => entry.stack)).toEqual([
      ROOT,
      home(GOLF5),
      page('/graph', GOLF5),
      form('/entry/1', page('/graph', GOLF5)),
    ])
  })
})

describe('transition plan', () => {
  it('pushes when the target extends the current stack', () => {
    const plan = planTransition(entriesOf(ROOT), entriesOf(page('/graph')))
    expect(plan).toMatchObject({ pop: 0, replace: null })
    expect(plan.push.map((entry) => entry.path)).toEqual(['/graph'])
  })

  it('pops when the target is a prefix of the current stack', () => {
    const plan = planTransition(entriesOf(form('/entry/1', page('/cars', GOLF5))), entriesOf(ROOT))
    expect(plan).toEqual({ pop: 3, replace: null, push: [] })
  })

  it('replaces the top entry when one entry is swapped for another', () => {
    const plan = planTransition(entriesOf(home(GOLF5)), entriesOf(home(TEST)))
    expect(plan.pop).toBe(0)
    expect(plan.replace).toMatchObject({ path: '/', car: TEST })
    expect(plan.push).toEqual([])
  })

  it('pops the surplus and replaces when the target branches off deeper', () => {
    const plan = planTransition(
      entriesOf(form('/entry/new', page('/log', GOLF5))),
      entriesOf(home(TEST)),
    )
    // Four entries, one in common: two go back, the third is replaced.
    expect(plan.pop).toBe(2)
    expect(plan.replace).toMatchObject({ path: '/', car: TEST })
    expect(plan.push).toEqual([])
  })

  it('does nothing for identical stacks', () => {
    expect(planTransition(entriesOf(home(GOLF5)), entriesOf(home(GOLF5)))).toEqual({
      pop: 0,
      replace: null,
      push: [],
    })
  })
})

describe('acceptance scenarios (docs/bugs/02, "Abnahme")', () => {
  it('1: pages and forms never pile up', () => {
    const result = run(ROOT, [
      { type: 'openPage', path: '/graph' },
      { type: 'leavePage' },
      { type: 'openForm', path: '/entry/1' },
      { type: 'leaveForm', carId: GOLF7 },
      { type: 'openPage', path: '/cars' },
    ])
    expect(result).toEqual(page('/cars'))
    expect(applyAction(result, { type: 'back' }, cars)).toEqual(ROOT)
  })

  it('2: other car, back, app closes', () => {
    const golf5 = run(ROOT, [{ type: 'selectCar', carId: GOLF5 }])
    expect(golf5).toEqual(home(GOLF5))
    expect(applyAction(golf5, { type: 'back' }, cars)).toEqual(ROOT)
  })

  it('3: other car, subpage, back twice', () => {
    const graph = run(ROOT, [
      { type: 'selectCar', carId: GOLF5 },
      { type: 'openPage', path: '/graph' },
    ])
    const afterOne = applyAction(graph, { type: 'back' }, cars)
    expect(afterOne).toEqual(home(GOLF5))
    expect(applyAction(afterOne, { type: 'back' }, cars)).toEqual(ROOT)
  })

  it('4: back to the default car via the drawer leaves no intermediate step', () => {
    expect(
      run(ROOT, [
        { type: 'selectCar', carId: GOLF5 },
        { type: 'selectCar', carId: GOLF7 },
      ]),
    ).toEqual(ROOT)
  })

  it('5: switching back and forth ends with one car level', () => {
    const result = run(ROOT, [
      { type: 'selectCar', carId: GOLF5 },
      { type: 'selectCar', carId: GOLF7 },
      { type: 'selectCar', carId: GOLF5 },
    ])
    expect(result).toEqual(home(GOLF5))
    expect(applyAction(result, { type: 'back' }, cars)).toEqual(ROOT)
  })

  it('6: a third car replaces the second; back goes to the default car', () => {
    const result = run(ROOT, [
      { type: 'selectCar', carId: GOLF5 },
      { type: 'selectCar', carId: TEST },
    ])
    expect(applyAction(result, { type: 'back' }, cars)).toEqual(ROOT)
  })

  it('7: saving an entry for another car activates it with one level', () => {
    const result = run(ROOT, [
      { type: 'openForm', path: '/entry/new' },
      { type: 'leaveForm', carId: GOLF5 },
    ])
    expect(result).toEqual(home(GOLF5))
    expect(applyAction(result, { type: 'back' }, cars)).toEqual(ROOT)
  })

  it('15: editing from the log leads back to the log, then to the overview', () => {
    const edited = run(ROOT, [
      { type: 'openPage', path: '/log' },
      { type: 'openForm', path: '/entry/1' },
      { type: 'leaveForm', carId: GOLF7 },
    ])
    expect(edited).toEqual(page('/log'))
    expect(applyAction(edited, { type: 'back' }, cars)).toEqual(ROOT)
  })

  it('8: making the active car the default removes its level on return', () => {
    const onCars = run(ROOT, [
      { type: 'selectCar', carId: GOLF5 },
      { type: 'openPage', path: '/cars' },
    ])
    const golf5Default: CarContext = { ...cars, defaultCarId: GOLF5 }
    const changed = applyAction(onCars, { type: 'defaultCarChanged' }, golf5Default)
    expect(applyAction(changed, { type: 'back' }, golf5Default)).toEqual(ROOT)
  })

  it('9: deleting the active car removes its level on return', () => {
    const onCars = run(ROOT, [
      { type: 'selectCar', carId: TEST },
      { type: 'openPage', path: '/cars' },
    ])
    const deleted = applyAction(onCars, { type: 'carDeleted', carId: TEST }, cars)
    const without: CarContext = { ...cars, carIds: [GOLF5, GOLF7] }
    expect(applyAction(deleted, { type: 'back' }, without)).toEqual(ROOT)
  })
})

describe('SPEC-v2 9.0: subpages with query', () => {
  it('a subpage and a form carry their query into the history entry', () => {
    const stack = run(ROOT, [
      { type: 'openPage', path: '/prices?view=map' },
      { type: 'openForm', path: '/entry/new?station=4189' },
    ])
    expect(entriesOf(stack).map((entry) => entry.path)).toEqual([
      '/',
      '/prices?view=map',
      '/entry/new?station=4189',
    ])
  })

  it('"Liste | Karte" replaces the subpage entry instead of adding one', () => {
    const list = page('/prices')
    const map = applyAction(list, { type: 'openPage', path: '/prices?view=map' }, cars)
    expect(map).toEqual(page('/prices?view=map'))
    expect(planTransition(entriesOf(list), entriesOf(map))).toEqual({
      pop: 0,
      replace: entriesOf(map)[1],
      push: [],
    })
    const back = applyAction(map, { type: 'openPage', path: '/prices' }, cars)
    expect(planTransition(entriesOf(map), entriesOf(back)).push).toEqual([])
  })

  it('back from the map view leads to the home page, not to the list view', () => {
    const map = run(ROOT, [
      { type: 'openPage', path: '/prices' },
      { type: 'openPage', path: '/prices?view=map' },
    ])
    expect(applyAction(map, { type: 'back' }, cars)).toEqual(ROOT)
  })

  it('a deep link with query is a subpage without level 2 below it', () => {
    expect(stackFromUrl('/prices?view=map', null)).toEqual(page('/prices?view=map'))
    expect(loneEntry('/prices?view=map', null).path).toBe('/prices?view=map')
    expect(stackFromUrl('/entry/new?station=4189', null)).toEqual(form('/entry/new?station=4189'))
  })

  it('switching subpages from the sidebar replaces the subpage', () => {
    const stats = run(ROOT, [
      { type: 'openPage', path: '/prices?view=map' },
      { type: 'openPage', path: '/stats' },
    ])
    expect(entriesOf(stats).map((entry) => entry.path)).toEqual(['/', '/stats'])
  })

  it('changing the car keeps an open subpage open', () => {
    expect(applyAction(page('/log'), { type: 'selectCar', carId: GOLF5 }, cars)).toEqual(
      page('/log', GOLF5),
    )
  })
})

describe('SPEC-v2 9.0: archived cars', () => {
  // Golf 5 archived: no longer the default candidate, still a car.
  const withArchived: CarContext = { defaultCarId: GOLF7, carIds: [GOLF5, GOLF7] }

  it('tapping an archived car in /cars selects it and opens its log in one step', () => {
    const start = page('/cars')
    const target = applyActions(
      start,
      [
        { type: 'selectCar', carId: GOLF5 },
        { type: 'openPage', path: '/log' },
      ],
      withArchived,
    )
    expect(target).toEqual(page('/log', GOLF5))
    expect(planTransition(entriesOf(start), entriesOf(target))).toEqual({
      pop: 0,
      replace: entriesOf(target)[1],
      push: [entriesOf(target)[2]],
    })
  })

  it('back from the archived log shows the archived car overview, then the default', () => {
    const log = page('/log', GOLF5)
    const overview = applyAction(log, { type: 'back' }, withArchived)
    expect(overview).toEqual(home(GOLF5))
    expect(applyAction(overview, { type: 'back' }, withArchived)).toEqual(ROOT)
  })
})

describe('splitLocation / joinLocation', () => {
  it('splits path and query', () => {
    expect(splitLocation('/prices?view=map')).toEqual({ path: '/prices', query: { view: 'map' } })
    expect(splitLocation('/entry/new?station=4189')).toEqual({
      path: '/entry/new',
      query: { station: '4189' },
    })
    expect(splitLocation('/stats')).toEqual({ path: '/stats', query: {} })
  })

  it('joins them back', () => {
    expect(joinLocation('/prices', { view: 'map' })).toBe('/prices?view=map')
    expect(joinLocation('/stats', {})).toBe('/stats')
  })
})
