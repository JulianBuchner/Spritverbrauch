// The current instant and local date as refs, updated every minute, so
// "seit", the noon hint and date labels roll over while a page stays open.
import { onScopeDispose, ref } from 'vue'
import { todayLocalDate } from '../domain/format'

export function useNow() {
  const now = ref(Date.now())
  const timer = window.setInterval(() => {
    now.value = Date.now()
  }, 60_000)
  onScopeDispose(() => window.clearInterval(timer))
  return now
}

export function useToday() {
  const today = ref(todayLocalDate())
  const timer = window.setInterval(() => {
    today.value = todayLocalDate()
  }, 60_000)
  onScopeDispose(() => window.clearInterval(timer))
  return today
}
