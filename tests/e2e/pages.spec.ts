import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

const isPhone = (w?: number) => (w ?? 1440) < 760
const record = JSON.parse(readFileSync('security/audits.json', 'utf8')) as { audits: { title: string }[] }

test('the Security page shows the newest audit in full and keeps older ones collapsed', async ({ page }) => {
  await page.goto('/security')
  await expect(page.getByRole('heading', { level: 1, name: 'Security' })).toBeVisible()
  await expect(page.getByRole('heading', { name: `Latest: ${record.audits[0]!.title}` })).toBeVisible()
  const older = page.locator('details.older')
  await expect(older).toHaveCount(record.audits.length - 1)
  await expect(older.first()).not.toHaveAttribute('open', '')
  await older.first().locator('summary').click()
  await expect(older.first()).toHaveAttribute('open', '')
  await expect(page.locator('#your-api-key')).toContainText('Utenat never receives it')
  await expectNoAxeViolations(page)
})

test('the Technical page draws its diagrams and states the AI usage policy', async ({ page }) => {
  await page.goto('/technical')
  await expect(page.locator('.diagram svg')).toHaveCount(5)
  await expect(page.locator('#ai-policy')).toContainText('Only with your own API key')
  await expectNoAxeViolations(page)
})

test('no page breaks the content security policy', async ({ page }) => {
  const violations: string[] = []
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/.test(m.text())) violations.push(m.text())
  })
  for (const path of ['/', '/shakespeare/hamlet/3.1', '/blake/songs/the-tyger', '/settings', '/security', '/technical', '/meter', '/backup', '/mine/new']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
  }
  expect(violations).toEqual([])
})

test('every built page allows only its own inline scripts, by hash', async ({ request }) => {
  const html = await (await request.get('/')).text()
  const policy = /<meta data-utenat-csp http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)?.[1]
  expect(policy).toMatch(/^script-src 'self' ('sha256-[A-Za-z0-9+/=]+' ?)+; object-src 'none'; base-uri 'self'$/)
  expect(policy).not.toContain('unsafe-inline')
})

test('on a narrow screen the top bar folds into a menu that opens, works, and closes', async ({ page }) => {
  test.skip(!isPhone(page.viewportSize()?.width), 'The menu is for narrow screens')
  await page.goto('/settings')
  const button = page.getByRole('button', { name: 'Menu' })
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Security' })).toBeHidden()
  await button.click()
  await expect(page.getByRole('button', { name: 'Close' })).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Menu' })).toBeFocused()
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.locator('#site-menu').getByRole('link', { name: 'Technical' }).click()
  await expect(page).toHaveURL(/\/technical$/)
  await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
})

test('every page has the bottom bar: GitHub, the changelog, the logs, and the version', async ({ page }) => {
  for (const path of ['/', '/settings', '/shakespeare/macbeth/1.7']) {
    await page.goto(path)
    const bar = page.getByRole('contentinfo')
    await expect(bar.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/cschweda/utenat')
    await expect(bar.getByRole('link', { name: 'Changelog' })).toHaveAttribute('href', /CHANGELOG\.md$/)
    await expect(bar).toContainText(/v\d+\.\d+\.\d+/)
  }
  await page.getByRole('contentinfo').getByRole('link', { name: 'Logs' }).click()
  await expect(page).toHaveURL(/\/logs$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Logs' })).toBeVisible()
  await expectNoAxeViolations(page)
})
