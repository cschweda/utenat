import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

// A fake microphone (a tone), allowed without asking: Chromium's test flags.
test.use({
  reducedMotion: 'reduce',
  permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
})

async function learnOpening(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __UTENAT_FAKE_SPEECH__: unknown }).__UTENAT_FAKE_SPEECH__ = { voices: [{ id: 'gb-local', name: 'Daniel', lang: 'en-GB', local: true }], ms: 100 }
  })
  await page.goto('/shakespeare/macbeth/1.7')
  await page.locator('[id="1"]').waitFor()
  await page.evaluate(() => {
    const range = document.createRange()
    range.setStartBefore(document.querySelector('[id="1"] .t')!)
    range.setEndAfter(document.querySelector('[id="2"] .t')!)
    getSelection()!.removeAllRanges()
    getSelection()!.addRange(range)
  })
  await page.getByRole('button', { name: /^Learn this/ }).filter({ visible: true }).click()
  await expect(page).toHaveURL(/\/learn\/[a-km-np-z2-9]{8}$/)
  return page.url()
}

test('a passage can be recorded a line at a time, and is then its voice', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The fake microphone is a Chromium flag')
  const url = await learnOpening(page)
  await page.goto(`${url}/record`)
  const panel = page.getByRole('region', { name: 'Record' }).filter({ visible: true })
  await expect(panel).toContainText('0 of 2 lines recorded')
  await expectNoAxeViolations(page)
  await panel.getByRole('button', { name: 'Record your reading', exact: true }).click()
  await expect(panel).toContainText('Recording line 1 of 2')
  await page.waitForTimeout(700)
  await page.keyboard.press('Space')
  await expect(panel).toContainText('Recording line 2 of 2')
  await page.waitForTimeout(700)
  await panel.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(panel).toContainText('2 of 2 lines recorded')
  await expect(panel.getByRole('button', { name: /^Play your recording of/ })).toHaveCount(2)

  // Kept after a reload, and in a backup.
  await page.reload()
  await expect(page.getByRole('region', { name: 'Record' }).filter({ visible: true })).toContainText('2 of 2 lines recorded')
  const count = await page.evaluate(() => new Promise<number>((resolve) => {
    const q = indexedDB.open('utenat')
    q.onsuccess = () => {
      const r = q.result.transaction('recordings').objectStore('recordings').count()
      r.onsuccess = () => resolve(r.result)
    }
  }))
  expect(count).toBe(2)

  // Say it plays your clips, not the device voice.
  await page.goto(url)
  const phone = (page.viewportSize()?.width ?? 1440) < 900
  await (phone ? page.getByRole('button', { name: 'Say it: play these lines' }) : page.getByRole('button', { name: 'Play', exact: true })).click()
  await expect.poll(() => page.evaluate(() => ((window as unknown as { __utenatSpoken?: { voiceId?: string }[] }).__utenatSpoken ?? []).map(s => s.voiceId)[0])).toBe('recording')
})
