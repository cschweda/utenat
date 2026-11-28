import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { libraries } from '../../app/libraries'
import { expectNoAxeViolations } from './axe'

const on = libraries().some(([id]) => id === 'eliot')

test('Whitman’s poems open, and are offered no meter', async ({ page }) => {
  await page.goto('/whitman/leaves-of-grass/crossing-brooklyn-ferry')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Crossing Brooklyn Ferry')
  await expect(page.locator('[id="1"] .t')).toHaveText('Flood-tide below me! I see you face to face!')
  await expectNoAxeViolations(page)
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await expect(page.getByRole('menuitem', { name: /Learn this line/ })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: /Meter/ })).toHaveCount(0)
})

test('The Waste Land shows its notice on the library page and under the poem', async ({ page }) => {
  test.skip(!on, 'Switched off')
  const notice = /public domain in the United States; still under copyright in other countries/
  await page.goto('/')
  await expect(page.getByText(notice)).toBeVisible()
  await page.goto('/eliot/the-waste-land/what-the-thunder-said')
  await expect(page.locator('[id="434"] .t')).toHaveText('Shantih shantih shantih')
  await expect(page.getByText(notice)).toBeVisible()
  await expectNoAxeViolations(page)
})

test('when The Waste Land is switched off, nothing of it is on the site', async ({ page }) => {
  test.skip(on, 'Switched on')
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Whitman' })).toBeVisible()
  await expect(page.getByText('The Waste Land')).toHaveCount(0)
  // Not only hidden: the file itself is not there to be downloaded.
  const hash = createHash('sha256').update(readFileSync('libraries/eliot/the-waste-land.json')).digest('hex').slice(0, 12)
  expect((await page.request.get(`/data/eliot/the-waste-land.${hash}.json`)).status()).toBe(404)
  await page.goto('/eliot/the-waste-land/the-burial-of-the-dead')
  await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible()
})
