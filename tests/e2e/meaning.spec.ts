import { readFileSync } from 'node:fs'
import { expect, test, type Page, type Route } from '@playwright/test'
import { expectNoAxeViolations } from './axe'

// Modern meaning is asked of the reader's own provider with the reader's own key. These
// tests never reach a provider: each API is answered by a fixed reply, with the CORS
// headers a real provider sends, so the browser's checks (and the CSP) still apply.

test.use({ reducedMotion: 'reduce' })

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
type Seen = { body: Record<string, unknown>, headers: Record<string, string> }

async function fakeAnthropic(page: Page, seen: Seen[], status = 200) {
  await page.route('https://api.anthropic.com/**', async (route: Route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    seen.push({ body: route.request().postDataJSON(), headers: await route.request().allHeaders() })
    if (status !== 200) return route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }) })
    await route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'end_turn', stop_sequence: null,
        content: [{ type: 'text', text: 'Is it better to live or to die? That is what I have to decide.' }],
        usage: { input_tokens: 1200, output_tokens: 300 },
      }),
    })
  })
}

async function fakeOpenAI(page: Page, seen: Seen[]) {
  await page.route('https://api.openai.com/**', async (route: Route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    seen.push({ body: route.request().postDataJSON(), headers: await route.request().allHeaders() })
    await route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'application/json',
      body: JSON.stringify({ choices: [{ message: { content: 'Should I go on living, or not?' } }], usage: { prompt_tokens: 1000, completion_tokens: 200 } }),
    })
  })
}

/** Selects "To be or not to be" in Hamlet 3.1 and opens Modern meaning from the selection bar. */
async function askAboutToBe(page: Page) {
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
      r.setEnd(n, i + 'To be or not to be'.length)
      getSelection()!.removeAllRanges()
      getSelection()!.addRange(r)
      n.parentElement!.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
      return
    }
  })
  await page.getByRole('toolbar', { name: 'Selection' }).getByRole('button', { name: 'Modern meaning' }).click()
}

async function saveKey(page: Page, provider: 'Anthropic' | 'OpenAI', key: string) {
  await page.goto('/settings')
  await page.getByRole('radio', { name: provider }).check()
  await page.getByLabel(`${provider} API key`).fill(key)
  await page.getByRole('button', { name: 'Save key' }).click()
  await expect(page.getByText(`Your ${provider} key is saved in this browser.`)).toBeVisible()
}

