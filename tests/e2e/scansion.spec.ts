import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

// No dialog fade: axe would otherwise measure contrast mid-animation (a flaky failure).
test.use({ reducedMotion: 'reduce' })

/** Turns stress marks on in Settings and waits until the choice is stored. */
async function marksOn(page: Page) {
  await page.goto('/settings')
  await page.getByRole('checkbox', { name: /Stress marks/ }).check()
  await expect.poll(() => page.evaluate(() => new Promise((resolve) => {
    const q = indexedDB.open('utenat')
    q.onsuccess = () => {
      const r = q.result.transaction('settings').objectStore('settings').get('stressMarks')
      r.onsuccess = () => resolve(r.result?.value === true)
    }
  }))).toBe(true)
}

test('stress marks can be shown over verse, edited for a line, kept, and reset', async ({ page }) => {
  await marksOn(page)
  await page.goto('/shakespeare/macbeth/1.7')
  const line1 = page.locator('[id="1"]')
  await line1.waitFor()
  await expect.poll(() => line1.locator('rt').count()).toBeGreaterThan(5)
  const first = () => line1.locator('rt').first().textContent()
  const before = await first()
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await page.getByRole('menuitem', { name: 'Edit stress marks' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('approximate')
  await expectNoAxeViolations(page)
  await dialog.getByRole('button', { name: /^If, syllable 1:/ }).click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect.poll(first).not.toBe(before)
  await page.reload()
  await expect.poll(first).not.toBe(before)
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await page.getByRole('menuitem', { name: 'Edit stress marks' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Back to the suggestion' }).click()
  await expect.poll(first).toBe(before)
})

test('prose has no stress marks', async ({ page }) => {
  await marksOn(page)
  await page.goto('/shakespeare/as-you-like-it/1.1')
  await page.locator('.ptext').first().waitFor()
  expect(await page.locator('.ptext rt').count()).toBe(0)
})
