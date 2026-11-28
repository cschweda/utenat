import { expect, test } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

test('the King James Bible is listed with its UK notice, read by chapter, and learned by the verse', async ({ page }) => {
  await page.goto('/')
  const shelf = page.getByRole('region', { name: 'King James Bible' })
  await expect(shelf.getByRole('heading', { name: 'Old Testament' })).toBeVisible()
  await expect(shelf.getByRole('link')).toHaveCount(66)
  await expect(page.getByText(/In the United Kingdom, letters patent from the Crown restrict printing it/)).toBeVisible()
  await expectNoAxeViolations(page)
  await shelf.getByRole('link', { name: 'Psalms' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Psalm 1')
  await page.goto('/king-james/psalms/23')
  await expect(page.locator('[id="1"] .t')).toHaveText('The LORD is my shepherd; I shall not want.')
  await expect(page.locator('[id="1"] i.added')).toHaveText('is')
  await expect(page.locator('.sd-row').first()).toHaveText('A Psalm of David.')
  await expect(page.getByText(/In the United Kingdom/)).toBeVisible()
  await expectNoAxeViolations(page)
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await page.getByRole('menuitem', { name: /Learn this/ }).first().click()
  await expect(page).toHaveURL(/\/king-james\/psalms\/learn\//)
  await page.goto(`${page.url()}/recite`)
  await expect(page.getByText(/Line 1 of 1/).filter({ visible: true }).first()).toBeVisible()
})
