import { expect, test, type Page } from '@playwright/test'
import utenat from '../../utenat.config'
import { expectNoAxeViolations } from './axe'

test.use({ reducedMotion: 'reduce' })
const off = utenat.scholarlyNotesOff

async function turnOn(page: Page, name = /Notes on the words/) {
  await page.goto('/settings')
  await page.getByRole('checkbox', { name }).check()
  await page.waitForTimeout(300)
}

test('notes are off, and nothing is downloaded, until turned on', async ({ page }) => {
  const asked: string[] = []
  page.on('request', r => r.url().includes('/data/shakespeare-notes/') && asked.push(r.url()))
  await page.goto('/shakespeare/macbeth/1.5')
  await page.locator('[id="1"]').waitFor()
  await expect(page.locator('.gl')).toHaveCount(0)
  expect(asked).toEqual([])
})

test('a word with a note opens it, by pointer and by keyboard, with its credit', async ({ page }) => {
  test.skip(off.includes('*') || off.includes('macbeth'), 'Switched off')
  await turnOn(page)
  await page.goto('/shakespeare/macbeth/1.5')
  const word = page.locator('.gl', { hasText: /^missives$/ })
  await word.click()
  const d = page.getByRole('dialog')
  await expect(d).toContainText('messengers')
  await expect(d).toContainText('edited by Charlton Miner Lewis (Yale, 1918)')
  await expect(d.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/')
  await expectNoAxeViolations(page)
  await page.keyboard.press('Escape')
  await expect(d).toBeHidden()
  await expect(word).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(d).toContainText('messengers')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'MACBETH: speech options' }).first().waitFor()
  await expectNoAxeViolations(page)
})

test('the text reads the same with notes and stress marks on, in verse and in prose', async ({ page }) => {
  const text = () => page.locator('[data-line]').evaluateAll(els => els.map((e) => {
    const c = e.cloneNode(true) as HTMLElement
    c.querySelectorAll('rt, rp, button').forEach(x => x.remove())
    return c.textContent!.replace(/\s+/g, ' ').trim()
  }))
  for (const path of ['/shakespeare/hamlet/2.2', '/shakespeare/macbeth/2.3']) {
    await page.goto('/settings')
    for (const n of [/Notes on the words/, /Stress marks/]) await page.getByRole('checkbox', { name: n }).uncheck()
    await page.waitForTimeout(300)
    await page.goto(path)
    await page.locator('[id="1"]').waitFor()
    const plain = await text()
    await turnOn(page)
    await turnOn(page, /Stress marks/)
    await page.goto(path)
    if (!off.length) await page.locator('.gl').first().waitFor()
    await page.locator('rt').first().waitFor({ state: 'attached' })
    expect(await text()).toEqual(plain)
  }
})

test('selecting words with notes and stress marks on reads the words alone, and opens no note', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __UTENAT_FAKE_SPEECH__: unknown }).__UTENAT_FAKE_SPEECH__ = { voices: [{ id: 'gb', name: 'Daniel', lang: 'en-GB', local: true }], ms: 50 }
  })
  await turnOn(page)
  await turnOn(page, /Stress marks/)
  await page.goto('/shakespeare/macbeth/1.7')
  await page.locator('[id="3"] rt').first().waitFor({ state: 'attached' })
  await page.evaluate(() => {
    const t = document.querySelector('[id="3"] .t')!
    const r = document.createRange()
    r.selectNodeContents(t)
    getSelection()!.removeAllRanges()
    getSelection()!.addRange(r)
    t.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
  })
  await expect.poll(() => page.evaluate(() => (window as unknown as { __utenatSpoken?: { text: string }[] }).__utenatSpoken?.[0]?.text)).toBe('Could trammel up the consequence and catch')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('notes are hidden in the drills', async ({ page }) => {
  await turnOn(page)
  await page.goto('/shakespeare/macbeth/1.7')
  await page.getByRole('button', { name: 'Line 3: options' }).click()
  await page.getByRole('menuitem', { name: /Learn this line/ }).click()
  await expect(page).toHaveURL(/\/learn\//)
  for (const m of ['', '/hide', '/recite', '/review']) {
    await page.goto(page.url().replace(/(learn\/[^/]+).*/, `$1${m}`))
    await page.locator('main').waitFor()
    await expect(page.locator('.gl')).toHaveCount(0)
  }
})

test('a volume whose editor died after 1955 says its notes are public domain in the United States', async ({ page }) => {
  test.skip(off.includes('*') || off.includes('hamlet'), 'Switched off')
  await turnOn(page)
  await page.goto('/shakespeare/hamlet/3.1')
  await expect(page.getByText(/The notes are in the public domain in the United States/)).toBeVisible()
  await page.goto('/shakespeare/macbeth/1.7')
  await expect(page.getByText(/Notes: The Yale Shakespeare: Macbeth/)).toBeVisible()
  await expect(page.getByText(/The notes are in the public domain in the United States/)).toHaveCount(0)
})

test('a play with no notes, and one whose notes are switched off, show none', async ({ page }) => {
  await turnOn(page)
  for (const slug of ['othello', ...(off.includes('*') ? ['macbeth', 'hamlet'] : off)]) {
    await page.goto(`/shakespeare/${slug}/1.1`)
    await page.locator('[id="1"]').waitFor()
    await page.waitForTimeout(500)
    await expect(page.locator('.gl')).toHaveCount(0)
    const url = await page.evaluate(s => (window as unknown as { __NUXT__: { config: { public: { notesUrls: Record<string, string> } } } }).__NUXT__.config.public.notesUrls[`shakespeare/${s}`], slug)
    expect(url).toBeUndefined()
  }
})
