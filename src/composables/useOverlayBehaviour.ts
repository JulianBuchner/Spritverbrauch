// Shared behaviour of dialogs, sheets and the drawer: Escape closes, the page
// behind does not scroll, focus moves into the overlay and back afterwards.
import { nextTick, onBeforeUnmount, watch } from 'vue'
import type { Ref } from 'vue'

let scrollLocks = 0

function lockScroll(): void {
  scrollLocks++
  document.documentElement.style.overflow = 'hidden'
}

function unlockScroll(): void {
  scrollLocks = Math.max(0, scrollLocks - 1)
  if (scrollLocks === 0) document.documentElement.style.overflow = ''
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function useOverlayBehaviour(
  open: Ref<boolean>,
  panel: Ref<HTMLElement | null>,
  close: () => void,
): void {
  let returnFocus: HTMLElement | null = null
  let locked = false

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      close()
    }
  }

  async function activate() {
    returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    lockScroll()
    locked = true
    document.addEventListener('keydown', onKeydown)
    await nextTick()
    const target =
      panel.value?.querySelector<HTMLElement>('[autofocus]') ??
      panel.value?.querySelector<HTMLElement>(FOCUSABLE) ??
      panel.value
    target?.focus({ preventScroll: true })
  }

  function deactivate() {
    document.removeEventListener('keydown', onKeydown)
    if (locked) unlockScroll()
    locked = false
    returnFocus?.focus({ preventScroll: true })
    returnFocus = null
  }

  watch(
    open,
    (isOpen) => {
      if (isOpen) void activate()
      else if (locked) deactivate()
    },
    { immediate: true },
  )
  onBeforeUnmount(() => {
    if (locked) deactivate()
  })
}
