import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

// Headless browsers cannot speak, so these tests use the fake engine in
// app/speech/engine.ts. Real audio, each device's real voice list, and iOS's rule that
// speech must start from a tap are covered only by testing by hand.
const VOICES = [
  { id: 'gb-local', name: 'Daniel', lang: 'en-GB', local: true },
  { id: 'us-local', name: 'Samantha', lang: 'en-US', local: true },
  { id: 'fr-local', name: 'Thomas', lang: 'fr-FR', local: true },
  { id: 'gb-online', name: 'Google UK English Female', lang: 'en-GB', local: false },
]

async function fakeSpeech(page: Page, ms = 150, voices = VOICES) {
  await page.addInitScript(({ voices, ms }) => {
    (window as unknown as { __UTENAT_FAKE_SPEECH__: unknown }).__UTENAT_FAKE_SPEECH__ = { voices, ms }
  }, { voices, ms })
}
interface Spoken { text: string, voiceId?: string, rate: number }
const spoken = (page: Page): Promise<Spoken[]> =>
  page.evaluate(() => (window as unknown as { __utenatSpoken?: Spoken[] }).__utenatSpoken ?? [])
const isPhone = (w?: number) => (w ?? 1440) < 900

// Reduced motion switches off the dialogs' open animation (app/assets/css/main.css), so
// axe measures the finished dialog, not one fading in.
test.use({ reducedMotion: 'reduce' })

test('says a line from its menu, respelled for the voice in a British device voice', async ({ page }) => {
  await fakeSpeech(page)
  await page.goto('/shakespeare/macbeth/1.7')
  await page.getByRole('button', { name: 'Line 2: options' }).click()
  await page.getByRole('menuitem', { name: 'Say this line' }).click()
  await expect.poll(() => spoken(page)).toEqual([{ text: 'It were done quickly. If the assassination', voiceId: 'gb-local', rate: 0.9 }])
  // The screen keeps the text as printed.
  await expect(page.getByText('It were done quickly. If th’ assassination')).toBeVisible()
})

test('reads a speech one line at a time, highlighting the line being read', async ({ page }) => {
  await fakeSpeech(page, 1200)
  await page.goto('/shakespeare/macbeth/1.1')
  await page.getByRole('button', { name: 'FIRST WITCH: speech options' }).first().click()
  await page.getByRole('menuitem', { name: 'Say this speech' }).click()
  await expect(page.locator('[id="1"]')).toHaveClass(/speaking/)
  await expect(page.locator('[id="2"]')).toHaveClass(/speaking/)
  await expect(page.locator('[id="1"]')).not.toHaveClass(/speaking/)
  await expect.poll(async () => (await spoken(page)).map(s => s.text)).toEqual(['When shall we three meet again?', 'In thunder, lightning, or in rain?'])
  await expect(page.locator('.speaking')).toHaveCount(0)
})

test('plays the whole scene, never a stage direction, and stops', async ({ page, viewport }) => {
  await fakeSpeech(page, 300)
  await page.goto('/shakespeare/macbeth/1.7')
  const play = isPhone(viewport?.width) ? page.getByRole('button', { name: 'Say it: play these lines' }) : page.getByRole('button', { name: 'Play' })
  await play.click()
  await expect.poll(async () => (await spoken(page)).length).toBeGreaterThan(1)
  const stop = isPhone(viewport?.width) ? page.getByRole('button', { name: 'Stop reading' }) : page.getByRole('button', { name: 'Stop' })
  await stop.click()
  const said = (await spoken(page)).map(s => s.text)
  expect(said[0]).toBe('If it were done when tiz done, then twer well')
  expect(said.join(' ')).not.toContain('Hautboys')
  const count = said.length
  await page.waitForTimeout(700)
  expect((await spoken(page)).length).toBe(count)
  await expect(page.locator('.speaking')).toHaveCount(0)
})

test('lets you choose a voice and speed, and remembers them', async ({ page }) => {
  await fakeSpeech(page)
  await page.goto('/shakespeare/macbeth/1.7')
  await page.getByRole('button', { name: /Change voice/ }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('group', { name: 'British English' })).toBeVisible()
  // Shakespeare's preferred accent is listed first.
  await expect(dialog.locator('fieldset legend').first()).toHaveText('British English')
  await expect(dialog.getByRole('radio', { name: /Daniel/ })).toBeChecked()
  await expectNoAxeViolations(page)
  await dialog.getByRole('radio', { name: /Samantha/ }).check()
  await dialog.getByRole('button', { name: /faster/ }).click()
  await page.keyboard.press('Escape')
  // Wait for the browser to commit both settings before reloading.
  await expect.poll(() => page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('utenat')
    open.onsuccess = () => {
      const store = open.result.transaction('settings').objectStore('settings')
      const voice = store.get('voiceByLibrary')
      const rate = store.get('voiceRate')
      rate.onsuccess = () => { open.result.close(); resolve([voice.result?.value?.shakespeare, rate.result?.value]) }
    }
  }))).toEqual(['us-local', 0.95])
  await page.reload()
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await page.getByRole('menuitem', { name: 'Say this line' }).click()
  await expect.poll(() => spoken(page)).toEqual([expect.objectContaining({ voiceId: 'us-local', rate: 0.95 })])
})

