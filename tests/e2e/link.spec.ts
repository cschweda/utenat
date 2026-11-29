import { createServer, request } from 'node:http'
import type { Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test, type Browser, type Page } from '@playwright/test'
import utenat from '../../utenat.config'
import { makeRelay } from '../../relay/relay'
import { expectNoAxeViolations } from './axe'

test.use({ reducedMotion: 'reduce' })

/** Where linking is: on the page once switched on, and until then at the preview's address. */
const HERE = utenat.linkOff ? `/backup?link=${utenat.linkPreview}` : '/backup'

test('when it is switched off, there is nothing of it on the page', async ({ page }) => {
  test.skip(!utenat.linkOff, 'Switched on')
  await page.goto('/backup')
  await expect(page.getByRole('heading', { name: 'Open a backup' })).toBeVisible()
  await expect(page.getByText('Link a device')).toHaveCount(0)
  // Nor at an address that is not the preview's.
  for (const q of ['?link=', '?link', '?link=on', '?link=TRY', '?link=try&link=try']) {
    await page.goto(`/backup${q}`)
    await expect(page.getByRole('heading', { name: 'Open a backup' })).toBeVisible()
    await expect(page.getByText('Link a device')).toHaveCount(0)
  }
})

test('the preview says what it is, and is not for search engines', async ({ page }) => {
  test.skip(!utenat.linkOff || !utenat.linkPreview, 'No preview')
  await page.goto(HERE)
  await expect(page.getByRole('heading', { name: 'Link a device' })).toBeVisible()
  await expect(page.getByText('This is being tried out')).toBeVisible()
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex')
  await expectNoAxeViolations(page)
})

