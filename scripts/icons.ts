/**
 * Writes the pictures of the installed app (public/icons/) from the mark and the standard accent: the
 * favicon as PNG, and one without round corners and with more room for Android, which cuts its own shape
 * out of it. Uses the Chromium of Playwright; on the M3 it needs LD_LIBRARY_PATH from
 * ~/dev/App-Design/skill/scripts/browser-libs.sh.
 */
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { faviconSvg } from '../src/lib/appMark.ts'
import { themeTokens } from '../src/styles/testTokens.ts'

const icon = faviconSvg(themeTokens.dark['--accent']!)
const maskable = icon
  .replace(' rx="15"', '')
  .replace('translate(10 10) scale(1.8333)', 'translate(16.4 16.4) scale(1.3)')

const browser = await chromium.launch()
for (const [file, size, svg] of [
  ['icon-192', 192, icon],
  ['icon-512', 512, icon],
  ['icon-512-maskable', 512, maskable],
] as const) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${svg}`)
  writeFileSync(`public/icons/${file}.png`, await page.screenshot({ omitBackground: true }))
  await page.close()
}
await browser.close()
