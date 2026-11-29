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
  // Each line's clip is one recording, its own, as long as the line; of a kind that plays everywhere.
  const clips = await page.evaluate(() => new Promise<{ size: number, mime: string, ms: number, inside: number }[]>((resolve) => {
    const q = indexedDB.open('utenat')
    q.onsuccess = () => {
      const r = q.result.transaction('recordings').objectStore('recordings').getAll()
      r.onsuccess = () => resolve(Promise.all(r.result.map(async (x: { audio: Blob, mime: string, ms: number }) => {
        const text = new TextDecoder('latin1').decode(await x.audio.arrayBuffer())
        return { size: x.audio.size, mime: x.mime, ms: x.ms, inside: text.split(/\x1A\x45\xDF\xA3|ftyp/).length - 1 }
      })))
    }
  }))
  for (const c of clips) {
    expect(c.inside).toBe(1)
    expect(c.ms).toBeGreaterThan(500)
    expect(c.size / c.ms).toBeLessThan(8)
  }
  if (await page.evaluate(() => MediaRecorder.isTypeSupported('audio/mp4;codecs=mp4a.40.2'))) for (const c of clips) expect(c.mime).toContain('mp4a')

  // Say it plays your clips, not the device voice.
  await page.goto(url)
  const phone = (page.viewportSize()?.width ?? 1440) < 900
  await (phone ? page.getByRole('button', { name: 'Say it: play these lines' }) : page.getByRole('button', { name: 'Play', exact: true })).click()
  await expect.poll(() => page.evaluate(() => ((window as unknown as { __utenatSpoken?: { voiceId?: string }[] }).__utenatSpoken ?? []).map(s => s.voiceId)[0])).toBe('recording')
})

test('a recitation from memory is compared with the text, then gone', async ({ page, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'The fake microphone is a Chromium flag')
  const url = await learnOpening(page)
  const outgoing: string[] = []
  page.on('request', r => (r.method() !== 'GET' || (!r.url().startsWith(baseURL!) && !r.url().startsWith('blob:'))) && outgoing.push(r.url()))
  await page.goto(`${url}/compare`)
  const panel = page.getByRole('region', { name: 'Compare' })
  await expect(panel).toHaveCount(1)
  const text = page.getByRole('main')
  await expect(text).toContainText('The text is hidden.')
  await expect(text).not.toContainText('assassination')
  await expectNoAxeViolations(page)
  await panel.getByRole('button', { name: 'Record from memory' }).click()
  await expect(panel.getByRole('status')).toHaveText('Recording')
  await expect(text).not.toContainText('assassination')
  await page.waitForTimeout(3000)
  await page.keyboard.press('Escape')

  // The text is shown, and the line heard moves on by itself.
  await expect(text).toContainText('assassination')
  const row = (n: string) => page.locator(`[id="${n}"]`)
  await panel.getByRole('button', { name: 'Listen', exact: true }).click()
  await expect(row('1')).toHaveClass(/speaking/)
  await expect(row('2')).toHaveClass(/speaking/)
  await expect(row('1')).not.toHaveClass(/speaking/)
  // Put right by hand, with the arrow keys too.
  await panel.getByRole('button', { name: 'Pause' }).or(panel.getByRole('button', { name: 'Listen', exact: true })).click()
  await panel.getByRole('button', { name: '← Line back' }).click()
  await expect(row('1')).toHaveClass(/speaking/)
  await page.keyboard.press('ArrowRight')
  await expect(row('2')).toHaveClass(/speaking/)
  await expectNoAxeViolations(page)
  const wait = page.waitForEvent('download')
  await panel.getByRole('button', { name: 'Save the audio' }).click()
  expect((await wait).suggestedFilename()).toMatch(/\.(webm|m4a)$/)

  // Nothing is stored or sent, and leaving forgets it.
  const kept = await page.evaluate(() => new Promise<number>((done) => {
    const q = indexedDB.open('utenat')
    q.onsuccess = () => {
      const r = q.result.transaction('recordings').objectStore('recordings').count()
      r.onsuccess = () => done(r.result)
    }
  }))
  expect(kept).toBe(0)
  expect(outgoing).toEqual([])
  await page.reload()
  await expect(panel.getByRole('button', { name: 'Record from memory' })).toBeVisible()
  await expect(text).not.toContainText('assassination')
})

test('leaving Compare while it records lets the microphone go', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The fake microphone is a Chromium flag')
  await page.addInitScript(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    const w = window as unknown as { __mic: MediaStreamTrack[] }
    w.__mic = []
    navigator.mediaDevices.getUserMedia = async (c) => {
      const s = await real(c)
      w.__mic.push(...s.getTracks())
      return s
    }
  })
  const url = await learnOpening(page)
  await page.goto(`${url}/compare`)
  await page.getByRole('button', { name: 'Record from memory' }).click()
  await expect(page.getByRole('region', { name: 'Compare' }).getByRole('status')).toHaveText('Recording')
  await page.getByRole('navigation', { name: 'Practice' }).filter({ visible: true }).getByRole('link', { name: 'Hide', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __mic: MediaStreamTrack[] }).__mic.map(t => t.readyState))).toEqual(['ended'])
})

test('a clip stored with the one before it in front is put right when it is next read', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The fake microphone is a Chromium flag')
  const url = await learnOpening(page)
  await page.goto(`${url}/record`)
  const panel = page.getByRole('region', { name: 'Record' }).filter({ visible: true })
  await panel.getByRole('button', { name: 'Record your reading', exact: true }).click()
  await page.waitForTimeout(700)
  await page.keyboard.press('Space')
  await page.waitForTimeout(700)
  await panel.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(panel).toContainText('2 of 2 lines recorded')
  const sizes = () => page.evaluate(() => new Promise<number[]>((resolve) => {
    const q = indexedDB.open('utenat')
    q.onsuccess = () => {
      const r = q.result.transaction('recordings').objectStore('recordings').getAll()
      r.onsuccess = () => resolve(r.result.map((x: { audio: Blob }) => x.audio.size))
    }
  }))
  const good = await sizes()
  // As it was stored before: the first clip, then the second, in one.
  await page.evaluate(() => new Promise<void>((resolve) => {
    const q = indexedDB.open('utenat')
    q.onsuccess = () => {
      const s = q.result.transaction('recordings', 'readwrite').objectStore('recordings')
      const r = s.getAll()
      r.onsuccess = () => {
        const [a, b] = r.result as { audio: Blob, mime: string }[]
        s.put({ ...b, audio: new Blob([a!.audio, b!.audio], { type: b!.mime }) }).onsuccess = () => resolve()
      }
    }
  }))
  expect((await sizes())[1]).toBe(good[0]! + good[1]!)
  await page.reload()
  await expect(page.getByRole('region', { name: 'Record' }).filter({ visible: true })).toContainText('2 of 2 lines recorded')
  await expect.poll(sizes).toEqual(good)
})
