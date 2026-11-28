import { expect, test } from '@playwright/test'
import utenat from '../../utenat.config'
import { expectNoAxeViolations } from './axe'

test('the library opens in the dark theme with the self-hosted fonts', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Shakespeare/ })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0B0B0C')
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready
    return [document.fonts.check('500 26px Archivo'), document.fonts.check('13px "JetBrains Mono"')]
  })
  expect(fonts).toEqual([true, true])
  await expectNoAxeViolations(page)
})

/** On a narrow screen the theme button is in the top bar's menu: open it first, as a person would. */
async function openMenuIfFolded(page: import('@playwright/test').Page) {
  const menu = page.getByRole('button', { name: 'Menu' })
  if (await menu.isVisible()) await menu.click()
}

test('the theme switches to light and is remembered', async ({ page }) => {
  await page.goto('/')
  await openMenuIfFolded(page)
  await page.getByRole('button', { name: /Switch to light/ }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#F4F4F2')
  await expectNoAxeViolations(page)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('nothing is fetched from another origin', async ({ page, baseURL }) => {
  const outside: string[] = []
  page.on('request', (req) => {
    if (!req.url().startsWith(baseURL!) && !req.url().startsWith('data:')) outside.push(req.url())
  })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  await openMenuIfFolded(page)
  await page.getByRole('button', { name: /Switch to/ }).click()
  await page.waitForLoadState('networkidle')
  expect(outside).toEqual([])
})

test('a deep link survives a reload', async ({ page }) => {
  const res = await page.goto('/shakespeare/macbeth/1.7')
  expect(res?.status()).toBe(200)
  await expect(page.locator('#__nuxt')).toBeAttached()
})

test('the web app manifest and icons are served', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest')
  expect(res.ok()).toBe(true)
  const manifest = await res.json()
  expect(manifest).toMatchObject({ name: 'Utenat', short_name: 'utenat', display: 'standalone', start_url: '/', scope: '/' })
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true)
  expect((await request.get('/icons/apple-touch-icon.png')).ok()).toBe(true)
})

test.describe('in iPhone Safari', () => {
  test.use({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1',
  })

  test('the library suggests adding Utenat to the Home Screen', async ({ page }) => {
    await page.goto('/')
    const note = page.getByRole('region', { name: 'Add to Home Screen' })
    await expect(note).toBeVisible()
    await expect(note).toContainText('keeps its own storage')
    await expectNoAxeViolations(page)
  })
})

test('every generated page ends at </html>, with nothing after it', async ({ request }) => {
  for (const path of ['/', '/200.html', '/404.html']) {
    const html = await (await request.get(path)).text()
    expect(html.trimEnd().endsWith('</html>'), path).toBe(true)
  }
})

test('no page is wider than a phone screen', async ({ page }) => {
  for (const path of ['/', '/shakespeare/macbeth/1.7', '/mine/new', '/backup']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const width = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(width, path).toBeLessThanOrEqual(page.viewportSize()!.width)
  }
})

test('the health check answers {"status":"ok"}, uncached, for an uptime monitor', async ({ request }) => {
  const res = await request.get(utenat.deploy.healthPath)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('application/json')
  expect(res.headers()['cache-control']).toBe(utenat.headers.cache.short)
  expect(await res.json()).toMatchObject({ status: 'ok' })
})
