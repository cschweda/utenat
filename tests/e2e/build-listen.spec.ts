import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

test.use({ reducedMotion: 'reduce' })
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1440) < 900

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

test('Build drills the first beat, then the first two together', async ({ page }) => {
  test.skip(isPhone(page), 'Beats are made in the desktop panel')
  const url = await learnOpening(page)
  for (const line of [1, 3]) {
    await page.getByRole('button', { name: `Line ${line}: options` }).click()
    await page.getByRole('menuitem', { name: 'Start a beat here' }).click()
    await expect(page.getByRole('textbox', { name: new RegExp(`Name of beat starting at line 1.7.${line}`) })).toBeVisible()
  }
  await page.goto(`${url}/build`)
  await expect(page.getByText('Build · stage 1 of 2')).toBeVisible()
  await expect(page.getByText(/^Line 1 of 2/).first()).toBeVisible()
  await expectNoAxeViolations(page)
  for (let k = 0; k < 2; k++) await page.getByRole('button', { name: 'Missed' }).click()
  await page.getByRole('button', { name: 'Next: add beat 2' }).click()
  await expect(page.getByText('Build · stage 2 of 2')).toBeVisible()
  await expect(page.getByText(/^Line 1 of 3/).first()).toBeVisible()
  for (let k = 0; k < 3; k++) await page.getByRole('button', { name: 'Missed' }).click()
  await expect(page.getByRole('button', { name: /^Next: / })).toHaveCount(0) // the last stage
})

test('Build on a short passage with no beats is a single stage', async ({ page }) => {
  const url = await learnOpening(page)
  await page.goto(`${url}/build`)
  for (let k = 0; k < 3; k++) await page.getByRole('button', { name: 'Missed' }).click()
  await expect(page.getByRole('button', { name: 'Again' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Next: / })).toHaveCount(0)
})

test('Listen reads the passage the chosen number of times, then stops', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __UTENAT_FAKE_SPEECH__: unknown }).__UTENAT_FAKE_SPEECH__ = { voices: [{ id: 'daniel', name: 'Daniel', lang: 'en-GB', local: true }], ms: 20 }
  })
  const url = await learnOpening(page)
  await page.goto(`${url}/listen`)
  const panel = page.getByRole('region', { name: 'Listen' }).filter({ visible: true })
  await panel.getByRole('combobox', { name: 'Readings' }).selectOption('3')
  await panel.getByRole('combobox', { name: 'Pause' }).selectOption('0')
  await panel.getByRole('button', { name: 'Listen' }).click()
  const spoken = () => page.evaluate(() => ((window as unknown as { __utenatSpoken?: { text: string }[] }).__utenatSpoken ?? []).length)
  await expect.poll(spoken, { timeout: 10000 }).toBe(9) // three lines, three times
  await expect(panel.getByRole('button', { name: 'Listen' })).toBeVisible() // stopped by itself
  await expectNoAxeViolations(page)
})
