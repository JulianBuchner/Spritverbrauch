// Pure navigation rules from docs/bugs/02-zurueck-navigation.md, section
// "Soll-Verhalten". No Vue, no router: the input is the current history stack,
// an action, and the car context; the output is the target stack.
// appHistory.ts maps the result onto vue-router. Sheets and the drawer own
// entries on top of these (src/router/overlays.ts).

/**
 * The app's history as a stack of at most four levels. Level 1 (`/` with the
 * default car) always exists and is implicit.
 */
export interface HistoryStack {
  /** Level 2: id of the car shown on `/?car=<id>`, or null if absent. */
  car: string | null
  /**
   * Level 3: location of the open subpage, path plus query
   * (`/prices?view=map`), or null if none is open.
   */
  page: string | null
  /**
   * Level 4: location of the open entry form (`/entry/new?station=4189`), or
   * null if none is open. It lies on the page it was opened from.
   */
  form: string | null
}

/** What the rules need to know about the cars. */
export interface CarContext {
  /** Result of the start-up selection rule; null without any car. */
  defaultCarId: string | null
  /** Ids of the cars that exist right now. */
  carIds: readonly string[]
}

export type HistoryAction =
  /** A car was chosen (sidebar, list of cars). An open form closes. */
  | { type: 'selectCar'; carId: string }
  /** A subpage is opened; replaces an open subpage, an open form closes. */
  | { type: 'openPage'; path: string }
  /** The overview is chosen: subpage and form are left. */
  | { type: 'leavePage' }
  /** The entry form is opened on top of what is there; replaces an open form. */
  | { type: 'openForm'; path: string }
  /**
   * The form is left (back arrow, save) for the page below it. `carId` is the
   * car chosen in the form; it is applied like a car selection after leaving.
   */
  | { type: 'leaveForm'; carId?: string }
  /** Back: removes the top entry. */
  | { type: 'back' }
  /** The default car changed (set for a car, or by deletion). */
  | { type: 'defaultCarChanged' }
  /** A car was deleted. */
  | { type: 'carDeleted'; carId: string }

export const ROOT: HistoryStack = Object.freeze({ car: null, page: null, form: null })

export function sameStack(a: HistoryStack, b: HistoryStack): boolean {
  return a.car === b.car && a.page === b.page && a.form === b.form
}

/** The entry form for a new or an existing entry; every other path is a page. */
export function isFormPath(location: string): boolean {
  return location.startsWith('/entry/')
}

function isValidLevelTwoCar(carId: string | null, cars: CarContext): carId is string {
  return carId !== null && carId !== cars.defaultCarId && cars.carIds.includes(carId)
}

/**
 * Self-correction: a level 2 that points to the default car or to a deleted
 * car is removed as soon as a home entry is on top. While a subpage or the
 * form is open the correction waits (the entry below cannot be removed
 * without leaving what is on top).
 */
export function normalize(stack: HistoryStack, cars: CarContext): HistoryStack {
  if (stack.page !== null || stack.form !== null) return stack
  if (stack.car === null || isValidLevelTwoCar(stack.car, cars)) return stack
  return { ...stack, car: null }
}

// Table "Fahrzeug wählen": the default car means no level 2, any other car
// means exactly one level 2 with that car. Choosing the active car again
// therefore changes nothing.
function withCar(stack: HistoryStack, carId: string, cars: CarContext): HistoryStack {
  return { ...stack, car: carId === cars.defaultCarId ? null : carId }
}

function popTop(stack: HistoryStack): HistoryStack {
  if (stack.form !== null) return { ...stack, form: null }
  if (stack.page !== null) return { ...stack, page: null }
  if (stack.car !== null) return { ...stack, car: null }
  // Level 1: back closes the app; the stack itself does not change.
  return stack
}

