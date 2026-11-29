import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

test.use({
  reducedMotion: 'reduce',
  permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
})

const VOICES = [
  { id: 'a', name: 'Daniel', lang: 'en-GB', local: true },
  { id: 'b', name: 'Kate', lang: 'en-GB', local: true },
  { id: 'us', name: 'Alex', lang: 'en-US', local: true },
  { id: 'online', name: 'Google UK English Male', lang: 'en-GB', local: false },
]
async function voices(page: Page, ms = 60, list = VOICES) {
  await page.addInitScript(([v, t]) => {
    (window as unknown as { __UTENAT_FAKE_SPEECH__: unknown }).__UTENAT_FAKE_SPEECH__ = { voices: v, ms: t }
  }, [list, ms] as const)
}
type Spoken = { text: string, voiceId?: string, rate: number, pitch?: number }
const spoken = (page: Page) => page.evaluate(() => (window as unknown as { __utenatSpoken?: unknown[] }).__utenatSpoken ?? []) as Promise<Spoken[]>
const panel = (page: Page) => page.getByRole('region', { name: 'Rehearse' })
const drill = (page: Page) => page.locator('.drill')

const SCENE = 'ANNA: One two three.\nBEN: Four five six.\nAnd seven.\n(She waits.)\nANNA: Eight nine ten eleven twelve thirteen fourteen.\nCARL: Fifteen.\nBEN: Sixteen.'
async function scene(page: Page, part = 'BEN', text = SCENE) {
  await page.goto('/mine/new')
  await page.getByRole('textbox', { name: 'Title' }).fill('A scene')
  await page.getByRole('textbox', { name: 'The text' }).fill(text)
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await expect(page).toHaveURL(/\/mine\/[a-z0-9]{8}$/)
  if ((page.viewportSize()?.width ?? 1440) < 900) await page.locator('header').getByRole('button').filter({ visible: true }).first().click()
  await page.getByRole('link', { name: 'Rehearse this →' }).filter({ visible: true }).click()
  await expect(page).toHaveURL(/\/rehearse\//)
  await panel(page).getByLabel('Your part').selectOption({ label: await panel(page).getByLabel('Your part').locator('option', { hasText: new RegExp(`^${part} `) }).innerText() })
  await expect(page).toHaveURL(/part=/)
}

test('a scene of a play: the others’ lines are given, and it stops at yours', async ({ page }) => {
  await voices(page)
  await page.goto('/shakespeare/macbeth/rehearse/1.7')
  await panel(page).getByLabel('Your part').selectOption({ index: 2 })
  await expect(page).toHaveURL(/part=/)
  await expectNoAxeViolations(page)
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await expect(panel(page).getByRole('status')).toHaveText('Listen for your cue')
  await expectNoAxeViolations(page)
  await expect(panel(page).getByRole('status')).toContainText('your line', { timeout: 20_000 })
  await expect(drill(page).locator('.line.current').first()).toBeInViewport()
  await expectNoAxeViolations(page)
  const said = (await spoken(page)).map(s => s.text).join(' ')
  expect(said).toContain('done')
  await page.reload()
  await expect(panel(page).getByRole('button', { name: 'Start' })).toBeVisible()
})

test('your lines are hidden until said, given a few words at a time by Line!, and never spoken', async ({ page }) => {
  await voices(page)
  await scene(page)
  await expect(drill(page)).toContainText('One two three.')
  await expect(drill(page)).not.toContainText('Four')
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await expect(panel(page).getByRole('status')).toHaveText('BEN: your line')
  await panel(page).getByRole('button', { name: 'Line!' }).click()
  await expect(drill(page)).toContainText('Four five six')
  await expect(drill(page)).not.toContainText('seven')
  await panel(page).getByRole('button', { name: 'Line!' }).click()
  await expect(drill(page)).toContainText('And seven')
  await expect(panel(page).getByRole('button', { name: 'Line!' })).toBeEnabled()
  // Both lines are one speech: one press.
  await panel(page).getByRole('button', { name: 'I’ve said it' }).click()
  await expect(panel(page).getByText('Your speech 2 of 2')).toBeVisible()
  await expect(panel(page).getByRole('status')).toHaveText('BEN: your line')
  await panel(page).getByRole('button', { name: 'I’ve said it' }).click()
  await expect(panel(page).getByRole('status')).toContainText('The end. Line! was pressed 2 times.')
  await expect(drill(page)).toContainText('Sixteen')
  const s = await spoken(page)
  expect(s.map(x => x.text)).toEqual(['One two three.', 'Eight nine ten eleven twelve thirteen fourteen.', 'Fifteen.'])
  // Anna keeps her voice, Carl has another, and neither is an online one.
  expect(s[0]!.voiceId).toBe(s[1]!.voiceId)
  expect(s[2]!.voiceId).not.toBe(s[0]!.voiceId)
  expect(s.every(x => x.voiceId !== 'online')).toBe(true)
})

test('with one voice on the device, two speakers still differ', async ({ page }) => {
  await voices(page, 40, [VOICES[2]!])
  await scene(page)
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await panel(page).getByRole('button', { name: 'I’ve said it' }).click()
  await expect(panel(page).getByText('Your speech 2 of 2')).toBeVisible()
  const s = await spoken(page)
  expect(s[2]!.pitch).not.toBe(s[0]!.pitch)
})

test('a joke voice is never cast, even where there is no other to spare', async ({ page }) => {
  await voices(page, 40, [VOICES[2]!, { id: 'joke', name: 'Bubbles', lang: 'en-US', local: true }, { id: 'real', name: 'Zoe', lang: 'en-US', local: true }])
  await scene(page)
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await panel(page).getByRole('button', { name: 'I’ve said it' }).click()
  await expect(panel(page).getByText('Your speech 2 of 2')).toBeVisible()
  expect(new Set((await spoken(page)).map(x => x.voiceId))).not.toContain('joke')
})

test('a cue-only run gives the last words before each of your lines', async ({ page }) => {
  await voices(page)
  await scene(page)
  await panel(page).getByLabel('What is given').selectOption('cue')
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await panel(page).getByRole('button', { name: 'I’ve said it' }).click()
  await expect(panel(page).getByText('Your speech 2 of 2')).toBeVisible()
  expect((await spoken(page)).map(x => x.text)).toEqual(['One two three.', 'Fifteen.'])
  await panel(page).getByRole('button', { name: 'Stop' }).click()
  await panel(page).getByLabel('Your part').selectOption('CARL')
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await expect(panel(page).getByRole('status')).toHaveText('CARL: your line')
  expect((await spoken(page)).at(-1)!.text).toBe('ten eleven twelve thirteen fourteen.')
})

test('only your lines: nothing is spoken', async ({ page }) => {
  await voices(page)
  await scene(page)
  await panel(page).getByLabel('What is given').selectOption('mine')
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await panel(page).getByRole('button', { name: 'I’ve said it' }).click()
  await panel(page).getByRole('button', { name: 'I’ve said it' }).click()
  await expect(panel(page).getByRole('status')).toContainText('You did it without a prompt.')
  expect(await spoken(page)).toEqual([])
})

test('silent, it needs no voice: the cues are there to read', async ({ page }) => {
  await voices(page, 60, [])
  await scene(page)
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await expect(panel(page).getByRole('alert')).toContainText('No voice on this device')
  await panel(page).getByRole('button', { name: 'Stop' }).click()
  await panel(page).getByLabel('Say the other parts aloud').uncheck()
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await expect(panel(page).getByRole('status')).toHaveText('BEN: your line')
})

test('started before the browser has loaded its voices, it waits for them', async ({ page }) => {
  await voices(page, 40, [])
  await scene(page)
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await page.waitForTimeout(600)
  await expect(panel(page).getByRole('alert')).toHaveCount(0)
  expect(await spoken(page)).toEqual([])
  await page.evaluate((v) => {
    (window as unknown as { __UTENAT_FAKE_SPEECH__: { voices: unknown } }).__UTENAT_FAKE_SPEECH__.voices = v
  }, VOICES)
  await expect(panel(page).getByRole('status')).toHaveText('BEN: your line')
  expect((await spoken(page)).map(x => x.text)).toEqual(['One two three.'])
})

test('timed, it goes on by itself; paused, it does not', async ({ page }) => {
  await voices(page, 30)
  await scene(page)
  await panel(page).getByLabel('After my line').selectOption('time')
  await panel(page).getByLabel(/My pace/).fill('2')
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await expect(panel(page).getByRole('status')).toHaveText('BEN: your line')
  await panel(page).getByRole('button', { name: 'Pause' }).click()
  await page.waitForTimeout(3500)
  await expect(panel(page).getByRole('status')).toHaveText('Paused')
  await expect(panel(page).getByText('Your speech 1 of 2')).toBeVisible()
  await panel(page).getByRole('button', { name: 'Go on' }).click()
  await expect(panel(page).getByRole('status')).toContainText('The end.', { timeout: 15_000 })
})

test('by keyboard: go on, line, back, pause', async ({ page }) => {
  await voices(page)
  await scene(page)
  await panel(page).getByRole('button', { name: 'Start' }).focus()
  await page.keyboard.press('Enter')
  await expect(panel(page).getByRole('status')).toHaveText('BEN: your line')
  await page.keyboard.press('l')
  await expect(drill(page)).toContainText('Four five six')
  await page.keyboard.press('Space')
  await expect(panel(page).getByText('Your speech 2 of 2')).toBeVisible()
  await expect(panel(page).getByRole('status')).toHaveText('BEN: your line')
  // Back gives the cue again.
  await page.keyboard.press('b')
  await expect.poll(async () => (await spoken(page)).filter(s => s.text === 'Fifteen.').length).toBe(2)
  await expect(panel(page).getByRole('status')).toHaveText('BEN: your line')
  await page.keyboard.press('Escape')
  await expect(panel(page).getByRole('status')).toHaveText('Paused')
  await page.keyboard.press('Space')
  await expect(panel(page).getByRole('status')).toHaveText('BEN: your line')
})

test('leaving stops the voice at once', async ({ page }) => {
  await voices(page, 400)
  await scene(page, 'CARL')
  await panel(page).getByRole('button', { name: 'Start' }).click()
  await page.getByRole('link', { name: '← Back to the text' }).click()
  await expect(page).toHaveURL(/\/mine\/[a-z0-9]{8}(\/1)?$/)
  const n = (await spoken(page)).length
  await page.waitForTimeout(1200)
  expect((await spoken(page)).length).toBe(n)
})

test('Drill my lines makes one passage of the scene, learned as the part', async ({ page }) => {
  await voices(page)
  await scene(page)
  const url = page.url()
  await panel(page).getByRole('button', { name: 'Drill my lines' }).click()
  await expect(page).toHaveURL(/\/learn\/[a-z0-9]{8}$/)
  const passage = page.url()
  await page.goto(`${passage}/recite`)
  await page.locator('.cursor').waitFor()
  await expect(page.locator('.caption').filter({ visible: true })).toContainText('of 3')
  await page.goto(url)
  await panel(page).getByRole('button', { name: 'Drill my lines' }).click()
  await expect(page).toHaveURL(passage)
})

test('a text with no speakers has nothing to rehearse', async ({ page }) => {
  await page.goto('/milton/paradise-lost/1')
  await page.locator('[id="1"]').waitFor()
  await expect(page.getByRole('link', { name: /^Rehearse/ })).toHaveCount(0)
  await page.goto('/milton/paradise-lost/rehearse/1')
  await expect(page.getByText('There is no scene to rehearse here.')).toBeVisible()
})

test.describe('with a microphone', () => {
  test('the others’ lines can be recorded, and are then heard in place of a voice', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'The fake microphone is a Chromium flag')
    await voices(page)
    await scene(page)
    const url = page.url()
    await panel(page).getByRole('button', { name: 'Drill my lines' }).click()
    await expect(page).toHaveURL(/\/learn\/[a-z0-9]{8}$/)
    await page.goto(`${page.url()}/record`)
    const rec = page.getByRole('region', { name: 'Record' }).filter({ visible: true })
    await expect(rec).toContainText('0 of 3 lines')
    await rec.getByRole('combobox').selectOption('others')
    await expect(rec).toContainText('0 of 3 lines')
    // At the foot of the page nothing is under the panel.
    await page.evaluate(() => scrollTo(0, 1e6))
    await expectNoAxeViolations(page)
    expect((await rec.boundingBox())!.height).toBeLessThanOrEqual(page.viewportSize()!.height)
    await rec.getByRole('button', { name: /^Record One two three/ }).or(rec.getByRole('button', { name: /One two three\. again$/ })).click()
    await page.waitForTimeout(500)
    await rec.getByRole('button', { name: 'Done', exact: true }).click()
    await expect(rec).toContainText('1 of 3 lines')
    await page.goto(url)
    await expect(panel(page)).toContainText('1 of the others’ lines will be heard in your recording.')
    await panel(page).getByRole('button', { name: 'Start' }).click()
    await expect(panel(page).getByRole('status')).toHaveText('BEN: your line', { timeout: 10_000 })
    expect((await spoken(page)).map(s => s.voiceId)).toEqual(['recording'])
  })
})

