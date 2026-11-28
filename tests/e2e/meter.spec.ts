import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

test.use({ reducedMotion: 'reduce' })
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1440) < 900

test('the Meter page explains meter, and its examples open in the reader', async ({ page }) => {
  await page.goto('/meter')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Meter and scansion')
  await expect(page.getByRole('row', { name: /^Iamb/ })).toContainText('da-DUM')
  for (const name of ['Richard Tillinghast', 'Robert Hellenga', 'Terrence J. Riddell', 'Donald Schweda', 'Paul Fussell']) await expect(page.locator('#thanks dt').filter({ hasText: name })).toBeVisible()
  await expectNoAxeViolations(page)
  await page.getByRole('link', { name: 'To be or not to be—that is the question:' }).click()
  await expect(page).toHaveURL(/\/shakespeare\/hamlet\/3\.1#64$/)
  await expect(page.locator('[id="64"]')).toBeVisible()
})

test('a line and a speech say their meter from the menu, by keyboard', async ({ page }) => {
  await page.goto('/shakespeare/a-midsummer-nights-dream/5.1')
  const opener = page.getByRole('button', { name: 'Line 440: options' })
  await opener.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('menuitem', { name: 'Meter of this line' }).click()
  const d = page.getByRole('dialog')
  await expect(d).toContainText('This line is trochaic tetrameter.')
  await expect(d).toContainText('Approximate')
  await expectNoAxeViolations(page)
})

test('a section says what it is mostly in, and lists its lines', async ({ page }) => {
  await page.goto('/milton/paradise-lost/1')
  await page.locator('[id="1"]').waitFor()
  if (isPhone(page)) await page.getByRole('button', { name: /Choose a book/ }).click()
  await expect(page.getByText(/^Mostly iambic pentameter: \d+ of 798 verse lines/).filter({ visible: true })).toBeVisible()
  await page.getByRole('button', { name: 'Line by line' }).filter({ visible: true }).click()
  await expect(page.getByRole('dialog', { name: 'Meter' }).getByRole('listitem')).toHaveCount(798)
})

test('prose, and the Bible, are offered no meter', async ({ page }) => {
  for (const [path, line] of [['/king-james/psalms/23', '1'], ['/shakespeare/a-midsummer-nights-dream/1.2', '1']]) {
    await page.goto(path!)
    await page.getByRole('button', { name: `Line ${line}: options` }).click()
    await expect(page.getByRole('menuitem', { name: /Copy a link/ })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: /Meter/ })).toHaveCount(0)
    await page.keyboard.press('Escape')
  }
})