test.describe('linking', () => {
  test.skip(utenat.linkOff && !utenat.linkPreview, 'Switched off')

  let relay: ReturnType<typeof makeRelay>
  const servers: Server[] = []
  const listen = async (x: Server) => {
    servers.push(x)
    await new Promise<void>(r => x.listen(0, '127.0.0.1', r))
    return (x.address() as AddressInfo).port
  }
  let relayPort = 0
  test.beforeEach(async () => {
    relay = makeRelay({ ...utenat.link, origin: 'http://any', newPerAddress: 1000, wrongPerAddress: 1000 })
    relayPort = await listen(relay.server)
  })
  test.afterEach(() => {
    for (const x of servers.splice(0)) {
      x.closeAllConnections()
      x.close()
    }
  })

  /**
   * A device, with a front server of its own that does what nginx does: the site, and the relay
   * at /link/. It is a real server, so requests made as a page closes reach it. A test may alter
   * what passes, or answer itself.
   */
  type Tamper = (path: string, body: Buffer, res: ServerResponse) => Buffer | undefined
  async function device(browser: Browser, page: Page, tamper: Tamper = (_p, b) => b): Promise<Page> {
    let port = 0
    port = await listen(createServer((req, res) => {
      const toRelay = req.url!.startsWith('/link/')
      const parts: Buffer[] = []
      req.on('data', d => parts.push(d))
      req.on('end', () => {
        let body: Buffer | undefined = Buffer.concat(parts)
        if (toRelay) {
          if (req.headers.origin !== `http://127.0.0.1:${port}`) return void res.writeHead(403).end()
          if (!(body = tamper(req.url!, body, res))) return
        }
        const on = request({ host: '127.0.0.1', port: toRelay ? relayPort : utenat.dev.servePort, path: req.url, method: req.method, agent: false, headers: { ...req.headers, ...(toRelay ? { 'origin': 'http://any', 'content-length': String(body.length) } : {}), connection: 'close' } }, (r) => {
          res.writeHead(r.statusCode!, r.headers)
          r.pipe(res)
        })
        on.on('error', () => res.destroy())
        res.on('close', () => on.destroy())
        on.end(body)
      })
    }))
    const ctx = await browser.newContext({ baseURL: `http://127.0.0.1:${port}`, viewport: page.viewportSize(), reducedMotion: 'reduce', serviceWorkers: 'block' })
    return ctx.newPage()
  }
  async function learn(p: Page, line: number) {
    await p.goto('/shakespeare/macbeth/1.7')
    await p.getByRole('button', { name: `Line ${line}: options` }).click()
    await p.getByRole('menuitem', { name: 'Learn this line' }).click()
    await expect(p).toHaveURL(/\/learn\//)
  }
  const link = (p: Page) => p.getByRole('group', { name: 'Link a device' })
  async function join(a: Page, b: Page) {
    await a.goto(HERE)
    await b.goto(HERE)
    await link(a).getByRole('button', { name: 'Show a code' }).click()
    const code = (await link(a).locator('.big [aria-hidden]').textContent())!
    expect(code).toMatch(/^\d{3} \d{3}$/)
    await link(b).getByRole('button', { name: 'Type a code' }).click()
    await expect(b.getByLabel('The six digits')).toBeFocused()
    await b.getByLabel('The six digits').fill(code)
    await link(b).getByRole('button', { name: 'Link', exact: true }).click()
    return code
  }
  const numberOn = async (p: Page) => {
    await expect(link(p).getByRole('heading', { name: 'Does your other device' })).toBeVisible()
    return link(p).locator('.big [aria-hidden]').textContent()
  }

  for (const firstEmpty of [false, true]) test(`two devices bring each other up to date${firstEmpty ? ', the first with nothing' : ''}`, async ({ browser, page }) => {
    const a = await device(browser, page)
    const b = await device(browser, page)
    if (!firstEmpty) await learn(a, 1)
    await learn(b, 5)
    await a.goto(HERE)
    await expectNoAxeViolations(a)
    await join(a, b)
    const n = await numberOn(a)
    expect(await numberOn(b)).toBe(n)
    await expectNoAxeViolations(a)
    await link(a).getByRole('button', { name: 'They match', exact: true }).click()
    await expect(link(a).getByText('Now press')).toBeVisible()
    await expectNoAxeViolations(a)
    await link(b).getByRole('button', { name: 'They match', exact: true }).click()
    await expect(link(a).getByText('1 new passage')).toBeVisible()
    await expect(link(a).getByText('has received everything')).toBeVisible()
    await expect(link(b).getByText('has received everything')).toBeVisible()
    await expectNoAxeViolations(a)
    await link(a).getByRole('button', { name: 'Add', exact: true }).click()
    await expect(a.getByRole('status').filter({ hasText: 'Added: 1 new passage' })).toBeVisible()
    if (firstEmpty) {
      await link(b).getByRole('button', { name: 'Done' }).click()
      await expect(link(b).getByText('Nothing was changed on this device.')).toBeVisible()
    }
    else {
      await link(b).getByRole('button', { name: 'Add', exact: true }).click()
      await expect(b.getByRole('status').filter({ hasText: 'Added: 1 new passage' })).toBeVisible()
      await b.goto('/')
      await expect(b.getByTestId('progress-macbeth')).toHaveText('2 passages saved')
    }
    await expect.poll(() => relay.held()).toBe(0)
  })

  test('numbers that do not match end it for both, with nothing sent', async ({ browser, page }) => {
    const sizes: number[] = []
    const a = await device(browser, page, (p, b) => (p === '/link/send' && sizes.push(b.length), b))
    const b = await device(browser, page)
    await learn(a, 1)
    await join(a, b)
    await numberOn(a)
    await numberOn(b)
    await link(a).getByRole('button', { name: 'They match', exact: true }).click()
    await link(b).getByRole('button', { name: 'They do not match' }).click()
    await expect(link(b).getByText('This device sent nothing, and nothing was changed on it.')).toBeVisible()
    await expect(link(a).getByRole('alert')).toContainText('The other device ended the link')
    await expect(link(a).getByRole('button', { name: 'Show a code' })).toBeVisible()
    // The promise, the key, and the yes.
    expect(sizes).toEqual([32, 81, 17])
  })

  test('a piece altered on the way ends it, and nothing is added', async ({ browser, page }) => {
    let n = 0
    const a = await device(browser, page, (p, b) => {
      if (p !== '/link/send' || ++n < 5) return b
      const c = Buffer.from(b)
      c[20]! ^= 1
      return c
    })
    const b = await device(browser, page)
    await learn(a, 1)
    await join(a, b)
    await numberOn(a)
    await numberOn(b)
    await link(a).getByRole('button', { name: 'They match', exact: true }).click()
    await link(b).getByRole('button', { name: 'They match', exact: true }).click()
    await expect(link(b).getByRole('alert')).toContainText('What arrived was not what the other device sent')
    await b.goto('/')
    await expect(b.getByTestId('progress-macbeth')).toHaveText('Nothing saved yet')
  })

  test('a wrong code says so, and can be put right; a used one cannot be used again', async ({ browser, page }) => {
    const a = await device(browser, page)
    const b = await device(browser, page)
    const c = await device(browser, page)
    await b.goto(HERE)
    await link(b).getByRole('button', { name: 'Type a code' }).click()
    await b.getByLabel('The six digits').fill('12')
    await b.keyboard.press('Enter')
    await expect(link(b).getByRole('alert')).toHaveText('A code is six digits.')
    await b.getByLabel('The six digits').fill('000 000')
    await b.keyboard.press('Enter')
    await expect(link(b).getByRole('alert')).toContainText('That code is wrong')
    await expect(b.getByLabel('The six digits')).toBeFocused()
    await expectNoAxeViolations(b)
    const code = await join(a, b)
    await numberOn(b)
    await c.goto(HERE)
    await link(c).getByRole('button', { name: 'Type a code' }).click()
    await c.getByLabel('The six digits').fill(code)
    await c.keyboard.press('Enter')
    await expect(link(c).getByRole('alert')).toContainText('already used')
    // Leaving the page ends it for the other.
    await b.goto('/')
    await expect(link(a).getByRole('alert')).toContainText('The other device ended the link')
  })

  test('without a relay, linking says so and everything else works', async ({ browser, page }) => {
    let answer = 'app'
    const a = await device(browser, page, (_p, _b, res) => {
      if (answer === 'down') res.destroy()
      else if (answer === 'fails') res.writeHead(502, { 'content-type': 'text/html' }).end('<html></html>')
      else if (answer === 'missing') res.writeHead(404, { 'content-type': 'text/html' }).end('')
      else if (answer === 'rubbish') res.writeHead(200, { 'content-type': 'application/json' }).end('{"code":"<b>","link":[]}')
      else res.writeHead(200, { 'content-type': 'text/html' }).end('<html></html>')
      return undefined
    })
    for (answer of ['app', 'down', 'fails', 'missing', 'rubbish']) {
      await a.goto(HERE)
      await link(a).getByRole('button', { name: 'Show a code' }).click()
      await expect(link(a).getByRole('alert')).toContainText('Linking is not available just now.')
      await link(a).getByRole('button', { name: 'Type a code' }).click()
      await a.getByLabel('The six digits').fill('123456')
      await a.keyboard.press('Enter')
      await expect(link(a).getByRole('alert')).toContainText('Linking is not available just now.')
    }
    await expect(a.getByRole('button', { name: 'Download a backup' })).toBeEnabled()
  })

  test('a code that is canceled cannot be used', async ({ browser, page }) => {
    const a = await device(browser, page)
    await a.goto(HERE)
    await link(a).getByRole('button', { name: 'Show a code' }).click()
    await expect(link(a).locator('.big')).toBeVisible()
    await link(a).getByRole('button', { name: 'Cancel' }).click()
    await expect(link(a).getByText('Canceled. Nothing was sent.')).toBeVisible()
    await expect.poll(() => relay.open()).toBe(0)
  })

  test('a press meant for Cancel does nothing on the screen that takes its place', async ({ browser, page }) => {
    const a = await device(browser, page)
    const b = await device(browser, page)
    await join(a, b)
    await numberOn(a)
    const n = await link(a).getByRole('button').count()
    expect(n).toBe(2)
    // At once, wherever it lands.
    for (const name of ['They match', 'They do not match']) {
      const r = await link(a).getByRole('button', { name, exact: true }).evaluate((x: HTMLButtonElement) => {
        const off = x.disabled
        x.click()
        return off
      })
      expect(r).toBe(true)
    }
    await expect(link(a).getByRole('heading', { name: 'Does your other device' })).toBeFocused()
  })

  test('a page shown again after it was left has no link, and nothing to press in one', async ({ browser, page }) => {
    const a = await device(browser, page)
    const b = await device(browser, page)
    await join(a, b)
    await numberOn(a)
    await a.evaluate(() => dispatchEvent(new Event('pagehide')))
    await expect(link(a).getByRole('button', { name: 'Show a code' })).toBeVisible()
    await expect(link(a).getByRole('alert')).toContainText('The link ended when this page was left.')
    await expect(link(b).getByRole('alert')).toContainText('The other device ended the link')
  })

  test('an answer that never ends, or is too large, can be stopped', async ({ browser, page }) => {
    let closed = 0
    const a = await device(browser, page, (path, b, res) => {
      if (path === '/link/new') {
        res.on('close', () => closed++)
        res.writeHead(200, { 'content-type': 'application/json' }).write('{')
        return undefined
      }
      return b
    })
    await a.goto(HERE)
    await link(a).getByRole('button', { name: 'Show a code' }).click()
    await link(a).getByRole('button', { name: 'Cancel' }).click()
    await expect.poll(() => closed).toBe(1)
    await expect(link(a).getByText('Canceled. Nothing was sent.')).toBeVisible()

    let wrote = 0
    const c = await device(browser, page, (path, b, res) => {
      if (path !== '/link/take') return b
      res.writeHead(200, { 'content-type': 'application/octet-stream' })
      const more = () => {
        if (res.destroyed || wrote > 60_000_000) return
        wrote += 65_536
        res.write(Buffer.alloc(65_536), () => setTimeout(more, 1))
      }
      more()
      return undefined
    })
    await c.goto(HERE)
    await link(c).getByRole('button', { name: 'Show a code' }).click()
    await expect(link(c).getByRole('alert')).toContainText('was not what the other device sent')
    expect(wrote).toBeLessThan(30_000_000)
  })

  test('an answer that always says nothing yet is not asked for at once again', async ({ browser, page }) => {
    let takes = 0
    const a = await device(browser, page, (path, b, res) => {
      if (path !== '/link/take') return b
      takes++
      res.writeHead(204).end()
      return undefined
    })
    await a.goto(HERE)
    await link(a).getByRole('button', { name: 'Show a code' }).click()
    await expect(link(a).locator('.big')).toBeVisible()
    await a.waitForTimeout(2500)
    expect(takes).toBeLessThan(5)
  })

  test('a device that never says it has everything cannot hold the other at the list', async ({ browser, page }) => {
    let sends = 0
    // B's yes, size, and piece pass; what it says it has received does not.
    const a = await device(browser, page)
    const b = await device(browser, page, (path, x, res) => {
      if (path === '/link/send' && ++sends > 4) {
        res.writeHead(204).end()
        return undefined
      }
      return x
    })
    await learn(b, 1)
    await join(a, b)
    await numberOn(a)
    await numberOn(b)
    await link(a).getByRole('button', { name: 'They match', exact: true }).click()
    await link(b).getByRole('button', { name: 'They match', exact: true }).click()
    await expect(link(a).getByText('1 new passage')).toBeVisible()
    await link(a).getByRole('button', { name: 'Do not add' }).click()
    await expect(link(a).getByText('Nothing was changed on this device.')).toBeVisible()
  })
})
