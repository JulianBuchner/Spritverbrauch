/**
 * Export and import of all data as a file. The state is shared, because the settings and the empty
 * overview start the import and ImportSheets.vue shows it.
 */
import { shallowReactive } from 'vue'
import { exportBackup } from '@/domain/exporter'
import { todayLocalDate } from '@/domain/format'
import { importBackup, ImportError, type ImportResult } from '@/domain/importer'
import { t, tn } from '@/i18n'
import { openCarPage } from '@/navigation/appHistory'
import { useAppStore } from '@/stores/app'
import { useUiStore } from '@/stores/ui'

const state = shallowReactive({
  /** Read and valid, waits for the confirmation: nothing is replaced before. */
  pending: null as ImportResult | null,
  /** Why a file cannot be imported. A function, so that it follows the language. */
  error: null as (() => string) | null,
})

/** Must be called from a click: the share sheet of Android needs one. */
async function startExport(): Promise<void> {
  const store = useAppStore()
  const json = JSON.stringify(exportBackup(store.database), null, 2)
  const file = new File([json], `spritverbrauch-backup-${todayLocalDate()}.json`, {
    type: 'application/json',
  })
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      // Closing the share sheet is a cancel, not an export.
      if (error instanceof DOMException && error.name === 'AbortError') return
      downloadFile(file)
    }
  } else {
    downloadFile(file)
  }
  store.markExported(new Date().toISOString())
}

function downloadFile(file: File): void {
  const url = URL.createObjectURL(file)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = file.name
  // Firefox only starts the download for an anchor attached to the document.
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // Only after the download has had time to start.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function startImport(): void {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.addEventListener('change', () => {
    const file = input.files?.[0]
    if (file) void readFile(file)
  })
  input.click()
}

async function readFile(file: File): Promise<void> {
  let raw: unknown
  try {
    raw = JSON.parse(await file.text())
  } catch {
    state.error = () => t('importError.unreadable')
    return
  }
  try {
    state.pending = importBackup(raw)
  } catch (error) {
    state.error = () =>
      error instanceof ImportError
        ? t(`importError.${error.code}`, { number: error.number ?? '' })
        : t('error.unknown')
  }
}

function confirmImport(): void {
  if (!state.pending) return
  const store = useAppStore()
  const { database, stats } = state.pending
  store.replaceDatabase(database)
  state.pending = null
  const texts = [t('import.done', { entries: tn('log.entries', stats.entries) })]
  if (stats.excluded) texts.push(tn('import.excluded', stats.excluded))
  useUiStore().toast(texts.join('. '), {
    kind: 'success',
    timeoutMs: 8000,
    action: {
      label: t('import.view'),
      onClick: () => {
        if (store.defaultCarId) void openCarPage(store.defaultCarId, '/log')
      },
    },
  })
}

export function useBackup() {
  return { state, startExport, startImport, confirmImport }
}
