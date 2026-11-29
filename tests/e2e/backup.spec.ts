import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

test.use({ reducedMotion: 'reduce' })

async function learnLine(page: Page) {
  await page.goto('/shakespeare/macbeth/1.7')
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await page.getByRole('menuitem', { name: 'Learn this line' }).click()
  await expect(page).toHaveURL(/\/learn\//)
}

test('suggests a backup once there is work to keep, and not after one', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('complementary', { name: 'Backup' })).toHaveCount(0)
  await learnLine(page)
  await page.goto('/')
  await expect(page.getByRole('complementary', { name: 'Backup' })).toContainText('Your work is not in a backup yet.')
  await page.getByRole('link', { name: 'Back up now →' }).click()
  await expect(page).toHaveURL(/\/backup$/)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download a backup' }).click()
  expect((await download).suggestedFilename()).toMatch(/^utenat-backup-\d{4}-\d{2}-\d{2}\.json$/)
  await expect(page.getByRole('status').filter({ hasText: 'Saved utenat-backup' })).toContainText('1 passage')
  await page.goto('/')
  await expect(page.getByRole('complementary', { name: 'Backup' })).toHaveCount(0)
})

test('a backup restores everything in a fresh browser', async ({ page, browser }) => {
  await learnLine(page)
  await page.goto('/backup')
  await expectNoAxeViolations(page)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download a backup' }).click()
  const file = await (await download).path()

  // A new browser with nothing saved.
  const fresh = await browser.newPage()
  await fresh.goto('/')
  await fresh.getByRole('link', { name: 'Backup and restore' }).click()
  await fresh.locator('input[type="file"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: readFileSync(file!) })
  await expect(fresh.getByText(/holds 0 texts, 1 passage, 0 notes, 0 recordings, 0 saved questions, and 0 drill results/)).toBeVisible()
  await fresh.getByRole('button', { name: 'Restore this backup' }).click()
  await fresh.getByRole('button', { name: 'Press again to replace everything in this browser' }).click()
  await expect(fresh.getByRole('status').filter({ hasText: 'Restored' })).toHaveText('Restored: 0 texts, 1 passage, 0 drill results.')
  await fresh.goto('/')
  await expect(fresh.getByTestId('progress-macbeth')).toHaveText('1 passage saved')
  await fresh.close()
})

test('refuses a file that is not a backup, and changes nothing', async ({ page }) => {
  await page.goto('/backup')
  await page.locator('input[type="file"]').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') })
  await expect(page.getByRole('alert')).toHaveText('This file is not a Utenat backup.')
  await expect(page.getByRole('button', { name: 'Restore this backup' })).toHaveCount(0)
})
