import { expect, test } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

test('the Theme button cycles dark, light, high contrast, and the choice is remembered', async ({ page }) => {
  await page.goto('/settings')
  const pick = async () => {
    const menu = page.getByRole('button', { name: 'Menu' })
    if (await menu.isVisible()) await menu.click()
    return page.getByRole('button', { name: /^Theme:/ }).first()
  }
  await (await pick()).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await (await pick()).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'contrast')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#000000')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'contrast')
  await expect(page.getByRole('radio', { name: /High contrast/ })).toBeChecked()
})

for (const path of ['/', '/shakespeare/macbeth/1.7', '/settings', '/security']) {
  test(`${path} passes axe in high contrast`, async ({ page }) => {
    await page.goto('/settings')
    await page.getByRole('radio', { name: /High contrast/ }).check()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'contrast')
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await expectNoAxeViolations(page)
  })
}
