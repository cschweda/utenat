// Draws og.html to the two social cards: node assets/og/render.mjs
import { copyFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const at = f => fileURLToPath(new URL(f, import.meta.url))
const b = await chromium.launch()
for (const theme of ['dark', 'light']) {
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } })
  await p.goto(`${pathToFileURL(at('og.html'))}${theme === 'light' ? '?light' : ''}`)
  await p.evaluate(() => document.fonts.ready)
  const over = await p.evaluate(() => ['.main', '.rail', '.act', '.line'].flatMap(s => [...document.querySelectorAll(s)]).filter(e => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight + 1).map(e => e.className))
  if (over.length) console.warn(`${theme}: overflows: ${over}`)
  await p.screenshot({ path: at(`og-image-${theme}.png`) })
}
await b.close()
// The dark card is the site's og:image.
copyFileSync(at('og-image-dark.png'), at('../../public/og-image.png'))
