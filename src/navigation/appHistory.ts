/**
 * Keeps the browser history as docs/bugs/02-zurueck-navigation.md wants it: overview, at most one other
 * car, one page, the entry form on top. The rules are in ./rules.ts.
 *
 * Every link and every `router.push` goes through them, because `router.push` is replaced here once
 * (`installAppHistory`, called by views/AppFrame.vue). So the frame and the pages use plain links. Every
 * entry stores its stack in `history.state.sv`, which survives a reload. Sheets and the drawer have entries
 * of their own on top (src/router/overlays.ts); they are closed before anything here runs.
 *
 * `router.replace` is not touched: it changes the filters in the address of the present page.
 */
import { computed, readonly, ref, watch } from 'vue'
import type { RouteLocationRaw, RouteLocationResolved } from 'vue-router'
import { leaveApp } from '@/composables/useUnsavedGuard'
import { router } from '@/router'
import { closeOverlays } from '@/router/overlays'
import { useAppStore } from '@/stores/app'
import {
  applyActions,
  entriesOf,
  isFormPath,
  joinLocation,
  loneEntry,
  normalize,
  planTransition,
  ROOT,
  sameStack,
  splitLocation,
  stackFromUrl,
  type CarContext,
  type HistoryAction,
  type HistoryEntry,
  type HistoryStack,
} from './rules'

const STATE_KEY = 'sv'
/** So that a navigation that never reports back cannot block the next ones; never expected. */
const NAVIGATION_TIMEOUT_MS = 2000

/** The stack of the entry the browser is on. */
const stack = ref<HistoryStack>(ROOT)
/**
 * The router's own way to push; it closes open sheets first. Set when installed: the router imports the
 * routes and so this file, there is none yet while it loads.
 */
let push: typeof router.push

type Place = Pick<RouteLocationResolved, 'path' | 'query'>

const queryOf = (route: Place, name: string): string | null => {
  const value = [route.query[name]].flat()[0]
  return value ? value : null
}

/** What a route stands for in the stack: `/` for the overview, otherwise path plus query. */
function locationOf(route: Place): string {
  if (route.path === '/') return '/'
  const query: Record<string, string> = {}
  for (const key of Object.keys(route.query)) {
    const value = queryOf(route, key)
    if (value !== null) query[key] = value
  }
  return joinLocation(route.path, query)
}

function storedStack(): HistoryStack | null {
  const stored = (window.history.state as Record<string, unknown> | null)?.[STATE_KEY]
  if (typeof stored !== 'object' || stored === null) return null
  const { car, page, form } = stored as Record<string, unknown>
  const isValid = (value: unknown) => value === null || typeof value === 'string'
  return [car, page, form].every(isValid) ? ({ car, page, form } as HistoryStack) : null
}

/** The stack with the address of now on top: a filter may have changed it since it was stored. */
function withAddress(stored: HistoryStack | null): HistoryStack {
  const route = router.currentRoute.value
  const location = locationOf(route)
  if (!stored) return stackFromUrl(location, queryOf(route, 'car'))
  if (stored.form !== null) return { ...stored, form: location }
  return stored.page !== null ? { ...stored, page: location } : stored
}

/** Only on an entry of a page: that of an open sheet does not know the stack. */
const readStack = () => withAddress(storedStack())

function carContext(): CarContext {
  const store = useAppStore()
  return {
    defaultCarId: store.defaultCarId,
    carIds: store.database.cars.map((car) => car.id),
  }
}

/** Resolves with the end of the next navigation: true = it happened, false = a form refused it. */
function nextNavigation(): Promise<boolean> {
  return new Promise((resolve) => {
    const finish = (done: boolean) => {
      clearTimeout(timer)
      off()
      resolve(done)
    }
    const timer = setTimeout(() => finish(false), NAVIGATION_TIMEOUT_MS)
    const off = router.afterEach((_to, _from, failure) => finish(!failure))
  })
}

const stateOf = (entry: HistoryEntry) => ({ [STATE_KEY]: { ...entry.stack } })

function rawLocation(entry: HistoryEntry): RouteLocationRaw {
  const { path, query } = splitLocation(entry.path)
  return { path, query: entry.car === null ? query : { ...query, car: entry.car } }
}

