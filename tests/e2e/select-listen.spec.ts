import { expect, test, type Page } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })
const VOICES = [{ id: 'gb-local', name: 'Daniel', lang: 'en-GB', local: true }]

async function fake(page: Page) {
  await page.addInitScript(v => {
    (window as unknown as { __UTENAT_FAKE_SPEECH__: unknown }).__UTENAT_FAKE_SPEECH__ = { voices: v, ms: 100 }
  }, VOICES)
}
const spoken = (page: Page) => page.evaluate(() => ((window as unknown as { __utenatSpoken?: { text: string }[] }).__utenatSpoken ?? []).map(s => s.text))

/** Selects text from `start` (offset into the first matching text node) to `end`, then releases the pointer. */
async function select(page: Page, from: { line: string, text: string }, to: { line: string, text: string, end?: boolean }) {
  await page.locator(`[id="${from.line}"]`).scrollIntoViewIfNeeded() // a person selects what is on screen
  await page.evaluate(({ from, to }) => {
    const find = (line: string, text: string) => {
      const host = document.querySelector(`[id="${line}"]`)!
      const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const i = n.textContent!.indexOf(text)
        if (i >= 0) return { node: n, i }
      }
      throw new Error(`not found: ${text}`)
    }
    const a = find(from.line, from.text)
    const b = find(to.line, to.text)
    const range = document.createRange()
    range.setStart(a.node, a.i)
    range.setEnd(b.node, b.i + (to.end === false ? 0 : to.text.length))
    getSelection()!.removeAllRanges()
    getSelection()!.addRange(range)
    // The drag ends over the text, as a person's would.
    b.node.parentElement!.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
  }, { from, to })
}

test('reads exactly the selected words once, and Listen again repeats them', async ({ page }) => {
  await fake(page)
  await page.goto('/shakespeare/hamlet/3.1')
  await page.locator('[id="64"]').waitFor()
  await select(page, { line: '64', text: 'To be or not to be' }, { line: '64', text: 'To be or not to be' })
  await expect.poll(() => spoken(page)).toEqual(['To be or not to be'])
  await page.getByRole('toolbar', { name: 'Selection' }).getByRole('button', { name: /Listen again/ }).click()
  await expect.poll(() => spoken(page)).toEqual(['To be or not to be', 'To be or not to be'])
})

test('the selection bar stays wholly on screen, and leaves the selected words in view', async ({ page }) => {
  await fake(page)
  await page.goto('/shakespeare/hamlet/3.1')
  await page.locator('[id="64"]').waitFor()
  for (const text of ['To be or not', 'the question']) {
    await select(page, { line: '64', text }, { line: '64', text })
    const toolbar = page.getByRole('toolbar', { name: 'Selection' })
    await expect(toolbar).toBeVisible()
    await page.waitForTimeout(400)
    const r = await page.evaluate(() => {
      const b = document.querySelector('.selbar')!.getBoundingClientRect()
      const s = getSelection()!.getRangeAt(0).getBoundingClientRect()
      return { left: b.left, right: innerWidth - b.right, top: b.top, bottom: innerHeight - b.bottom, covers: b.top < s.bottom && b.bottom > s.top && b.left < s.right && b.right > s.left }
    })
    expect(r.left).toBeGreaterThanOrEqual(0)
    expect(r.right).toBeGreaterThanOrEqual(0)
    expect(r.top).toBeGreaterThanOrEqual(0)
    expect(r.bottom).toBeGreaterThanOrEqual(0)
    expect(r.covers).toBe(false)
  }
})

test('across lines, reads each line’s selected words, leaving out speaker names and stage directions', async ({ page }) => {
  await fake(page)
  await page.goto('/shakespeare/macbeth/1.7')
  await page.locator('[id="1"]').waitFor()
  await select(page, { line: '1', text: 'then ’twere well' }, { line: '2', text: 'done quickly' })
  await expect.poll(() => spoken(page)).toEqual(['then twer well', 'It were done quickly'])
})

test('Learn this from the selection bar makes a passage of the selected lines', async ({ page }) => {
  await fake(page)
  await page.goto('/shakespeare/hamlet/3.1')
  await page.locator('[id="64"]').waitFor()
  await select(page, { line: '64', text: 'To be' }, { line: '65', text: 'Whether' })
  await page.getByRole('toolbar', { name: 'Selection' }).getByRole('button', { name: 'Learn this' }).click()
  await expect(page).toHaveURL(/\/shakespeare\/hamlet\/learn\//)
  await expect(page.getByText('Whether ’tis nobler in the mind to suffer')).toBeVisible()
})

test('can be switched off in the voice picker', async ({ page }) => {
  await fake(page)
  await page.goto('/shakespeare/hamlet/3.1')
  await page.getByRole('button', { name: /Change voice/ }).first().click()
  await page.getByRole('dialog').getByRole('checkbox', { name: /as soon as I select them/ }).uncheck()
  await page.keyboard.press('Escape')
  await select(page, { line: '64', text: 'To be or not to be' }, { line: '64', text: 'To be or not to be' })
  await expect(page.getByRole('toolbar', { name: 'Selection' })).toBeVisible()
  expect(await spoken(page)).toEqual([])
})

test('pressing Play with words selected reads Play’s lines, not the selection again', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1440) < 900, 'Desktop Play button')
  await fake(page)
  await page.goto('/shakespeare/hamlet/3.1')
  await page.locator('[id="64"]').waitFor()
  await select(page, { line: '64', text: 'To be or not to be' }, { line: '64', text: 'To be or not to be' })
  await expect.poll(() => spoken(page)).toEqual(['To be or not to be'])
  await page.getByRole('button', { name: 'Play' }).click()
  await page.waitForTimeout(500)
  // Play reads the selected line whole, and the release of the Play button is not a new selection.
  expect((await spoken(page)).slice(1)).toEqual(['To be or not to be—that is the question:'])
})