test('a Fountain screenplay is read, rehearsed, and saved as it was', async ({ page }) => {
  const F = 'Title: The Kitchen\nAuthor: A. Writer\n\nINT. KITCHEN - DAY\n\nAnna waits.\n\nBEN\n(low)\nI *came*.\n\nANNA (CONT\'D)\nYes.\n'
  await voices(page)
  await page.goto('/mine/new')
  await page.locator('input[type="file"]').setInputFiles({ name: 'kitchen.fountain', mimeType: '', buffer: Buffer.from(F) })
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('The Kitchen')
  await expect(page.getByRole('textbox', { name: 'Author' })).toHaveValue('A. Writer')
  await expect(page.getByRole('checkbox', { name: /written in Fountain/ })).toBeChecked()
  await expect(page.getByRole('region', { name: 'How it will look' }).locator('.who')).toHaveText(['BEN', 'ANNA'])
  await expectNoAxeViolations(page)
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save as a file (.fountain)' }).click()
  const d = await wait
  expect(d.suggestedFilename()).toBe('The Kitchen (A. Writer).fountain')
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await expect(page).toHaveURL(/\/mine\/[a-z0-9]{8}$/)
  await expect(page.getByText('I came.')).toBeVisible()
  await page.goto(`${page.url()}/rehearse/1`)
  await expect(panel(page).getByLabel('Your part').locator('option')).toHaveText(['Choose a part', 'BEN (1)', 'ANNA (1)'])
})

test('the page fits a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await voices(page, 5000)
  await page.goto('/shakespeare/macbeth/rehearse/1.7?part=Macbeth_Mac')
  await panel(page).getByRole('button', { name: 'Start' }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await expect(drill(page).locator('.line.current').first()).toBeInViewport()
})
