import { expect, test, type Page } from '@playwright/test'
import utenat from '../../utenat.config'
import { expectNoAxeViolations } from './axe'

test.use({ reducedMotion: 'reduce' })
const open = async (page: Page, line: string) => {
  await page.getByRole('button', { name: `Line ${line}: options` }).click()
  await page.getByRole('menuitem', { name: 'Look up a word' }).click()
}

test.describe('Schmidt’s Lexicon', () => {
  test.skip(utenat.lexiconOff, 'Switched off')

  test('a line’s words can be looked up, by keyboard too, with the source credited, and nothing is downloaded before', async ({ page }) => {
    const asked: string[] = []
    page.on('request', r => r.url().includes('/data/lexicon/') && asked.push(r.url()))
    await page.goto('/shakespeare/macbeth/1.7')
    await page.locator('[id="3"]').waitFor()
    expect(asked).toEqual([])
    await open(page, '3')
    const d = page.getByRole('dialog', { name: 'Lexicon' })
    await d.getByRole('button', { name: 'consequence' }).focus()
    await page.keyboard.press('Enter')
    await expect(d.getByRole('heading', { name: 'Consequence' })).toBeVisible()
    await expect(d.getByRole('link', { name: 'CC BY-SA 3.0 US' })).toBeVisible()
    expect(asked.length).toBeLessThanOrEqual(4)
    await expectNoAxeViolations(page)
  })

  test('a word is found under its headword, and one that is not there says so', async ({ page }) => {
    await page.goto('/shakespeare/macbeth/1.7')
    await open(page, '1')
    const d = page.getByRole('dialog', { name: 'Lexicon' })
    await d.getByRole('button', { name: 'done', exact: true }).click()
    await expect(d.getByRole('heading', { name: /^Do/ }).first()).toBeVisible()
    await page.goto('/shakespeare/henry-v/3.4')
    await page.locator('[id="1"]').waitFor()
    await open(page, '1')
    await d.getByRole('button', { name: 'Angleterre' }).click()
    await expect(d).toContainText('No entry was found for “Angleterre”')
  })

  test('a selected word is looked up from the bar', async ({ page }) => {
    await page.goto('/shakespeare/macbeth/1.7')
    await page.locator('[id="3"]').waitFor()
    await page.evaluate(() => {
      const t = document.querySelector('[id="3"] .t')!
      const walk = document.createTreeWalker(t, NodeFilter.SHOW_TEXT)
      let n = walk.nextNode()!
      while (!n.textContent!.includes('catch')) n = walk.nextNode()!
      const r = document.createRange()
      const i = n.textContent!.indexOf('catch')
      r.setStart(n, i)
      r.setEnd(n, i + 5)
      getSelection()!.removeAllRanges()
      getSelection()!.addRange(r)
      t.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
    })
    await page.getByRole('toolbar', { name: 'Selection' }).getByRole('button', { name: 'Look up' }).click()
    await expect(page.getByRole('dialog', { name: 'Lexicon' }).getByRole('heading', { name: /^Catch/ }).first()).toBeVisible()
  })

  test('with no connection to it, it says so', async ({ page }) => {
    await page.route('**/data/lexicon/**', r => r.abort())
    await page.goto('/shakespeare/macbeth/1.7')
    await open(page, '3')
    await page.getByRole('dialog', { name: 'Lexicon' }).getByRole('button', { name: 'catch' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'could not be loaded' })).toBeVisible()
  })
})

test('it is offered for Shakespeare only, and not at all when switched off', async ({ page }) => {
  for (const [path, offered] of [['/shakespeare/macbeth/1.7', !utenat.lexiconOff], ['/milton/paradise-lost/1', false], ['/king-james/psalms/23', false]] as const) {
    await page.goto(path)
    await page.getByRole('button', { name: 'Line 1: options' }).click()
    await expect(page.getByRole('menuitem', { name: /Copy a link/ })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Look up a word' })).toHaveCount(offered ? 1 : 0)
    await page.keyboard.press('Escape')
  }
  if (utenat.lexiconOff) expect(await page.evaluate(() => (window as unknown as { __NUXT__: { config: { public: { lexiconUrl: string } } } }).__NUXT__.config.public.lexiconUrl)).toBe('')
})
