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

test('a backup is added to what is here, removing nothing; a second time adds nothing', async ({ page }) => {
  await write(page, 'From the file')
  const file = await backup(page)
  const other = await (await page.context().browser()!.newContext({ baseURL: new URL(page.url()).origin, viewport: page.viewportSize(), reducedMotion: 'reduce' })).newPage()
  await write(other, 'Already here')
  await other.goto('/backup')
  await choose(other, file, 'old-name.json')
  // What it will do is said before it is done.
  await expect(other.locator('.effects')).toHaveText('1 new text')
  await expectNoAxeViolations(other)
  await other.getByRole('button', { name: 'Add from this file' }).click()
  await expect(other.getByRole('status').filter({ hasText: 'Added: 1 new text' })).toContainText('Nothing else was changed.')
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

test.describe('sharing', () => {
  const fake = (page: Page, how: 'ok' | 'AbortError' | 'NotAllowedError' | 'DataError' | 'no') => page.addInitScript((how) => {
    const w = window as unknown as { __shared: { name: string, text: string }[], __how: string }
    w.__shared = []
    w.__how = how
    Object.assign(navigator, {
      canShare: () => how !== 'no',
      share: async (d: { files: File[] }) => {
        const was = w.__how
        if (was !== 'ok') {
          if (was === 'NotAllowedError') w.__how = 'ok'
          throw new DOMException('', was)
        }
        w.__shared.push({ name: d.files[0]!.name, text: await d.files[0]!.text() })
      },
    })
    const real = window.matchMedia.bind(window)
    window.matchMedia = q => (q.includes('pointer: coarse') ? { ...real(q), matches: true } as MediaQueryList : real(q))
  }, how)
  const shared = (page: Page) => page.evaluate(() => (window as unknown as { __shared: { name: string, text: string }[] }).__shared)
  const button = (page: Page) => page.getByRole('button', { name: 'Share a backup' })

  test('on a phone the backup goes to the phone’s own menu, and counts as made', async ({ page }) => {
    await fake(page, 'ok')
    await write(page, 'A draft')
    await page.goto('/backup')
    await expectNoAxeViolations(page)
    await button(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Shared utenat-backup-' })).toContainText('1 text')
    const [f] = await shared(page)
    expect(f!.name).toMatch(/^utenat-backup-.*\.utenat$/)
    expect(JSON.parse(f!.text).app).toBe('utenat')
    await page.goto('/')
    await expect(page.getByRole('complementary', { name: 'Backup' })).toHaveCount(0)
  })
  test('closed without sharing, it does not count', async ({ page }) => {
    await fake(page, 'AbortError')
    await write(page, 'A draft')
    await page.goto('/backup')
    await button(page).click()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.goto('/')
    await expect(page.getByRole('complementary', { name: 'Backup' })).toContainText('not in a backup yet')
  })
  test('when the browser wants a second press it is asked for, and works', async ({ page }) => {
    await fake(page, 'NotAllowedError')
    await page.goto('/backup')
    await button(page).click()
    await expect(page.getByText('The backup is ready. Press Share once more.')).toBeVisible()
    await button(page).click()
    await expect(page.getByText(/^Shared utenat-backup-/)).toBeVisible()
    expect((await shared(page)).length).toBe(1)
  })
  test('when it fails it says to download instead', async ({ page }) => {
    await fake(page, 'DataError')
    await page.goto('/backup')
    await button(page).click()
    await expect(page.getByRole('alert')).toContainText('Use Download a backup instead.')
  })
  test('where files of this kind cannot be shared there is no button', async ({ page }) => {
    await fake(page, 'no')
    await page.goto('/backup')
    await expect(page.getByRole('button', { name: 'Download a backup' })).toBeVisible()
    await expect(button(page)).toHaveCount(0)
  })
})

test('a line drilled on both devices keeps what happened on both', async ({ page }) => {
  await learnLine(page)
  const recite = async (p: Page, keys: string[]) => {
    const url = p.url().replace(/\/recite$/, '')
    await p.goto(`${url}/recite`)
    await p.locator('.cursor').waitFor()
    for (const k of keys) await p.keyboard.press(k)
    await expect(p.locator('.caption').filter({ visible: true })).toContainText('Done:')
  }
  const passage = page.url()
  const first = await backup(page)
  const other = await (await page.context().browser()!.newContext({ baseURL: new URL(page.url()).origin, viewport: page.viewportSize(), reducedMotion: 'reduce' })).newPage()
  await other.goto('/backup')
  await choose(other, first)
  await other.getByRole('button', { name: 'Add from this file' }).click()
  await expect(other.getByText(/^Added: 1 new passage/)).toBeVisible()
  await page.goto(passage)
  await recite(page, ['Space', 'Space'])
  await other.goto(new URL(passage).pathname)
  await recite(other, ['m'])
  const mine = await backup(page)
  await other.goto('/backup')
  await choose(other, mine)
  await expect(other.locator('.effects')).toContainText('1 drill result')
  await other.getByRole('button', { name: 'Add from this file' }).click()
  await expect(other.getByText(/^Added: /)).toBeVisible()
  const rows = await other.evaluate(() => new Promise<{ results: number, box: number }>((done) => {
    const q = indexedDB.open('utenat')
    q.onsuccess = () => {
      const t = q.result.transaction(['results', 'reviews'])
      const a = t.objectStore('results').count()
      const b = t.objectStore('reviews').getAll()
      t.oncomplete = () => done({ results: a.result, box: b.result[0].box })
    }
  }))
  expect(rows).toEqual({ results: 2, box: 1 })
  await other.context().close()
})