test('keeps online voices off until they are allowed', async ({ page }) => {
  await fakeSpeech(page)
  await page.goto('/shakespeare/macbeth/1.7')
  await page.getByRole('button', { name: /Change voice/ }).first().click()
  const dialog = page.getByRole('dialog')
  const online = dialog.getByRole('radio', { name: /Google UK English Female/ })
  await expect(online).toBeDisabled()
  await expect(dialog.getByText('Online: sends the text to the voice’s maker')).toBeVisible()
  await dialog.getByRole('checkbox', { name: /Allow online voices/ }).check()
  await expect(online).toBeEnabled()
  await expect(dialog.getByRole('checkbox', { name: /my own texts/ })).not.toBeChecked()
})

test('previews a voice with the preview sentence', async ({ page }) => {
  await fakeSpeech(page)
  await page.goto('/shakespeare/macbeth/1.7')
  await page.getByRole('button', { name: /Change voice/ }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Preview Thomas' }).click()
  await expect.poll(() => spoken(page)).toEqual([expect.objectContaining({ voiceId: 'fr-local', text: expect.stringContaining('tiz done') })])
})

test('never speaks without a permitted voice: no voices yet, or only online ones', async ({ page, viewport }) => {
  await fakeSpeech(page, 150, [])
  await page.goto('/shakespeare/macbeth/1.7')
  const play = isPhone(viewport?.width) ? page.getByRole('button', { name: 'Say it: play these lines' }) : page.getByRole('button', { name: 'Play' })
  await play.click()
  await expect(page.getByRole('alert').filter({ hasText: /voices are still loading/i, visible: true })).toBeVisible()
  expect(await spoken(page)).toEqual([])
})

test('does not fall back to an online voice when no device voice exists', async ({ page, viewport }) => {
  await fakeSpeech(page, 150, [VOICES[3]!])
  await page.goto('/shakespeare/macbeth/1.7')
  const play = isPhone(viewport?.width) ? page.getByRole('button', { name: 'Say it: play these lines' }) : page.getByRole('button', { name: 'Play' })
  await play.click()
  await expect(page.getByRole('alert').filter({ hasText: /No voice on this device can be used/, visible: true })).toBeVisible()
  expect(await spoken(page)).toEqual([])
})

test('switches between two voices when the speaker changes', async ({ page }) => {
  await fakeSpeech(page)
  await page.goto('/shakespeare/macbeth/1.1')
  await page.locator('[id="5"]').waitFor()
  // Select lines 1 to 5, then Play reads them.
  await page.evaluate(() => {
    const range = document.createRange()
    range.setStartBefore(document.querySelector('[id="1"] .t')!)
    range.setEndAfter(document.querySelector('[id="5"] .t')!)
    getSelection()!.removeAllRanges()
    getSelection()!.addRange(range)
  })
  const isPhone = (page.viewportSize()?.width ?? 1440) < 900
  await (isPhone ? page.getByRole('button', { name: 'Say it: play these lines' }) : page.getByRole('button', { name: 'Play' })).click()
  // First Witch (1–2) in the first voice, Second Witch (3–4) in the second, Third Witch (5) back to the first.
  await expect.poll(async () => (await spoken(page)).map(s => s.voiceId)).toEqual(['gb-local', 'gb-local', 'us-local', 'us-local', 'gb-local'])
})

test('reads in one voice when switching is turned off', async ({ page }) => {
  await fakeSpeech(page)
  await page.goto('/shakespeare/macbeth/1.1')
  await page.getByRole('button', { name: /Change voice/ }).first().click()
  await page.getByRole('dialog').getByRole('checkbox', { name: /Switch voices/ }).uncheck()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'SECOND WITCH: speech options' }).first().click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'FIRST WITCH: speech options' }).first().click()
  await page.getByRole('menuitem', { name: 'Say this speech' }).click()
  await expect.poll(async () => (await spoken(page)).map(s => s.voiceId)).toEqual(['gb-local', 'gb-local'])
})

test('by default the two voices are British, one male and one female', async ({ page }) => {
  await fakeSpeech(page, 150, [
    { id: 'oliver', name: 'Oliver', lang: 'en-GB', local: true },
    { id: 'fiona', name: 'Fiona', lang: 'en-GB', local: true },
    { id: 'daniel', name: 'Daniel (Enhanced)', lang: 'en-GB', local: true },
    { id: 'serena', name: 'Serena', lang: 'en-GB', local: true },
    { id: 'samantha', name: 'Samantha', lang: 'en-US', local: true },
  ])
  await page.goto('/shakespeare/macbeth/1.1')
  await page.locator('[id="5"]').waitFor()
  await page.evaluate(() => {
    const range = document.createRange()
    range.setStartBefore(document.querySelector('[id="1"] .t')!)
    range.setEndAfter(document.querySelector('[id="5"] .t')!)
    getSelection()!.removeAllRanges()
    getSelection()!.addRange(range)
  })
  const isPhone = (page.viewportSize()?.width ?? 1440) < 900
  await (isPhone ? page.getByRole('button', { name: 'Say it: play these lines' }) : page.getByRole('button', { name: 'Play' })).click()
  // Voice 1 is Daniel (male, first preference), voice 2 Serena (female): both British, never two of a kind.
  await expect.poll(async () => (await spoken(page)).map(s => s.voiceId)).toEqual(['daniel', 'daniel', 'serena', 'serena', 'daniel'])
})
