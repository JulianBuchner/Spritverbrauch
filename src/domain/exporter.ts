// Writes the app's own backup format (SPEC.md section 6.1). Theme and accent colour are no data of
// this app any more, so an old document leaves them behind here.
import type { Database } from './types'

export function exportBackup(db: Database): Database {
  const { themeMode: _themeMode, accentColor: _accentColor, ...settings } = db.settings
  return { ...db, settings, exportedAt: new Date().toISOString() }
}
