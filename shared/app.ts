/**
 * Identity of this app. Also only of this app: the mark (src/mark.ts), the standard accent
 * (src/styles/accent.css), the texts (src/i18n/de.ts, en.ts), the pages (src/routes.ts, src/nav.ts).
 *
 * The backend never imports this folder: the deploy ships only `server/`.
 */
export const APP = {
  /** Name in the sidebar, the header and the browser tab. */
  name: 'Spritverbrauch',
  /** Technical name: log lines, `GET /health`, database file. */
  slug: 'spritverbrauch',
  /** Prefix of all localStorage keys; the apps share one origin behind the hub. */
  storagePrefix: 'spritverbrauch.',
  /** Port of the API without PORT in the environment: the production port. */
  port: 3200,
  /** Hub group that may use the app. */
  group: 'admin',
} as const

/**
 * What can go wrong in this app besides the codes in ./base.ts. Each one needs its sentence in both
 * languages: `error.<code>` for the whole request, `fieldError.<code>` for one field.
 */
export const APP_ERRORS = [
  /** The live query near a place: at most one every 10 s (SPEC-v2 8.4). */
  'too_many_requests',
  /** E-Control does not answer. */
  'upstream',
] as const
export const APP_FIELD_ERRORS = ['whole_number', 'number', 'latitude', 'longitude'] as const
