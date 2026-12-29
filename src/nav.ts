/** Navigation of this app: pages in the sidebar and the drawer, the main action and the choice of the car. */
import type { ActionEntry } from '@/components/shell/action'
import type { NavEntry } from '@/frames/sidebar/navEntry'
import { t, tn } from '@/i18n'
import { selectCar } from '@/navigation/appHistory'
import { useAppStore } from '@/stores/app'
import { useUiStore } from '@/stores/ui'

export const PAGES: NavEntry[] = [
  { label: 'nav.overview', icon: 'boxes', to: '/' },
  { label: 'nav.log', icon: 'list', to: '/log' },
  { label: 'nav.prices', icon: 'pin', to: '/prices' },
  { label: 'nav.stats', icon: 'chart', to: '/stats' },
  { label: 'nav.cars', icon: 'car', to: '/cars' },
]

/** Called once at the start; views/AppFrame.vue loads the data. */
export function loadCounts(): void {
  const store = useAppStore()
  const ui = useUiStore()
  ui.navNote = () => tn('nav.note', store.database.entries.length)
  ui.navSelect = {
    label: () => t('nav.car'),
    // An archived car only as long as it is the one on show (SPEC-v2 9.0).
    options: () =>
      store.carsByPosition
        .filter((car) => !car.archived || car.id === store.activeCarId)
        .map(({ id, name, archived }) => ({
          value: id,
          label: archived ? t('nav.archived', { name }) : name,
        })),
    value: () => store.activeCarId ?? '',
    select: (carId) => void selectCar(carId),
  }
}

/** Accent button at the top of the sidebar, round button on phones. */
export const MAIN_ACTION: ActionEntry | null = {
  label: 'entry.new',
  icon: 'plus',
  to: '/entry/new',
}
