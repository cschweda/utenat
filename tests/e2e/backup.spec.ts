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
  expect((await download).suggestedFilename()).toMatch(/^utenat-backup-\d{4}-\d{2}-\d{2}\.utenat$/)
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
  const fresh = await (await browser.newContext({ viewport: page.viewportSize(), reducedMotion: 'reduce' })).newPage()
  await fresh.goto('/')
  await fresh.getByRole('link', { name: 'Backup and restore' }).click()
  await fresh.locator('input[type="file"]').setInputFiles({ name: 'backup.utenat', mimeType: '', buffer: readFileSync(file!) })
  await expect(fresh.getByText(/holds 0 texts, 1 passage, 0 notes, 0 recordings, 0 saved questions, and 0 drill results/)).toBeVisible()
  await fresh.getByRole('button', { name: 'Replace everything instead…' }).click()
  await expect(fresh.getByRole('group', { name: 'Replace everything in this browser?' })).toBeFocused()
  await expectNoAxeViolations(fresh)
  await fresh.getByRole('button', { name: 'Delete what is here and replace it' }).click()
  await expect(fresh.getByRole('status').filter({ hasText: 'Restored' })).toHaveText('Restored: 0 texts, 1 passage, 0 drill results.')
  await fresh.goto('/')
  await expect(fresh.getByTestId('progress-macbeth')).toHaveText('1 passage saved')
  await fresh.close()
})

test('refuses a file that is not a backup, and changes nothing', async ({ page }) => {
  await page.goto('/backup')
  await page.locator('input[type="file"]').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') })
  await expect(page.getByRole('alert')).toHaveText('This file is not a Utenat backup.')
  await expect(page.getByRole('button', { name: 'Add from this file' })).toHaveCount(0)
})

async function backup(page: Page) {
  await page.goto('/backup')
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download a backup' }).click()
  return readFileSync((await (await wait).path())!)
}
const choose = (page: Page, buffer: Buffer, name = 'mine.utenat') => page.getByLabel('A backup file').setInputFiles({ name, mimeType: '', buffer })
const write = async (page: Page, title: string) => {
  await page.goto('/mine/new')
  await page.getByRole('textbox', { name: 'Title' }).fill(title)
  await page.getByRole('textbox', { name: 'The text' }).fill(`${title}, a line.`)
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await expect(page).toHaveURL(/\/mine\/[a-z0-9]{8}$/)
}

test('a backup is added to what is here, changing nothing; a second time adds nothing', async ({ page }) => {
  await write(page, 'From the file')
  const file = await backup(page)
  const other = await (await page.context().browser()!.newContext({ baseURL: new URL(page.url()).origin, viewport: page.viewportSize(), reducedMotion: 'reduce' })).newPage()
  await write(other, 'Already here')
  await other.goto('/backup')
  await choose(other, file, 'old-name.json')
  await expectNoAxeViolations(other)
  await other.getByRole('button', { name: 'Add from this file' }).click()
  await expect(other.getByRole('status').filter({ hasText: 'Added 1 text, 0 passages' })).toContainText('Nothing you had was changed.')
  await other.goto('/')
  for (const t of ['From the file', 'Already here']) await expect(other.getByRole('link', { name: t })).toBeVisible()
  await other.goto('/backup')
  await choose(other, file)
  await other.getByRole('button', { name: 'Add from this file' }).click()
  await expect(other.getByText('Everything in that file is here already. Nothing was changed.')).toBeVisible()
  await other.close()
})

test('starting fresh warns what will be lost, can be cancelled, and can save it first', async ({ page }) => {
  const empty = await backup(page)
  await write(page, 'A mess')
  await page.goto('/backup')
  await choose(page, empty)
  await page.getByRole('button', { name: 'Replace everything instead…' }).click()
  const box = page.getByRole('group', { name: 'Replace everything in this browser?' })
  await expect(box).toContainText('permanently deletes what is here now: 1 text, 0 passages')
  await box.getByRole('button', { name: 'Cancel' }).click()
  await expect(box).toHaveCount(0)
  await page.getByRole('button', { name: 'Replace everything instead…' }).click()
  const wait = page.waitForEvent('download')
  await box.getByRole('button', { name: 'First, save what is here now' }).click()
  const kept = readFileSync((await (await wait).path())!)
  expect(kept.toString()).toContain('A mess')
  await expect(box.getByRole('status')).toContainText('1 text')
  await box.getByRole('button', { name: 'Delete what is here and replace it' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Restored: 0 texts' })).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'A mess' })).toHaveCount(0)
})

test('the theme is in the file, an API key is not, and the key here survives a replacement', async ({ page }) => {
  await page.goto('/settings')
  await page.evaluate(() => localStorage.setItem('utenat-api-key-anthropic', 'sk-secret-123'))
  await page.getByRole('radio', { name: /light/i }).first().check({ force: true })
  const file = await backup(page)
  expect(file.toString()).not.toContain('sk-secret')
  expect(JSON.parse(file.toString()).tables.settings).toContainEqual({ key: 'theme', value: 'light' })
  const other = await (await page.context().browser()!.newContext({ baseURL: new URL(page.url()).origin, viewport: page.viewportSize(), reducedMotion: 'reduce' })).newPage()
  await other.goto('/backup')
  await other.evaluate(() => localStorage.setItem('utenat-api-key-anthropic', 'sk-mine'))
  await choose(other, file)
  await other.getByRole('button', { name: 'Replace everything instead…' }).click()
  await other.getByRole('button', { name: 'Delete what is here and replace it' }).click()
  await expect(other.getByRole('status').filter({ hasText: 'Restored' })).toBeVisible()
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'light')
  expect(await other.evaluate(() => localStorage.getItem('utenat-api-key-anthropic'))).toBe('sk-mine')
  await other.close()
})
