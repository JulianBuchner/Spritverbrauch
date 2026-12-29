/**
 * What the round button does on this page instead of the main action of the app, as long as the page
 * is there. Null = no round button, e.g. while a bar at the bottom needs its place.
 *
 *   usePageAction(() => (selecting.value ? null : undefined))
 *
 * For a page with something of its own to add there is PageAction.vue, which brings the button for a
 * computer along.
 */
import { onBeforeUnmount, watch } from 'vue'
import type { ActionEntry } from '@/components/shell/action'
import { useUiStore } from '@/stores/ui'

export function usePageAction(getter: () => ActionEntry | null | undefined): void {
  const ui = useUiStore()
  watch(getter, (action) => (ui.pageAction = action), { immediate: true })
  onBeforeUnmount(() => (ui.pageAction = undefined))
}
