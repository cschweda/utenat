import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

test.use({ reducedMotion: 'reduce' })
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1440) < 900

/** Learn Macbeth 1.7.1–3 from a selection, and land on the passage. Returns its URL. */
async function learnOpening(page: Page) {
  await page.goto('/shakespeare/macbeth/1.7')
  await page.locator('[id="1"]').waitFor()
  await page.evaluate(() => {
    const range = document.createRange()
    range.setStartBefore(document.querySelector('[id="1"] .t')!)
    range.setEndAfter(document.querySelector('[id="3"] .t')!)
    getSelection()!.removeAllRanges()
    getSelection()!.addRange(range)
  })
  await page.getByRole('button', { name: /^Learn this/ }).filter({ visible: true }).click()
  await expect(page).toHaveURL(/\/shakespeare\/macbeth\/learn\/[a-km-np-z2-9]{8}$/)
  return page.url()
}

test('Learn this turns a selection into a passage that opens in Read', async ({ page }) => {
  await learnOpening(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('If it were done when ’tis…: Read')
  await expect(page.getByText('Could trammel up the consequence and catch')).toBeVisible()
  await expect(page.getByText('With his surcease success')).toHaveCount(0)
  await expectNoAxeViolations(page)
})

test('Learn this from a line’s menu, and the passage is listed in the reader', async ({ page }) => {
  await page.goto('/shakespeare/macbeth/1.7')
  await page.getByRole('button', { name: 'Line 7: options' }).click()
  await page.getByRole('menuitem', { name: 'Learn this line' }).click()
  await expect(page).toHaveURL(/\/learn\//)
  await page.goto('/shakespeare/macbeth/1.7')
  if (isPhone(page)) await page.getByRole('button', { name: /Choose a scene/ }).click()
  await expect(page.getByRole('link', { name: /We’d jump the life to come/ })).toBeVisible()
})

test('says so when Learn this is pressed with nothing selected', async ({ page }) => {
  await page.goto('/shakespeare/macbeth/1.7')
  await page.getByRole('button', { name: /^Learn this/ }).filter({ visible: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Select the lines you want to learn', visible: true })).toBeVisible()
})

test('Recite runs from the keyboard alone: Space, Space; L for a prompt; M for a miss', async ({ page }) => {
  test.skip(isPhone(page), 'The keyboard loop is the desktop control; the phone test uses the buttons.')
  const url = await learnOpening(page)
  await page.goto(`${url}/recite`)
  await page.locator('.cursor').waitFor()
  const first = page.locator('.line').nth(0)
  // Hidden: the first line's words are not on the page (nor in the accessibility tree).
  await expect(first).not.toContainText('If it were done')
  await expect(first.getByRole('img', { name: 'your line' })).toBeVisible()
  await page.keyboard.press('Space')
  await expect(first).toContainText('If it were done when ’tis done, then ’twere well')
  await page.keyboard.press('Space')
  // Line 2: one prompt shows three words, then check and go on.
  await page.keyboard.press('l')
  await expect(page.locator('.line').nth(1)).toContainText('It were done')
  await expect(page.locator('.line').nth(1)).not.toContainText('quickly')
  await page.keyboard.press('Space')
  await page.keyboard.press('Space')
  // Line 3: missed.
  await page.keyboard.press('m')
  await expect(page.locator('.caption').filter({ visible: true })).toHaveText('Done: 1 said without help, 1 prompted, 1 missed.')
  await expectNoAxeViolations(page)
  // The prompted and missed lines now carry trouble-spot bars in the reader.
  await page.goto('/shakespeare/macbeth/1.7')
  await expect(page.locator('[id="1"] .heat')).toHaveAttribute('aria-hidden', 'true')
  await expect(page.locator('[id="2"] .heat')).toHaveAttribute('aria-label', 'Trouble spot: 1 of 5')
  await expect(page.locator('[id="3"] .heat')).toHaveAttribute('aria-label', 'Trouble spot: 1 of 5')
})

test('the phone drill uses the three large controls', async ({ page }) => {
  test.skip(!isPhone(page), 'Phone layout')
  const url = await learnOpening(page)
  await page.goto(`${url}/recite`)
  await page.getByRole('button', { name: 'Check' }).filter({ visible: true }).click()
  await page.getByRole('button', { name: 'Next' }).filter({ visible: true }).click()
  await page.getByRole('button', { name: 'Line!' }).filter({ visible: true }).click()
  await page.getByRole('button', { name: 'Missed' }).filter({ visible: true }).click()
  await page.getByRole('button', { name: 'Missed' }).filter({ visible: true }).click()
  await expect(page.locator('.caption').filter({ visible: true })).toHaveText('Done: 1 said without help, 0 prompted, 2 missed.')
  await expectNoAxeViolations(page)
})

test('Hide shows every third word blank, then first letters, then nothing', async ({ page }) => {
  test.skip(isPhone(page), 'The level control is in the desktop rail')
  const url = await learnOpening(page)
  await page.goto(`${url}/hide`)
  const second = page.locator('.line').nth(1)
  await expect(second).toContainText('It were')
  await expect(second).toContainText('quickly.')
  await expect(second).not.toContainText('done')
  await page.getByRole('button', { name: '2' }).click()
  await expect(second).not.toContainText('were')
  await expect(second).toContainText('quickly.'.slice(-1))
  await page.getByRole('button', { name: '3' }).click()
  await expect(second).not.toContainText('.')
  await expectNoAxeViolations(page)
})

test('Review counts only lines that are due', async ({ page }) => {
  test.skip(isPhone(page), 'Keyboard loop')
  const url = await learnOpening(page)
  await page.goto(`${url}/recite`)
  await page.locator('.cursor').waitFor()
  for (let k = 0; k < 3; k++) {
    await page.keyboard.press('Space')
    await page.keyboard.press('Space')
  }
  await expect(page.locator('.caption').filter({ visible: true })).toHaveText(/Done: 3 said without help/)
  // Wait for the three results to be stored before leaving the page.
  await expect.poll(() => page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('utenat')
    open.onsuccess = () => {
      const count = open.result.transaction('reviews').objectStore('reviews').count()
      count.onsuccess = () => { open.result.close(); resolve(count.result) }
    }
  }))).toBe(3)
  // All three moved up to box 2, due tomorrow: nothing is due now.
  await page.goto(`${url}/review`)
  await expect(page.getByText(/Nothing is due today. The next line is due on/)).toBeVisible()
})

test('beats divide a passage, can be renamed, and a drill can run on one', async ({ page }) => {
  test.skip(isPhone(page), 'Beats are edited in the desktop panel')
  await learnOpening(page)
  await page.getByRole('button', { name: 'Line 2: options' }).click()
  await page.getByRole('menuitem', { name: 'Start a beat here' }).click()
  const name = page.getByRole('textbox', { name: /Name of beat starting at line 1.7.2/ })
  await name.fill('The assassination')
  await name.press('Enter')
  // Enter commits the name; the list shows it once it is saved.
  await expect(page.getByRole('textbox', { name: /Name of beat/ })).toHaveValue('The assassination')
  await page.getByRole('combobox', { name: 'Drill' }).waitFor()
  await expect(page.getByRole('option', { name: 'The assassination' })).toBeAttached()
  await page.getByRole('link', { name: 'Recite' }).click()
  await expect(page).toHaveURL(/\/recite$/)
  await page.getByRole('combobox', { name: 'Drill' }).selectOption({ label: 'The assassination' })
  await expect(page.locator('.caption').filter({ visible: true })).toHaveText('Line 1 of 2 · filled = said without help')
})

test('another speaker’s lines are cues: shown, never hidden or counted', async ({ page }) => {
  test.skip(isPhone(page), 'Desktop')
  await page.goto('/shakespeare/macbeth/1.7')
  await page.locator('[id="28"]').waitFor()
  await page.evaluate(() => {
    const range = document.createRange()
    range.setStartBefore(document.querySelector('[id="28"] .t')!)
    range.setEndAfter(document.querySelector('[id="35"] .t')!)
    getSelection()!.removeAllRanges()
    getSelection()!.addRange(range)
  })
  await page.getByRole('button', { name: /^Learn this/ }).filter({ visible: true }).click()
  await page.getByRole('link', { name: 'Recite' }).click()
  // Lady Macbeth's lines stay readable as cues while Macbeth's are hidden.
  await expect(page.locator('.drill')).toContainText('He has almost supped.')
})

test('a passage can be deleted, with a second press to confirm', async ({ page }) => {
  test.skip(isPhone(page), 'Desktop rail')
  const url = await learnOpening(page)
  await page.getByRole('button', { name: 'Delete this passage' }).click()
  await page.getByRole('button', { name: 'Press again to delete this passage' }).click()
  await expect(page).toHaveURL(/\/shakespeare\/macbeth\/1\.7#1$/)
  await page.goto(url)
  await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible()
})