export function applyAction(
  stack: HistoryStack,
  action: HistoryAction,
  cars: CarContext,
): HistoryStack {
  switch (action.type) {
    case 'selectCar':
      return normalize(withCar({ ...stack, form: null }, action.carId, cars), cars)
    case 'openPage':
      return { car: stack.car, page: action.path, form: null }
    case 'leavePage':
      return normalize({ car: stack.car, page: null, form: null }, cars)
    case 'openForm':
      return { ...stack, form: action.path }
    case 'leaveForm': {
      const below: HistoryStack = { ...stack, form: null }
      return normalize(
        action.carId === undefined ? below : withCar(below, action.carId, cars),
        cars,
      )
    }
    case 'back':
      return normalize(popTop(stack), cars)
    case 'defaultCarChanged':
      return normalize(stack, cars)
    case 'carDeleted':
      return normalize(stack, {
        ...cars,
        carIds: cars.carIds.filter((id) => id !== action.carId),
      })
  }
}

/** Applies several actions as one step (one history transition). */
export function applyActions(
  stack: HistoryStack,
  actions: readonly HistoryAction[],
  cars: CarContext,
): HistoryStack {
  return actions.reduce((current, action) => applyAction(current, action, cars), stack)
}

/** One physical browser history entry. */
export interface HistoryEntry {
  /** Route path, with its query on a subpage or form, e.g. `/` or `/prices?view=map`. */
  path: string
  /** `car` query parameter, only on the level 2 entry. */
  car: string | null
  /** The stack as seen from this entry; stored in `history.state`. */
  stack: HistoryStack
}

export function sameEntry(a: HistoryEntry, b: HistoryEntry): boolean {
  return a.path === b.path && a.car === b.car
}

/** The browser history entries a stack consists of, bottom first. */
export function entriesOf(stack: HistoryStack): HistoryEntry[] {
  const { car, page, form } = stack
  const entries: HistoryEntry[] = [{ path: '/', car: null, stack: ROOT }]
  if (car !== null) entries.push({ path: '/', car, stack: { car, page: null, form: null } })
  if (page !== null) entries.push({ path: page, car: null, stack: { car, page, form: null } })
  if (form !== null) entries.push({ path: form, car: null, stack })
  return entries
}

/**
 * The browser operations that turn `current` into `target`, in this order:
 * go back `pop` entries, replace the then-current entry with `replace`, then
 * push `push`. Replacing instead of pop-then-push keeps the visible page from
 * flickering.
 */
export interface TransitionPlan {
  pop: number
  replace: HistoryEntry | null
  push: HistoryEntry[]
}

export function planTransition(current: HistoryEntry[], target: HistoryEntry[]): TransitionPlan {
  let common = 0
  while (
    common < current.length &&
    common < target.length &&
    sameEntry(current[common], target[common])
  ) {
    common++
  }
  const pops = current.length - common
  const pushes = target.slice(common)
  if (pops === 0 || pushes.length === 0) {
    return { pop: pops, replace: null, push: pushes }
  }
  return { pop: pops - 1, replace: pushes[0], push: pushes.slice(1) }
}

/**
 * The stack a bare URL stands for (`history.state` carries nothing): the home
 * with or without `car`, or a subpage or form directly on the home. `path` is
 * the path plus query.
 */
export function stackFromUrl(path: string, car: string | null): HistoryStack {
  if (path === '/') return { car, page: null, form: null }
  return isFormPath(path)
    ? { car: null, page: null, form: path }
    : { car: null, page: path, form: null }
}

/** The single physical entry a deep link or cold start lands on. */
export function loneEntry(path: string, car: string | null): HistoryEntry {
  return { path, car: path === '/' ? car : null, stack: stackFromUrl(path, car) }
}

/** Splits a location into the route path and its query parameters. */
export function splitLocation(location: string): { path: string; query: Record<string, string> } {
  const index = location.indexOf('?')
  if (index === -1) return { path: location, query: {} }
  const query: Record<string, string> = {}
  for (const [key, value] of new URLSearchParams(location.slice(index + 1))) query[key] = value
  return { path: location.slice(0, index), query }
}

/** The location for a route path and query (the inverse of splitLocation). */
export function joinLocation(path: string, query: Record<string, string>): string {
  const search = new URLSearchParams(query).toString()
  return search === '' ? path : `${path}?${search}`
}
