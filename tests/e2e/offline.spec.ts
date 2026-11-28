import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'allow' })

test('after one visit online, the library, a text, and Settings work with no connection', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload() // now under the worker's control
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await page.goto('/shakespeare/macbeth/1.7')
  await expect(page.locator('[id="1"]')).toContainText('If it were done when ’tis done')

  await context.setOffline(true)
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Macbeth' })).toBeVisible()
  await page.goto('/shakespeare/macbeth/1.7')
  await expect(page.locator('[id="1"]')).toContainText('If it were done when ’tis done')
  await page.goto('/settings')
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  await context.setOffline(false)
})

test('Settings stores every text for offline use', async ({ page, context }) => {
  await page.goto('/settings')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await page.getByRole('button', { name: 'Make every text available offline' }).click()
  await expect(page.getByRole('status').filter({ hasText: /texts are stored/ })).toBeVisible({ timeout: 20000 })
  await context.setOffline(true)
  await page.goto('/milton/paradise-lost/12')
  await expect(page.getByText('Through Eden took their solitary way.')).toBeVisible()
  await context.setOffline(false)
})

test('the worker never touches requests to AI providers', async ({ request }) => {
  const sw = await (await request.get('/sw.js')).text()
  expect(sw).toContain("if (url.origin !== self.location.origin) return")
  expect(sw).not.toContain('api.anthropic.com')
})

test('a text no longer published (a library switched off) is deleted from the offline copies, and one still published is kept', async ({ page }) => {
  // A browser that kept both before: the stored copies are there when the new worker starts.
  await page.route('**/sw.js', r => r.abort())
  await page.goto('/')
  const kept = await page.evaluate(async () => {
    const urls = Object.values((window as unknown as { __NUXT__: { config: { public: { workUrls: Record<string, string> } } } }).__NUXT__.config.public.workUrls)
    const c = await caches.open('utenat-texts')
    await c.put('/data/eliot/the-waste-land.0123456789ab.json', new Response('{}'))
    await c.put(urls[0]!, new Response('{}'))
    return urls[0]!
  })
  await page.unroute('**/sw.js')
  await page.reload()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('utenat-texts')).keys()).map(r => new URL(r.url).pathname))).toEqual([kept])
})
