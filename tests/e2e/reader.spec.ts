import { expect, test } from '@playwright/test'
import utenat from '../../utenat.config'
import { expectNoAxeViolations } from './axe'

const isPhone = (w?: number) => (w ?? 1440) < 900

test.describe('the reader', () => {
  test('opens a play from the library at its first scene', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: 'Macbeth' }).click()
    await expect(page).toHaveURL(/\/shakespeare\/macbeth$/)
    await expect(page.getByText('When shall we three meet again?')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Macbeth, Act 1, Scene 1/)
    await expectNoAxeViolations(page)
  })

  test('moves between scenes with the scene grid and the pager', async ({ page, viewport }) => {
    await page.goto('/shakespeare/macbeth/1.1')
    if (isPhone(viewport?.width)) await page.getByRole('button', { name: /Choose a scene/ }).click()
    await page.getByRole('link', { name: 'Act 1, scene 7' }).click()
    await expect(page).toHaveURL(/\/shakespeare\/macbeth\/1\.7$/)
    await expect(page.getByText('If it were done when ’tis done, then ’twere well')).toBeVisible()
    await page.getByRole('link', { name: '← 1.6' }).click()
    await expect(page).toHaveURL(/\/1\.6$/)
  })

  test('opens a link to a line at that line, after a reload too', async ({ page }) => {
    await page.goto('/shakespeare/macbeth/2.1#46')
    const row = page.locator('[id="46"]')
    await expect(row).toBeInViewport()
    await expect(row).toHaveClass(/target/)
    await page.reload()
    await expect(page.locator('[id="46"]')).toBeInViewport()
  })

  test('draws verse, shared lines, prose, and stage directions', async ({ page }) => {
    await page.goto('/shakespeare/macbeth/2.3')
    await expect(page.getByText('Knocking within. Enter a Porter.')).toBeVisible()
    // Each printed line has its own menu button, so the paragraph's text holds the numbers too.
    await expect(page.locator('.prose').first()).toContainText('If a man were')
    await expect(page.locator('.prose').first()).toContainText('porter of hell gate')
    await page.goto('/shakespeare/hamlet/3.4')
    await expect(page.getByRole('img', { name: 'a blank the editors left in the text' })).toHaveCount(1)
    await expectNoAxeViolations(page)
  })

  test('opens every work of Shakespeare’s', async ({ page }) => {
    test.slow()
    for (const w of utenat.libraries.shakespeare.works) {
      await page.goto(`/shakespeare/${w.slug}`)
      await expect(page.getByRole('heading', { level: 1 }), w.title).toContainText(w.title)
      await expect(page.locator('.line, .prose').first(), w.title).toBeVisible() // As You Like It opens in prose
    }
    for (const [path, name] of [['henry-v/2.chorus', 'Act 2, Chorus'], ['the-taming-of-the-shrew/induction.1', 'Induction, Scene 1'], ['troilus-and-cressida/prologue', 'Prologue'], ['sonnets/18', 'Sonnet 18'], ['the-phoenix-and-turtle/threnos', 'Threnos']] as const) {
      await page.goto(`/shakespeare/${path}`)
      await expect(page.getByRole('heading', { level: 1 }), path).toContainText(name)
      await expect(page.locator('.line, .prose').first(), path).toBeVisible()
      await expectNoAxeViolations(page)
    }
    await page.goto('/shakespeare/as-you-like-it/epilogue')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Epilogue/)
  })

  test('every prose line’s number can be pressed: none lies on another', async ({ page }) => {
    for (const path of ['/shakespeare/henry-v/3.4', '/shakespeare/the-taming-of-the-shrew/induction.1', '/shakespeare/hamlet/2.2']) {
      await page.goto(path)
      await page.locator('.pn').first().waitFor()
      await page.waitForTimeout(400)
      const covered = await page.locator('.pn').evaluateAll(els => els.flatMap((e) => {
        e.scrollIntoView({ block: 'center', behavior: 'instant' })
        const r = e.getBoundingClientRect()
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        return top && (e.contains(top) || top.contains(e)) ? [] : [`${e.getAttribute('aria-label')} under ${top?.getAttribute('aria-label')}`]
      }))
      expect(covered, path).toEqual([])
    }
  })

  test('says so when a play or scene does not exist', async ({ page }) => {
    await page.goto('/shakespeare/macbeth/9.9')
    await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible()
    await page.goto('/shakespeare/no-such-play')
    await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible()
  })
})

