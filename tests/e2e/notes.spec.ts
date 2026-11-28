import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

test.use({ reducedMotion: 'reduce' })

async function addNoteToLine(page: Page, line: number, text: string) {
  await page.getByRole('button', { name: `Line ${line}: options` }).click()
  await page.getByRole('menuitem', { name: 'Add a note to this line' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'New note' }).fill(text)
  await dialog.getByRole('button', { name: 'Save note' }).click()
  await expect(dialog).toBeHidden()
}

test('a note on a line is marked in the text, listed, kept across a reload, editable, and deletable', async ({ page }) => {
  await page.goto('/shakespeare/macbeth/1.7')
  await page.locator('[id="7"]').waitFor()
  await addNoteToLine(page, 7, 'The life to come: the next world, risked by the deed.')
  const mark = page.getByRole('button', { name: 'Your note on line 7' })
  await expect(mark).toBeVisible()
  await page.reload()
  await expect(mark).toBeVisible()
  if ((page.viewportSize()?.width ?? 1440) >= 900) {
    await expect(page.getByRole('complementary', { name: 'Scene and settings' })).toContainText('The life to come')
  }
  await mark.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('We’d jump the life to come. But in these cases') // the words it is on
  await expectNoAxeViolations(page)
  const box = dialog.getByRole('textbox', { name: 'Note' })
  await box.fill('The life to come: whatever follows death.')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog.getByRole('status')).toHaveText('Saved.')
  await page.keyboard.press('Escape')
  await page.reload()
  await page.getByRole('button', { name: 'Your note on line 7' }).click()
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Note' })).toHaveValue('The life to come: whatever follows death.')
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Press again to delete this note' }).click()
  await expect(page.getByRole('button', { name: 'Your note on line 7' })).toHaveCount(0)
})

test('a note can be added from a selection, and goes into a backup', async ({ page }) => {
  await page.goto('/shakespeare/hamlet/3.1')
  await page.locator('[id="64"]').scrollIntoViewIfNeeded()
  await page.evaluate(() => {
    const host = document.querySelector('[id="64"]')!
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const i = n.textContent!.indexOf('To be or not to be')
      if (i < 0) continue
      const r = document.createRange()
      r.setStart(n, i)
      r.setEnd(n, i + 18)
      getSelection()!.removeAllRanges()
      getSelection()!.addRange(r)
      n.parentElement!.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
      return
    }
  })
  await page.getByRole('toolbar', { name: 'Selection' }).getByRole('button', { name: 'Note' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'New note' }).fill('The question of whether to go on.')
  await dialog.getByRole('button', { name: 'Save note' }).click()
  await expect(page.getByRole('button', { name: 'Your note on line 64' })).toBeVisible()
  await page.goto('/backup')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download a backup' }).click()
  const { readFileSync } = await import('node:fs')
  const backup = JSON.parse(readFileSync((await (await download).path())!, 'utf8'))
  expect(backup.format).toBeGreaterThanOrEqual(3) // format 2 added notes; 3 stress-mark edits
  expect(backup.tables.notes.map((n: { text: string }) => n.text)).toEqual(['The question of whether to go on.'])
})

test('notes never show while drilling', async ({ page }) => {
  await page.goto('/shakespeare/macbeth/1.7')
  await page.locator('[id="1"]').waitFor()
  await addNoteToLine(page, 1, 'A note that must not give the line away.')
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await page.getByRole('menuitem', { name: 'Learn this line' }).click()
  await expect(page).toHaveURL(/\/learn\//)
  await expect(page.getByRole('button', { name: 'Your note on line 1' })).toBeVisible() // Read mode shows it
  await page.getByRole('link', { name: 'Recite' }).first().click()
  await expect(page.getByRole('button', { name: 'Line!' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Your note/ })).toHaveCount(0)
})
