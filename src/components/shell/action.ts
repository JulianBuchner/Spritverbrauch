import type { IconName } from '@/components/ui/icons'
import type { MessageKey } from '@/i18n'

/** Something to start: opens a page (`to`) or does it on the spot, like opening a sheet (`run`). */
export type ActionEntry = { label: MessageKey; icon: IconName } & (
  { to: string } | { run: () => void }
)
