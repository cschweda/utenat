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
