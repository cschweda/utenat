import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

test.use({ reducedMotion: 'reduce', hasTouch: true })

/** Real touches, through the browser's own input, so scrolling and touch-action are real too. */
async function finger(page: Page) {
  const c = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at: [number, number][]) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y]) => ({ x, y })) })
  return {
    async drag(a: [number, number], b: [number, number], hold = 0) {
      await send('touchStart', [a])
      for (let i = 1; i <= 12; i++) {
        await send('touchMove', [[a[0] + ((b[0] - a[0]) * i) / 12, a[1] + ((b[1] - a[1]) * i) / 12]])
        await page.waitForTimeout(12)
      }
      if (hold) await page.waitForTimeout(hold)
      await send('touchEnd', [])
    },
    async tap(a: [number, number]) {
      await send('touchStart', [a])
      await send('touchEnd', [])
      await page.waitForTimeout(60)
    },
  }
}
/** The middle of some words of a line, on the screen. */
const at = (page: Page, line: string, words: string) => page.evaluate(({ line, words }) => {
  const host = document.querySelector(`[id="${line}"]`)!
  const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT)
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const i = n.textContent!.indexOf(words)
    if (i < 0 || n.parentElement!.closest('button')) continue
    const r = document.createRange()
    r.setStart(n, i)
    r.setEnd(n, i + words.length)
    const b = r.getClientRects()[0]!
    return [b.x + b.width / 2, b.y + b.height / 2] as [number, number]
  }
  throw new Error(`No "${words}" in line ${line}`)
}, { line, words })
const number = async (page: Page, line: string): Promise<[number, number]> => {
  const b = (await page.getByRole('button', { name: `Line ${line}: options` }).boundingBox())!
  return [b.x + 8, b.y + 12]
}
const selected = (page: Page) => page.evaluate(() => getSelection()!.toString().replace(/\s+/g, ' ').trim())
async function open(page: Page, path = '/shakespeare/macbeth/1.7') {
  await page.goto(path)
  await page.locator('[id="1"]').waitFor()
  await page.waitForTimeout(300)
}
/** Puts a line in the middle of the screen, clear of the phone's bars. */
async function show(page: Page, line: string) {
  await page.evaluate(l => document.querySelector(`[id="${l}"]`)!.scrollIntoView({ block: 'center', behavior: 'instant' }), line)
  await page.waitForTimeout(150)
}
const highlight = (page: Page) => page.getByRole('button', { name: 'Highlight' }).filter({ visible: true })
const bar = (page: Page) => page.getByRole('toolbar', { name: 'Selection' })

test('a finger dragged down the line numbers highlights whole lines, and Learn this takes exactly those', async ({ page }) => {
  await open(page)
  const f = await finger(page)
  await f.drag(await number(page, '2'), await number(page, '4'))
  const t = await page.evaluate(() => [2, 3, 4].map(n => document.querySelector(`[id="${n}"] .t`)!.textContent!.replace(/\s+/g, ' ').trim()))
  await expect.poll(() => selected(page)).toContain(t[0]!)
  for (const x of t) expect(await selected(page)).toContain(x)
  await expect(page.getByRole('menu')).toHaveCount(0)
  await bar(page).getByRole('button', { name: 'Learn this' }).tap()
  await expect(page).toHaveURL(/\/learn\//)
  for (const x of t) await expect(page.getByText(x, { exact: true }).filter({ visible: true }).first()).toBeVisible()
  await expect(page.getByText('If it were done when ’tis done, then ’twere well', { exact: true })).toHaveCount(0)
})

test('dragged upward, it highlights the same lines', async ({ page }) => {
  await open(page)
  const f = await finger(page)
  await f.drag(await number(page, '3'), await number(page, '1'))
  await expect.poll(() => selected(page)).toMatch(/^.*If it were done.*consequence and catch$/)
})

test('a tap on a line number still opens its menu', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Line 2: options' }).tap()
  await expect(page.getByRole('menuitem', { name: 'Learn this line' })).toBeVisible()
})

