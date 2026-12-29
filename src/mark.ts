import type { IconNode } from './components/ui/icons'

/**
 * The mark of this app, a petrol pump, drawn once and used in the app and in the browser tab. 24 px
 * grid, 2 px line, like the icons (src/components/ui/icons.ts). After a change run `npm run favicon`
 * and `npm run icons` (the pictures of the installed app).
 */
export const APP_MARK: IconNode[] = [
  { tag: 'path', attrs: { d: 'M4.5 20.5V5.5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15M3 20.5h13' } },
  { tag: 'path', attrs: { d: 'M4.5 10.5h10' } },
  {
    tag: 'path',
    attrs: { d: 'M14.5 13h1.3a1.7 1.7 0 0 1 1.7 1.7v2a1.75 1.75 0 0 0 3.5 0V9.5L17.5 6' },
  },
]
