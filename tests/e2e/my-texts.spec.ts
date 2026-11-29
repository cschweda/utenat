import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { expectNoAxeViolations } from './axe'

test.use({ reducedMotion: 'reduce' })

const MONOLOGUE = [
  'I knew these people. These two people. They lived in a house, a white house with a porch, at the end of a road that went nowhere in particular and stopped.',
  'And I would stand at the window,',
  'and watch the light go out of the yard.',
].join('\n')

async function addText(page: Page, title = 'A monologue', body = MONOLOGUE) {
  await page.goto('/mine/new')
  await page.getByRole('textbox', { name: 'Title' }).fill(title)
  await page.getByRole('textbox', { name: 'Author' }).fill('A. Writer')
  await page.getByRole('textbox', { name: 'The text' }).fill(body)
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await expect(page).toHaveURL(/\/mine\/[a-km-np-z2-9]{8}$/)
}

test('a pasted text opens in the reader, exactly as written, and stays in the browser', async ({ page, baseURL }) => {
  const outgoing: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) || r.method() !== 'GET') outgoing.push(`${r.method()} ${r.url()}`)
  })
  await page.goto('/mine/new')
  await expect(page.getByText('3 lines: 2 drilled a line at a time, 1 long line drilled a sentence at a time.')).not.toBeVisible()
  await page.getByRole('textbox', { name: 'The text' }).fill(MONOLOGUE)
  await expect(page.getByText('3 lines: 2 drilled a line at a time, 1 long line drilled a sentence at a time.')).toBeVisible()
  await expectNoAxeViolations(page)
  await addText(page)
  await expect(page.getByText('and watch the light go out of the yard.')).toBeVisible()
  await expect(page.getByText('I knew these people. These two people.')).toBeVisible()
  await expect(page.getByText('Your text. It is kept only in this browser and your backup files.')).toBeVisible()
  await expectNoAxeViolations(page)
  // Nothing went anywhere but this site, and nothing was sent at all.
  expect(outgoing).toEqual([])
})

test('a text file can be uploaded, and the title comes from its name', async ({ page }) => {
  await page.goto('/mine/new')
  await page.locator('input[type="file"]').setInputFiles({ name: 'speech-for-the-wedding.txt', mimeType: 'text/plain', buffer: Buffer.from('Friends, we are gathered here.\nRaise your glasses.') })
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('speech for the wedding')
  await expect(page.getByRole('textbox', { name: 'The text' })).toHaveValue('Friends, we are gathered here.\nRaise your glasses.')
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await expect(page.getByText('Raise your glasses.')).toBeVisible()
})

test('your texts are listed in the library', async ({ page }) => {
  await addText(page, 'The wedding toast')
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'The wedding toast' })).toBeVisible()
})

test('a text is drilled like a play: prose a sentence at a time, short lines a line at a time', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1440) < 900, 'Keyboard loop')
  await addText(page)
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await page.getByRole('menuitem', { name: 'Learn this line' }).click()
  await expect(page).toHaveURL(/\/mine\/[a-z0-9]+\/learn\/[a-z0-9]+$/)
  await page.getByRole('link', { name: 'Recite' }).click()
  await page.locator('.cursor').waitFor()
  await expect(page.locator('.caption').filter({ visible: true })).toHaveText('Line 1 of 3 · filled = said without help')
  await page.keyboard.press('Space')
  await expect(page.locator('.drill')).toContainText('I knew these people.')
  await expect(page.locator('.drill')).not.toContainText('These two people.')
})

test('a text can be deleted with everything learned from it', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1440) < 900, 'Desktop rail')
  await addText(page, 'To delete')
  const url = page.url()
  await page.getByRole('button', { name: 'Delete this text' }).click()
  await page.getByRole('button', { name: /Press again to delete this text/ }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('link', { name: 'To delete' })).toHaveCount(0)
  await page.goto(url)
  await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible()
})

test('asks for a title and refuses an empty text', async ({ page }) => {
  await page.goto('/mine/new')
  await page.getByRole('textbox', { name: 'Title' }).fill('Empty')
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await expect(page.getByRole('alert')).toHaveText('The text is empty.')
})

async function saved(page: Page, press: () => Promise<void>) {
  const wait = page.waitForEvent('download')
  await press()
  const d = await wait
  return { name: d.suggestedFilename(), bytes: readFileSync((await d.path())!) }
}

test('a text can be saved as a file from its page, and added again from that file the same', async ({ page }) => {
  await addText(page)
  if ((page.viewportSize()?.width ?? 1440) < 900) await page.locator('.topbar, header').getByRole('button').filter({ visible: true }).first().click()
  const button = page.getByRole('button', { name: 'Save as a file (.txt)' }).filter({ visible: true })
  // It is one whole: no acts or scenes are claimed for it.
  await expect(page.locator('body')).not.toContainText('Act 1, Scene 1')
  const f = await saved(page, () => button.click())
  expect(f.name).toBe('A monologue (A. Writer).txt')
  expect(f.bytes.toString('utf8')).toBe(`${MONOLOGUE}\n`)
  await expect(page.getByRole('status').filter({ hasText: 'Saved A monologue (A. Writer).txt.', visible: true })).toBeVisible()
  await expectNoAxeViolations(page)
  await page.goto('/mine/new')
  await page.locator('input[type="file"]').setInputFiles({ name: f.name, mimeType: 'text/plain', buffer: f.bytes })
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('A monologue')
  await expect(page.getByRole('textbox', { name: 'Author' })).toHaveValue('A. Writer')
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await expect(page.getByText('and watch the light go out of the yard.')).toBeVisible()
})

test('every text can be saved together, from the library and from Backup, without sending anything', async ({ page, baseURL }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Save all as files (.zip)' })).toHaveCount(0)
  await page.goto('/backup')
  await page.getByRole('button', { name: 'Save my texts as files' }).click()
  await expect(page.getByText('You have no texts of your own yet.')).toBeVisible()
  await addText(page, 'One', 'First text.')
  await addText(page, 'One', 'Second text.')
  const outgoing: string[] = []
  page.on('request', r => (!r.url().startsWith(baseURL!) && !r.url().startsWith('blob:') || r.method() !== 'GET') && outgoing.push(r.url()))
  for (const [path, name] of [['/', 'Save all as files (.zip)'], ['/backup', 'Save my texts as files']] as const) {
    await page.goto(path)
    const f = await saved(page, () => page.getByRole('button', { name }).click())
    expect(f.name).toMatch(/^utenat-texts-\d{4}-\d{2}-\d{2}\.zip$/)
    const raw = f.bytes.toString('utf8')
    for (const part of ['One (A. Writer).txt', 'One (A. Writer) (2).txt', 'First text.\n', 'Second text.\n']) expect(raw).toContain(part)
    await expect(page.getByText(/^Saved utenat-texts-.*: 2 texts\.$/)).toBeVisible()
    await expectNoAxeViolations(page)
  }
  expect(outgoing).toEqual([])
})

test('what is typed can be saved before it is added, blank lines and all', async ({ page }) => {
  await page.goto('/mine/new')
  await expect(page.getByRole('button', { name: 'Save as a file (.txt)' })).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Title' }).fill('Draft')
  await page.getByRole('textbox', { name: 'The text' }).fill('One\n\n   Two')
  const f = await saved(page, () => page.getByRole('button', { name: 'Save as a file (.txt)' }).click())
  expect([f.name, f.bytes.toString('utf8')]).toEqual(['Draft.txt', 'One\n\n   Two'])
})
