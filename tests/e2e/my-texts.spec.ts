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
  const button = page.getByRole('button', { name: 'Save as a file', exact: true }).filter({ visible: true })
  // It is one whole: no acts or scenes are claimed for it.
  await expect(page.locator('body')).not.toContainText('Act 1, Scene 1')
  const f = await saved(page, () => button.click())
  expect(f.name).toBe('A monologue (A. Writer).txt')
  expect(f.bytes.toString('utf8')).toBe(MONOLOGUE)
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
    for (const part of ['One (A. Writer).txt', 'One (A. Writer) (2).txt', 'First text.', 'Second text.']) expect(raw).toContain(part)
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

const SCENE = 'ANNA\nYou came.\n(She waits.)\n\nBEN (low): I came. [beat] Yes.\n\nANNA. No.\nOH NO\nnot that.'

test('a script: its speakers are found, corrected, and drilled as in a play', async ({ page }) => {
  await page.goto('/mine/new')
  await page.getByRole('textbox', { name: 'Title' }).fill('A scene')
  await page.getByRole('textbox', { name: 'The text' }).fill(SCENE)
  const speakers = page.getByRole('group', { name: 'Speakers' })
  await expect(speakers.getByRole('checkbox', { name: /This is a script/ })).toBeChecked()
  for (const n of ['ANNA (2)', 'BEN (1)', 'OH NO (1)']) await expect(speakers.getByRole('checkbox', { name: n })).toBeChecked()
  await speakers.getByRole('checkbox', { name: 'OH NO (1)' }).uncheck()
  const preview = page.getByRole('region', { name: 'How it will look' })
  await expect(preview.locator('.who')).toHaveText(['ANNA', 'BEN', 'ANNA'])
  await expect(preview).toContainText('OH NO')
  await expect(preview.locator('.sd')).toHaveText([/\(She waits\.\)/, /\(low\)/, /\[beat\]/])
  await expectNoAxeViolations(page)
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await expect(page).toHaveURL(/\/mine\/[a-z0-9]{8}$/)
  await page.getByRole('button', { name: 'BEN: speech options' }).click()
  await page.getByRole('menuitem', { name: 'Learn this speech' }).click()
  await expect(page).toHaveURL(/\/learn\//)
  await page.goto(`${page.url()}/recite`)
  await page.locator('.cursor').waitFor()
  await expect(page.locator('.caption').filter({ visible: true })).toContainText('of 1')
})

test('a name the search missed can be added', async ({ page }) => {
  await page.goto('/mine/new')
  await page.getByRole('textbox', { name: 'The text' }).fill('Anna: Hello.\nand more.')
  const speakers = page.getByRole('group', { name: 'Speakers' })
  await speakers.getByRole('checkbox', { name: /This is a script/ }).check()
  await speakers.getByRole('textbox', { name: 'Another speaker' }).fill('Anna')
  await speakers.getByRole('button', { name: 'Add this name' }).click()
  await expect(page.getByRole('region', { name: 'How it will look' }).locator('.who')).toHaveText(['Anna'])
})

test('a poem keeps its stanzas and indentation, and is not taken for a script', async ({ page }) => {
  await page.goto('/mine/new')
  await page.getByRole('textbox', { name: 'Title' }).fill('Poem')
  await page.getByRole('textbox', { name: 'The text' }).fill('THE TITLE\none\n  two\n\nthree')
  await expect(page.getByRole('checkbox', { name: /This is a script/ })).not.toBeChecked()
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await page.locator('[id="4"]').waitFor()
  await expect(page.locator('[id="4"]')).toHaveClass(/stanza/)
  await expect(page.locator('.stanza')).toHaveCount(1)
  expect(await page.locator('[id="3"] .verse, [id="3"].verse, [id="3"]').first().evaluate(e => getComputedStyle(e).getPropertyValue('--indent').trim())).toBe('1')
})

async function edit(page: Page) {
  if ((page.viewportSize()?.width ?? 1440) < 900) await page.locator('header').getByRole('button').filter({ visible: true }).first().click()
  await page.getByRole('link', { name: 'Edit this text' }).filter({ visible: true }).click()
  await expect(page.getByRole('heading', { name: 'Edit this text' })).toBeVisible()
}

test('a text can be edited; what was learned from words that stay is kept', async ({ page }) => {
  await addText(page, 'Draft', 'One line.\n\n  Two line.')
  const url = page.url()
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await page.getByRole('menuitem', { name: 'Learn this line' }).click()
  await expect(page).toHaveURL(/\/learn\//)
  const passage = page.url()
  await page.goto(url)
  await edit(page)
  await expect(page.getByRole('textbox', { name: 'The text' })).toHaveValue('One line.\n\n  Two line.')
  await page.getByRole('textbox', { name: 'The text' }).fill('Zero line.\nOne line.\n\n  Two line.')
  await page.getByRole('textbox', { name: 'Title' }).fill('Final')
  await expectNoAxeViolations(page)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page).toHaveURL(url)
  await expect(page.getByText('Zero line.')).toBeVisible()
  await page.goto(passage)
  await expect(page.getByRole('main')).toContainText('One line.')
  await expect(page.getByRole('main')).not.toContainText('Zero line.')
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Final' })).toBeVisible()
})

test('an edit that would delete a passage says which, and waits to be told again', async ({ page }) => {
  await addText(page, 'Draft', 'Alpha beta.\nGamma delta.')
  const url = page.url()
  await page.getByRole('button', { name: 'Line 2: options' }).click()
  await page.getByRole('menuitem', { name: 'Learn this line' }).click()
  await expect(page).toHaveURL(/\/learn\//)
  await page.goto(url)
  await edit(page)
  await page.getByRole('textbox', { name: 'The text' }).fill('Alpha beta.')
  const what = page.getByRole('region', { name: 'What this changes' })
  await expect(what).toContainText('none of its words is left')
  await expectNoAxeViolations(page)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Press Save again')
  await expect(page).toHaveURL(/\/mine\/edit\//)
  await page.getByRole('button', { name: 'Save again, and delete these' }).click()
  await expect(page).toHaveURL(url)
  await expect(page.getByText('Gamma delta.')).toHaveCount(0)
})

test('an edit begun before another tab’s is refused', async ({ page, context }) => {
  await addText(page, 'Draft', 'Alpha beta.')
  const id = page.url().split('/').at(-1)
  const other = await context.newPage()
  for (const p of [page, other]) {
    await p.goto(`/mine/edit/${id}`)
    await p.getByRole('textbox', { name: 'The text' }).fill(p === page ? 'Alpha one.' : 'Alpha two.')
  }
  await other.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(other).toHaveURL(/\/mine\/[a-z0-9]{8}$/)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('another tab')
  await page.goto(`/mine/${id}`)
  await expect(page.getByText('Alpha two.')).toBeVisible()
})

test('an address with no such text to edit says so', async ({ page }) => {
  await page.goto('/mine/edit/nothere2')
  await expect(page.getByText('There is no such text in this browser.')).toBeVisible()
})

test('a text with word processors’ spaces and breaks does not freeze the page', async ({ page }) => {
  await page.goto('/mine/new')
  await page.getByRole('textbox', { name: 'Title' }).fill('Pasted')
  await page.getByRole('textbox', { name: 'The text' }).fill('One\u2003two\u3000three\u2028four\u000Bfive\uFEFFsix.')
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await expect(page.getByText('One two three four five six.')).toBeVisible()
})

test('a script’s scenes are pages of their own, listed, and rehearsed one at a time', async ({ page }) => {
  await page.goto('/mine/new')
  await page.getByRole('textbox', { name: 'Title' }).fill('A play')
  await page.getByRole('textbox', { name: 'The text' }).fill('SCENE 1\nANNA: One.\nBEN: Two.\nSCENE 2\nANNA: Three.\nBEN: Four.')
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await expect(page).toHaveURL(/\/mine\/[a-z0-9]{8}$/)
  const text = page.getByRole('main')
  await expect(text).toContainText('Two.')
  await expect(text).not.toContainText('Three.')
  const narrow = (page.viewportSize()?.width ?? 1440) < 900
  if (narrow) await page.locator('header').getByRole('button').filter({ visible: true }).first().click()
  await page.getByRole('navigation', { name: 'Contents' }).filter({ visible: true }).getByRole('link', { name: 'SCENE 2' }).click()
  await expect(page).toHaveURL(/\/2$/)
  await expect(text).toContainText('Three.')
  await expect(text).not.toContainText('Two.')
  await expectNoAxeViolations(page)
  await page.goto(page.url().replace(/\/2$/, '/rehearse/2'))
  await expect(page.getByRole('heading', { level: 1 })).toContainText('SCENE 2')
  await page.getByLabel('Your part').selectOption('BEN')
  await expect(page.locator('.drill')).toContainText('Three.')
  await expect(page.locator('.drill')).not.toContainText('One.')
})