/** Entries below the last one are only written, so that no other page flashes up in between. */
async function transition(current: HistoryEntry[], target: HistoryEntry[]): Promise<void> {
  const plan = planTransition(current, target)
  if (plan.pop > 0) {
    const landed = nextNavigation()
    router.go(-plan.pop)
    if (!(await landed)) return
  }
  const steps = [
    ...(plan.replace ? [{ entry: plan.replace, replace: true }] : []),
    ...plan.push.map((entry) => ({ entry, replace: false })),
  ]
  const { history } = router.options
  for (const { entry, replace } of steps.slice(0, -1)) {
    const path = router.resolve(rawLocation(entry)).fullPath
    if (replace) history.replace(path, stateOf(entry))
    else history.push(path, stateOf(entry))
  }
  const last = steps.at(-1)
  if (!last) return
  // force: the page may be the same one, only on another car.
  const to = { ...(rawLocation(last.entry) as object), force: true, state: stateOf(last.entry) }
  await (last.replace ? router.replace(to as RouteLocationRaw) : push(to as RouteLocationRaw))
}

/** Actions run one after another; each looks at the history as it is when its turn comes. */
let queue: Promise<void> = Promise.resolve()

function dispatch(...actions: HistoryAction[]): Promise<void> {
  const run = queue.then(async () => {
    const current = withAddress(stack.value)
    const target = applyActions(current, actions, carContext())
    if (sameStack(current, target)) return
    await closeOverlays()
    await transition(entriesOf(current), entriesOf(target))
  })
  queue = run.catch(() => undefined)
  return run
}

/** Asks first when the form has unsaved input. */
const ask = (go: () => Promise<void>) =>
  new Promise<void>((resolve, reject) => leaveApp(() => void go().then(resolve, reject)))

/** The car the pages show: that of level 2, otherwise the default one. */
const activeCarId = computed<string | null>(() => {
  const { defaultCarId, carIds } = carContext()
  const { car } = stack.value
  return car !== null && carIds.includes(car) ? car : defaultCarId
})

export const selectCar = (carId: string) => ask(() => dispatch({ type: 'selectCar', carId }))

/** Selects a car and opens one of its pages in one step (archived cars, SPEC-v2 9.0). */
export const openCarPage = (carId: string, path: string) =>
  dispatch({ type: 'selectCar', carId }, { type: 'openPage', path })

/** After saving: back to where the form was opened, with the car that was chosen in it. */
export const leaveForm = (carId?: string) => dispatch({ type: 'leaveForm', carId })

function actionFor(to: RouteLocationRaw): HistoryAction[] {
  const route = router.resolve(to)
  const location = locationOf(route)
  const car = queryOf(route, 'car')
  if (location === '/') {
    return car
      ? [{ type: 'selectCar', carId: car }, { type: 'leavePage' }]
      : [{ type: 'leavePage' }]
  }
  return [{ type: isFormPath(location) ? 'openForm' : 'openPage', path: location }]
}

let installed: Promise<void> | null = null

/** Resolves once the data are there and the history is in shape; the pages wait for it. */
export function installAppHistory(loaded: Promise<unknown>): Promise<void> {
  installed ??= install(loaded)
  return installed
}

async function install(loaded: Promise<unknown>): Promise<void> {
  const store = useAppStore()
  push = router.push
  await Promise.all([router.isReady(), loaded])
  // After a reload with an open sheet the browser is still on the entry of the sheet.
  await closeOverlays()

  const route = router.currentRoute.value
  const location = locationOf(route)
  const car = queryOf(route, 'car')
  if (storedStack()) {
    const current = readStack()
    const target = normalize(current, carContext())
    if (!sameStack(current, target)) await transition(entriesOf(current), entriesOf(target))
  } else if (location !== '/' || car !== null) {
    // Opened directly, from a bookmark: as if one had come from the overview.
    const target = normalize(stackFromUrl(location, car), carContext())
    await transition([loneEntry(location, car)], entriesOf(target))
  }
  stack.value = readStack()

  router.push = ((to) => ask(() => dispatch(...actionFor(to)))) as typeof router.push

  router.afterEach((_to, _from, failure) => {
    if (failure) return
    stack.value = readStack()
    // Back onto a car that was deleted or became the default meanwhile.
    void dispatch({ type: 'defaultCarChanged' })
  })
  watch(activeCarId, (carId) => store.setActiveCar(carId), { immediate: true })
  watch(
    () => store.defaultCarId,
    () => void dispatch({ type: 'defaultCarChanged' }),
  )
  watch(
    () => store.database.cars.map((c) => c.id),
    (ids, before) => {
      for (const carId of before.filter((id) => !ids.includes(id))) {
        void dispatch({ type: 'carDeleted', carId })
      }
    },
  )
}

/** For tests in the browser: what the rules think the history looks like. */
export const appHistoryStack = readonly(stack)