test('in Highlight mode a drag takes exactly the words it crosses, and the mode ends', async ({ page }) => {
  await open(page)
  await highlight(page).tap()
  await expect(page.getByRole('status').filter({ hasText: 'Drag across the words' }).filter({ visible: true })).toBeVisible()
  await expectNoAxeViolations(page)
  const f = await finger(page)
  await show(page, '3')
  const y = await page.evaluate(() => scrollY)
  await f.drag(await at(page, '3', 'trammel'), await at(page, '4', 'surcease'))
  await expect.poll(() => selected(page)).toMatch(/^trammel up the consequence and catch.*With his surcease$/)
  expect(await page.evaluate(() => scrollY)).toBe(y)
  await expect(bar(page)).toBeVisible()
  await expect(highlight(page)).toHaveAttribute('aria-pressed', 'false')
})

test('without dragging: tap the first word, then the last, in either order', async ({ page }) => {
  await open(page)
  const f = await finger(page)
  await show(page, '3')
  for (const order of [['trammel', 'catch'], ['catch', 'trammel']] as const) {
    await highlight(page).tap()
    await f.tap(await at(page, '3', order[0]))
    await expect(page.getByRole('status').filter({ hasText: 'Now tap the last word' }).filter({ visible: true })).toBeVisible()
    await expect(bar(page)).toHaveCount(0)
    await f.tap(await at(page, '3', order[1]))
    await expect.poll(() => selected(page)).toBe('trammel up the consequence and catch')
    await expect(bar(page)).toBeVisible()
  }
})

test('out of Highlight mode a drag on the text scrolls the page, and highlights nothing', async ({ page }) => {
  await open(page)
  const f = await finger(page)
  const [x, y] = await at(page, '6', 'deep')
    .catch(() => at(page, '5', 'Might'))
  await f.drag([x, y], [x, y - 160])
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(40)
  expect(await selected(page)).toBe('')
})

test('held near the bottom, a drag scrolls the text and goes on highlighting', async ({ page }) => {
  await open(page)
  const f = await finger(page)
  const n = await number(page, '2')
  const h = page.viewportSize()!.height
  const strip = await page.locator('.strip').boundingBox()
  await f.drag(n, [n[0], (strip ? strip.y : h) - 10], 900)
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(150)
  const lines = await page.evaluate(() => {
    const s = getSelection()!
    const l = (x: Node) => Number((x instanceof Element ? x : x.parentElement)!.closest<HTMLElement>('[data-line]')!.dataset.line)
    return Math.abs(l(s.focusNode!) - l(s.anchorNode!))
  })
  expect(lines).toBeGreaterThan(8)
})

test('it works in prose, with notes and stress marks on, and Escape leaves the mode', async ({ page }) => {
  await page.goto('/settings')
  for (const n of [/Notes on the words/, /Stress marks/]) await page.getByRole('checkbox', { name: n }).check()
  await page.waitForTimeout(300)
  await open(page)
  await page.locator('[id="3"] rt').first().waitFor({ state: 'attached' })
  const f = await finger(page)
  await highlight(page).tap()
  await page.keyboard.press('Escape')
  await expect(highlight(page)).toHaveAttribute('aria-pressed', 'false')
  await highlight(page).tap()
  await show(page, '3')
  await f.drag(await at(page, '3', 'trammel'), await at(page, '3', 'catch'))
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(bar(page)).toBeVisible()
  expect(await page.evaluate(() => getSelection()!.toString().replace(/[˘/\s\u2009]+/g, ' ').trim())).toBe('trammel up the consequence and catch')
  await open(page, '/shakespeare/macbeth/2.3')
  await highlight(page).tap()
  await show(page, '1')
  await f.drag(await at(page, '1', 'knocking'), await at(page, '2', 'porter'))
  await expect.poll(() => selected(page)).toMatch(/^knocking indeed.*porter$/)
})

test('a mouse is left alone', async ({ page }) => {
  await open(page)
  const [x, y] = await number(page, '2')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 120, { steps: 6 })
  await page.mouse.up()
  expect(await selected(page)).not.toContain('It were done quickly')
})