test.describe('the line and speech menu', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

  test('is reachable by keyboard and copies a link to the line', async ({ page, baseURL }) => {
    await page.goto('/shakespeare/macbeth/1.7')
    const opener = page.getByRole('button', { name: 'Line 7: options' })
    await opener.focus()
    await page.keyboard.press('Enter')
    const item = page.getByRole('menuitem', { name: 'Copy a link to this line' })
    await expect(item).toBeVisible()
    await expectNoAxeViolations(page)
    await item.click()
    // Copying is asynchronous: wait for the clipboard rather than read it at once.
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}/shakespeare/macbeth/1.7#7`)
    await expect(opener).toBeFocused()
  })

  test('copies a whole speech from the speaker name', async ({ page }) => {
    await page.goto('/shakespeare/macbeth/1.1')
    await page.getByRole('button', { name: 'SECOND WITCH: speech options' }).first().click()
    await page.getByRole('menuitem', { name: 'Copy this speech' }).click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('When the hurly-burly’s done,\nWhen the battle’s lost and won.')
  })

  test('closes with Escape and returns focus to the line number', async ({ page }) => {
    await page.goto('/shakespeare/macbeth/1.7')
    const opener = page.getByRole('button', { name: 'Line 3: options' })
    await opener.click()
    await expect(page.getByRole('menu')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toBeHidden()
    await expect(opener).toBeFocused()
  })
})

test.describe('text settings', () => {
  test('make the text larger, and remember it', async ({ page, viewport }) => {
    await page.goto('/shakespeare/macbeth/1.7')
    const app = page.locator('.app')
    await expect(app).toHaveAttribute('style', /--text-scale: 1;/)
    if (isPhone(viewport?.width)) await page.getByRole('button', { name: /Choose a scene/ }).click()
    await page.getByRole('button', { name: 'Larger text' }).click()
    await expect(app).toHaveAttribute('style', /--text-scale: 1\.1;/)
    // Wait for the browser to commit the setting before reloading.
    await expect.poll(() => page.evaluate(() => new Promise((resolve) => {
      const open = indexedDB.open('utenat')
      open.onsuccess = () => {
        const get = open.result.transaction('settings').objectStore('settings').get('textScale')
        get.onsuccess = () => { open.result.close(); resolve(get.result?.value) }
      }
    }))).toBe(1.1)
    await page.reload()
    await expect(page.locator('.app')).toHaveAttribute('style', /--text-scale: 1\.1;/)
  })
})

test.describe('the reader in the light theme', () => {
  test('passes axe', async ({ page }) => {
    await page.goto('/shakespeare/macbeth/2.3')
    await page.getByRole('button', { name: /Switch to light/ }).first().click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expectNoAxeViolations(page)
  })
})

test.describe('famous passages', () => {
  test('jump to the passage’s first line', async ({ page, viewport }) => {
    await page.goto('/shakespeare/hamlet/1.1')
    if ((viewport?.width ?? 1440) < 900) await page.getByRole('button', { name: /Choose a scene/ }).click()
    await page.getByRole('navigation', { name: 'Famous passages' }).getByRole('link', { name: /To be or not to be/ }).click()
    await expect(page).toHaveURL(/\/shakespeare\/hamlet\/3\.1#64$/)
    await expect(page.locator('[id="64"]')).toBeInViewport()
    await expect(page.locator('[id="64"]')).toContainText('To be or not to be')
  })
})

test.describe('layout stability', () => {
  for (const path of ['/shakespeare/hamlet/3.1', '/milton/paradise-lost/1', '/blake/songs/the-tyger']) {
    test(`${path}: the text does not jump when the work arrives`, async ({ page }) => {
      test.skip(isPhone(page.viewportSize()?.width), 'The rail and panel are desktop only')
      // Slow the work's data, as a real network does, so it arrives after the first paint.
      await page.route('**/data/**', async (route) => {
        await new Promise(r => setTimeout(r, 400))
        await route.continue()
      })
      await page.addInitScript(() => {
        const w = window as unknown as { __cls: number }
        w.__cls = 0
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as { value: number, hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value
        }).observe({ type: 'layout-shift', buffered: true })
      })
      await page.goto(path)
      await page.locator('[data-line]').first().waitFor()
      await page.waitForTimeout(300)
      expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.05)
    })
  }
})