test('with no key, Modern meaning warns and points to Settings, and calls no one', async ({ page }) => {
  const seen: Seen[] = []
  await fakeAnthropic(page, seen)
  await askAboutToBe(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('uses your own Anthropic API key, and none is set in this browser')
  await dialog.getByRole('link', { name: 'Open Settings →' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  expect(seen).toEqual([])
})

test('with an Anthropic key, it asks the cheapest model on that key, shows the meaning, and counts the cost', async ({ page }) => {
  const seen: Seen[] = []
  await fakeAnthropic(page, seen)
  await saveKey(page, 'Anthropic', 'sk-ant-test-key')
  await askAboutToBe(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Is it better to live or to die?')).toBeVisible()
  await expect(dialog.getByText(/Claude Haiku 5\.5 \(Anthropic\), on your API key/)).toBeVisible()
  expect(seen).toHaveLength(1)
  // The SDK sends the key as a bearer token, and marks the call as made from a browser on purpose.
  expect(seen[0]!.headers.authorization).toBe('Bearer sk-ant-test-key')
  expect(seen[0]!.headers['anthropic-dangerous-direct-browser-access']).toBe('true')
  expect(seen[0]!.body.model).toBe('claude-haiku-5-5')
  const prompt = JSON.stringify(seen[0]!.body.messages)
  expect(prompt).toContain('HAMLET: To be or not to be')
  expect(prompt).toContain('Context before')

  await page.goto('/settings')
  const usage = page.getByRole('table')
  await expect(usage.getByRole('row', { name: /Claude Haiku 5\.5 \(Anthropic\)/ })).toContainText('1')
  // 1,200 in and 300 out at $0.10 and $0.50 per million: about $0.0003.
  await expect(usage.getByRole('row', { name: /Total/ })).toContainText('< $0.01')
})

test('with OpenAI chosen, it asks OpenAI’s cheapest model with that key', async ({ page }) => {
  const seen: Seen[] = []
  await fakeOpenAI(page, seen)
  await saveKey(page, 'OpenAI', 'sk-openai-test')
  await expect(page.getByLabel('Model')).toHaveValue('gpt-5-nano')
  await askAboutToBe(page)
  await expect(page.getByRole('dialog').getByText('Should I go on living, or not?')).toBeVisible()
  expect(seen[0]!.headers.authorization).toBe('Bearer sk-openai-test')
  expect(seen[0]!.body.model).toBe('gpt-5-nano')
})

test('a key the provider rejects says so, shows everything the provider said, and points to Settings', async ({ page }) => {
  const seen: Seen[] = []
  await fakeAnthropic(page, seen, 401)
  await saveKey(page, 'Anthropic', 'sk-ant-wrong')
  await askAboutToBe(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('Anthropic did not accept this API key. Anthropic said: “invalid x-api-key”')
  const detail = dialog.getByRole('region', { name: 'Error details' })
  await expect(detail.getByText('What Anthropic said')).toBeVisible()
  await expect(detail.locator('dd', { hasText: /^401$/ })).toBeVisible()
  await expect(detail.locator('dd', { hasText: 'authentication_error' })).toBeVisible()
  await expect(detail.locator('dd', { hasText: 'invalid x-api-key' })).toBeVisible()
  await expect(detail.locator('dd', { hasText: 'Anthropic, Claude Haiku 5.5' })).toBeVisible()
  await expect(detail.locator('pre')).toContainText('"type": "authentication_error"')
  await expect(dialog.getByRole('link', { name: 'Open Settings →' })).toBeVisible()
})

test('an OpenAI account out of credit shows OpenAI’s own code and message', async ({ page }) => {
  await page.route('https://api.openai.com/**', async (route: Route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    await route.fulfill({
      status: 429,
      headers: { ...cors, 'x-request-id': 'req_test123', 'Access-Control-Expose-Headers': 'x-request-id' },
      contentType: 'application/json',
      body: JSON.stringify({ error: { message: 'You exceeded your current quota, please check your plan and billing details.', type: 'insufficient_quota', param: null, code: 'insufficient_quota' } }),
    })
  })
  await saveKey(page, 'OpenAI', 'sk-openai-broke')
  await askAboutToBe(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('Your OpenAI account cannot pay for this request. OpenAI said: “You exceeded your current quota')
  const detail = dialog.getByRole('region', { name: 'Error details' })
  await expect(detail.locator('dd', { hasText: /^429$/ })).toBeVisible()
  await expect(detail.locator('dd', { hasText: /^insufficient_quota$/ }).first()).toBeVisible()
  await expect(detail.locator('dd', { hasText: 'req_test123' })).toBeVisible()
})

test('a provider that cannot be reached is named, with the browser’s own error', async ({ page }) => {
  await page.route('https://api.anthropic.com/**', route => route.abort('internetdisconnected'))
  await saveKey(page, 'Anthropic', 'sk-ant-offline')
  await askAboutToBe(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('Could not reach Anthropic.')
  await expect(dialog.getByRole('region', { name: 'Error details' })).toContainText('The browser could not reach the provider')
})

test('your own text is never sent without your consent, even with a key', async ({ page }) => {
  const seen: Seen[] = []
  await fakeAnthropic(page, seen)
  await saveKey(page, 'Anthropic', 'sk-ant-test-key')
  await page.goto('/mine/new')
  await page.getByRole('textbox', { name: 'Title' }).fill('Mine')
  await page.getByRole('textbox', { name: 'Author' }).fill('Me')
  await page.getByRole('textbox', { name: 'The text' }).fill('I knew these people.\nThese two people.')
  await page.getByRole('button', { name: 'Add to My texts →' }).click()
  await expect(page).toHaveURL(/\/mine\/[a-km-np-z2-9]{8}$/)
  await page.locator('[id="1"]').waitFor()
  await page.getByRole('button', { name: 'Line 1: options' }).click()
  await page.getByRole('menuitem', { name: 'Modern meaning of this line' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('off for your own texts')
  expect(seen).toEqual([])
})

test('one press turns Modern meaning off everywhere, and Settings turns it back on', async ({ page }) => {
  await askAboutToBe(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Turn Modern meaning off' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.locator('[id="65"]').click()
  await page.getByRole('button', { name: 'Line 65: options' }).click()
  await expect(page.getByRole('menuitem', { name: /Modern meaning/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.goto('/settings')
  const toggle = page.getByRole('checkbox', { name: /Modern meaning is off/ })
  await expect(toggle).not.toBeChecked()
  await toggle.check()
  await expect(page.getByRole('checkbox', { name: /Modern meaning is on/ })).toBeChecked()
})

test('the API key is never written into a backup file', async ({ page }) => {
  await saveKey(page, 'OpenAI', 'sk-secret-do-not-export') // choosing OpenAI also saves an ordinary setting
  await page.goto('/backup')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download a backup' }).click()
  const text = readFileSync((await (await download).path())!, 'utf8')
  expect(text).not.toContain('sk-secret-do-not-export')
  expect(text).toContain('meaningProvider') // ordinary settings still travel
})

test('Settings passes axe', async ({ page }) => {
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expectNoAxeViolations(page)
})

test('a key removed in one tab is gone from another open tab at once', async ({ page, context }) => {
  const seen: Seen[] = []
  await fakeAnthropic(page, seen)
  await saveKey(page, 'Anthropic', 'sk-ant-two-tabs')
  const other = await context.newPage()
  await fakeAnthropic(other, seen)
  await other.goto('/settings')
  await expect(other.getByText(/A key ending …tabs is saved/)).toBeVisible()
  await page.getByRole('button', { name: 'Remove it' }).click()
  await expect(other.getByText(/A key ending/)).toHaveCount(0)
  await askAboutToBe(other)
  await expect(other.getByRole('dialog').getByRole('alert')).toContainText('none is set in this browser')
  expect(seen).toEqual([])
})

test('an API error is always logged, with everything the provider said, and never the key', async ({ page }) => {
  const seen: Seen[] = []
  await fakeAnthropic(page, seen, 401)
  await saveKey(page, 'Anthropic', 'sk-ant-api03-loggedNeverEver123')
  await askAboutToBe(page) // the debug log is off: API errors are logged anyway
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await page.goto('/logs')
  const log = page.locator('#log')
  await expect(log).toContainText('API error (bad-key): The provider did not accept the API key.')
  await expect(log).toContainText('"status": 401')
  await expect(log).toContainText('"type": "authentication_error"')
  await expect(log).not.toContainText('invalid x-api-key') // a rejected key's message is not kept
  await expect(log).toContainText('"model": "claude-haiku-5-5"')
  const stored = await page.evaluate(() => localStorage.getItem('utenat-debug-log') ?? '')
  expect(stored).not.toContain('loggedNeverEver')
  expect(stored).not.toContain('To be or not to be') // nor any of the text
  const download = page.waitForEvent('download')
  await log.getByRole('button', { name: 'Download the log' }).click()
  expect((await download).suggestedFilename()).toMatch(/^utenat-debug-\d{4}-\d{2}-\d{2}\.json$/)
})

test('an out-of-credit error is logged with the provider’s own message', async ({ page }) => {
  await page.route('https://api.openai.com/**', async (route: Route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    await route.fulfill({ status: 429, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: { message: 'You exceeded your current quota, please check your plan and billing details.', type: 'insufficient_quota', code: 'insufficient_quota' } }) })
  })
  await saveKey(page, 'OpenAI', 'sk-openai-broke-logged')
  await askAboutToBe(page)
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await page.goto('/logs')
  const log = page.locator('#log')
  await expect(log).toContainText('API error (credit)')
  await expect(log).toContainText('You exceeded your current quota')
  await expect(log).toContainText('"code": "insufficient_quota"')
})

const savedCount = (page: Page) => page.evaluate(() => new Promise<number>((done) => {
  const q = indexedDB.open('utenat')
  q.onsuccess = () => {
    const r = q.result.transaction('confusions').objectStore('confusions').count()
    r.onsuccess = () => done(r.result)
  }
}))

test('a follow-up keeps the selection, is saved with its answer, and can be deleted', async ({ page }) => {
  const seen: Seen[] = []
  await fakeAnthropic(page, seen)
  await saveKey(page, 'Anthropic', 'sk-ant-test-key')
  await askAboutToBe(page)
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Ask about these words').fill('Who is Hamlet speaking to?')
  await dialog.getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(dialog.getByRole('list', { name: 'Follow-up questions' })).toContainText('Who is Hamlet speaking to?')
  await expect(dialog).toContainText('Kept in Settings')
  await expectNoAxeViolations(page)
  expect(seen).toHaveLength(2)
  const sent = JSON.stringify(seen[1]!.body)
  for (const part of ['HAMLET: To be or not to be', 'Is it better to live or to die?', 'Who is Hamlet speaking to?', 'Act 3, Scene 1', 'Do not reveal, hint at']) expect(sent).toContain(part)

  await page.goto('/settings')
  const shelf = page.locator('#questions')
  await expect(shelf).toContainText('asked 2 times')
  await expect(shelf.getByRole('link', { name: /Hamlet, 3\.1\.64/ })).toHaveAttribute('href', '/shakespeare/hamlet/3.1')
  await shelf.getByText('Who is Hamlet speaking to?').click()
  await expectNoAxeViolations(page)
  await shelf.getByRole('button', { name: /Delete the saved answer to: Who is/ }).click()
  await expect(shelf).toContainText('asked once')
  await shelf.getByRole('button', { name: 'Delete all saved questions' }).click()
  await shelf.getByRole('button', { name: 'Press again to delete all 1' }).click()
  await expect(shelf).toContainText('No saved questions.')
  expect(await savedCount(page)).toBe(0)
})

test('with saving off, nothing asked is kept', async ({ page }) => {
  const seen: Seen[] = []
  await fakeAnthropic(page, seen)
  await saveKey(page, 'Anthropic', 'sk-ant-test-key')
  await page.getByRole('checkbox', { name: 'Save what I ask' }).uncheck()
  await askAboutToBe(page)
  await expect(page.getByRole('dialog').getByText('Is it better to live or to die?')).toBeVisible()
  await page.waitForTimeout(400)
  expect(await savedCount(page)).toBe(0)
  await page.goto('/settings')
  await expect(page.getByRole('checkbox', { name: 'Save what I ask' })).not.toBeChecked()
})

test('a dialog closed before the answer comes keeps nothing', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>(r => (release = r))
  let replied = false
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    await held
    await route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'end_turn', stop_sequence: null, content: [{ type: 'text', text: 'Late.' }], usage: { input_tokens: 1, output_tokens: 1 } }) })
    replied = true
  })
  await saveKey(page, 'Anthropic', 'sk-ant-test-key')
  await askAboutToBe(page)
  await expect(page.getByRole('dialog').getByText('Asking Anthropic')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  release()
  await expect.poll(() => replied).toBe(true)
  await page.waitForTimeout(400)
  expect(await savedCount(page)).toBe(0)
})
