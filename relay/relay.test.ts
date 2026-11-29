import type { AddressInfo } from 'node:net'
import { connect } from 'node:net'
import { request } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import { makeRelay } from './relay.ts'
import type { RelayOptions } from './relay.ts'

const ORIGIN = 'https://utenat.example'
const defaults: RelayOptions = { origin: ORIGIN, codeSeconds: 300, linkSeconds: 1800, silentSeconds: 90, waitSeconds: 0.15, deliverySeconds: 5, pieceBytes: 1000, maxBytes: 10_000, maxLinks: 5, maxHeldBytes: 100_000, newPerAddress: 50, wrongPerAddress: 5, wrongPerMinute: 8, openPerAddress: 50, requestsPerAddress: 100 }
let close: (() => void) | undefined
afterEach(() => close?.())

async function start(over: Partial<RelayOptions> = {}) {
  let clock = 1e12
  const relay = makeRelay({ ...defaults, now: () => clock, ...over })
  await new Promise<void>(r => relay.server.listen(0, '127.0.0.1', r))
  const port = (relay.server.address() as AddressInfo).port
  close = () => {
    relay.server.closeAllConnections()
    relay.server.close()
  }
  const post = (path: string, body: string | Uint8Array = '', headers: Record<string, string> = {}, method = 'POST') =>
    new Promise<{ status: number, body: Buffer, text: string, json: () => any }>((done, fail) => {
      const data = Buffer.from(body as string)
      const r = request({ port, path: `/link/${path}`, method, agent: false, headers: { 'origin': ORIGIN, 'content-type': 'application/octet-stream', 'content-length': String(data.length), ...headers } }, (res) => {
        const parts: Buffer[] = []
        res.on('data', d => parts.push(d))
        res.on('end', () => {
          const b = Buffer.concat(parts)
          done({ status: res.statusCode!, body: b, text: b.toString(), json: () => JSON.parse(b.toString()) })
        })
      })
      r.on('error', fail)
      r.end(data)
    })
  const pair = async () => {
    const a = (await post('new')).json()
    const b = (await post('join', a.code)).json()
    return { code: a.code as string, a: { 'x-link': a.link as string }, b: { 'x-link': b.link as string } }
  }
  return { relay, port, post, pair, pass: (s: number) => (clock += s * 1000) }
}

describe('the relay', () => {
  it('passes pieces both ways, in order, and holds nothing afterwards', async () => {
    const { post, pair, relay } = await start()
    const { a, b } = await pair()
    for (const [from, to] of [[a, b], [b, a]] as const) {
      expect((await post('send', 'one', from)).status).toBe(204)
      expect((await post('send', 'two', from)).status).toBe(204)
      expect((await post('take', '', to)).text).toBe('one')
      expect((await post('take', '', to)).text).toBe('two')
    }
    await new Promise(r => setTimeout(r, 20))
    expect(relay.held()).toBe(0)
  })

  it('answers a waiting device as soon as there is a piece', async () => {
    const { post, pair } = await start({ waitSeconds: 5 })
    const { a, b } = await pair()
    const taking = post('take', '', b)
    await new Promise(r => setTimeout(r, 30))
    await post('send', Buffer.from([0, 255, 10]), a)
    expect([...(await taking).body]).toEqual([0, 255, 10])
  })

  it('says there is nothing yet after its wait, and before a join keeps only the promise for the other device', async () => {
    const { post } = await start()
    const made = (await post('new')).json()
    const a = { 'x-link': made.link }
    expect((await post('take', '', a)).status).toBe(204)
    expect((await post('send', Buffer.alloc(33), a)).status).toBe(413)
    expect((await post('send', Buffer.alloc(32, 5), a)).status).toBe(204)
    const b = { 'x-link': (await post('join', made.code)).json().link }
    expect((await post('take', '', b)).body).toEqual(Buffer.alloc(32, 5))
  })

  it('makes a sender wait for room; what it refuses was not taken in and can be sent again', async () => {
    const { post, pair } = await start()
    const { a, b } = await pair()
    for (const x of ['1', '2']) await post('send', x, a)
    expect((await post('send', '3', a)).status).toBe(503)
    const waiting = post('send', '3', a)
    expect((await post('take', '', b)).text).toBe('1')
    expect((await waiting).status).toBe(204)
    expect((await post('take', '', b)).text).toBe('2')
    expect((await post('take', '', b)).text).toBe('3')
  })

  it('takes a code once', async () => {
    const { post, pair } = await start()
    const { code } = await pair()
    expect((await post('join', code)).status).toBe(404)
  })

  it('refuses a code after its time, and forgets the link', async () => {
    const { post, pass, relay } = await start({ silentSeconds: 1e6 })
    const { code } = (await post('new')).json()
    pass(301)
    expect((await post('join', code)).status).toBe(404)
    expect(relay.open()).toBe(0)
  })

  it('ends a link for both devices, and wakes whoever waits', async () => {
    const { post, pair, relay } = await start({ waitSeconds: 5 })
    const { a, b } = await pair()
    await post('send', 'left behind', a)
    const waiting = post('take', '', a)
    await new Promise(r => setTimeout(r, 30))
    expect((await post('end', '', b)).status).toBe(204)
    expect((await waiting).status).toBe(410)
    expect((await post('take', '', b)).status).toBe(410)
    expect(relay.held()).toBe(0)
    expect(relay.open()).toBe(0)
  })

  it('ends a link when its time is up, or when a device goes quiet', async () => {
    for (const s of [91, 1801]) {
      const { post, pair, pass } = await start(s === 1801 ? { silentSeconds: 1e6 } : {})
      const { a } = await pair()
      pass(s)
      expect((await post('take', '', a)).status).toBe(410)
      close!()
    }
  })

  it('knows a device only by its own whole token', async () => {
    const { post, pair } = await start()
    const { a, b } = await pair()
    const [id, token] = a['x-link'].split('.') as [string, string]
    const bad = [undefined, '', 'x', id, `${id}.`, `${id}.${'A'.repeat(43)}`, `${id}.${token}A`, `${id}.${token.slice(1)}`, `${'A'.repeat(22)}.${token}`, `__proto__.${token}`]
    for (const v of bad) for (const p of ['send', 'take', 'end']) expect((await post(p, '', v === undefined ? {} : { 'x-link': v })).status, `${p} ${v}`).toBe(410)
    await post('send', 'mine', a)
    expect((await post('take', '', b)).text).toBe('mine')
  })

  it('answers only its own site', async () => {
    const { post } = await start()
    expect((await post('new', '', { origin: 'https://evil.example' })).status).toBe(403)
    expect((await post('new', '', { origin: 'null' })).status).toBe(403)
    expect((await post('new', '', { 'content-type': 'text/plain' })).status).toBe(403)
    expect((await post('new', '', {}, 'GET')).status).toBe(403)
    expect((await post('new', '', {}, 'OPTIONS')).status).toBe(403)
    expect((await post('other')).status).toBe(404)
    expect((await post('new?x=1')).status).toBe(404)
  })

  it('refuses a piece that is too large, has no length, or is empty', async () => {
    const { post, pair, port } = await start()
    const { a } = await pair()
    expect((await post('send', Buffer.alloc(1018), a)).status).toBe(413)
    expect((await post('send', Buffer.alloc(1017), a)).status).toBe(204)
    expect((await post('send', '', a)).status).toBe(400)
    expect((await post('take', Buffer.alloc(7), a)).status).toBe(413)
    const raw = await new Promise<string>((done) => {
      const s = connect(port, '127.0.0.1')
      let t = ''
      s.on('data', d => (t += d)).on('close', () => done(t)).on('error', () => {})
      s.write(`POST /link/send HTTP/1.1\r\nHost: x\r\nOrigin: ${ORIGIN}\r\nContent-Type: application/octet-stream\r\nX-Link: ${a['x-link']}\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhello\r\n0\r\n\r\n`)
    })
    expect(raw).toMatch(/^HTTP\/1\.1 413/)
  })

  it('ends a link that sends more than its limit', async () => {
    const { post, pair } = await start({ maxBytes: 2000 })
    const { a, b } = await pair()
    for (let k = 0; k < 2; k++) {
      expect((await post('send', Buffer.alloc(1000), a)).status).toBe(204)
      expect((await post('take', '', b)).body.length).toBe(1000)
    }
    expect((await post('send', Buffer.alloc(1000), a)).status).toBe(410)
    expect((await post('take', '', b)).status).toBe(410)
  })

  it('holds no more than its limit for everyone together', async () => {
    const { post, pair, relay } = await start({ maxHeldBytes: 1500 })
    const one = await pair()
    const two = await pair()
    expect((await post('send', Buffer.alloc(1000), one.a)).status).toBe(204)
    expect((await post('send', Buffer.alloc(1000), two.a)).status).toBe(503)
    expect(relay.held()).toBe(1000)
    await post('take', '', one.b)
    await new Promise(r => setTimeout(r, 20))
    expect((await post('send', Buffer.alloc(1000), two.a)).status).toBe(204)
  })

  it('lets go of what a device was sending when it hangs up halfway', async () => {
    const { post, pair, relay, port } = await start()
    const { a } = await pair()
    const s = connect(port, '127.0.0.1')
    s.write(`POST /link/send HTTP/1.1\r\nHost: x\r\nOrigin: ${ORIGIN}\r\nContent-Type: application/octet-stream\r\nContent-Length: 900\r\nX-Link: ${a['x-link']}\r\n\r\nhalf`)
    await new Promise(r => setTimeout(r, 50))
    expect(relay.held()).toBe(900)
    s.destroy()
    await new Promise(r => setTimeout(r, 50))
    expect(relay.held()).toBe(0)
    expect((await post('send', 'again', a)).status).toBe(204)
  })

  it('keeps a piece for a device that hung up while waiting', async () => {
    const { post, pair, port } = await start({ waitSeconds: 5 })
    const { a, b } = await pair()
    const s = connect(port, '127.0.0.1')
    s.write(`POST /link/take HTTP/1.1\r\nHost: x\r\nOrigin: ${ORIGIN}\r\nContent-Type: application/octet-stream\r\nContent-Length: 0\r\nX-Link: ${b['x-link']}\r\n\r\n`)
    await new Promise(r => setTimeout(r, 50))
    expect((await post('take', '', b)).status).toBe(409)
    s.destroy()
    await new Promise(r => setTimeout(r, 50))
    await post('send', 'kept', a)
    expect((await post('take', '', b)).text).toBe('kept')
  })

  // A device that asks for piece after piece and reads none of them.
  for (const how of ['ended', 'left'] as const) it(`lets a device hold one delivery at a time, and lets go of it (${how})`, async () => {
    const big = 4_000_000
    const { post, pair, relay, port } = await start({ pieceBytes: big, maxBytes: 1e9, maxHeldBytes: 1e9, deliverySeconds: 0.5 })
    const { a, b } = await pair()
    const socks = []
    for (let k = 0; k < 6; k++) {
      await post('send', Buffer.alloc(big), a)
      const s = connect(port, '127.0.0.1')
      s.on('error', () => {})
      s.pause()
      s.write(`POST /link/take HTTP/1.1\r\nHost: x\r\nOrigin: ${ORIGIN}\r\nContent-Type: application/octet-stream\r\nContent-Length: 0\r\nX-Link: ${b['x-link']}\r\n\r\n`)
      socks.push(s)
      await new Promise(r => setTimeout(r, 30))
    }
    // One on its way, and the two that may wait.
    expect(relay.held()).toBeLessThanOrEqual(3 * big)
    if (how === 'ended') await post('end', '', a)
    await new Promise(r => setTimeout(r, how === 'ended' ? 100 : 700))
    expect(relay.held()).toBeLessThanOrEqual(how === 'ended' ? 0 : 2 * big)
    for (const s of socks) s.destroy()
  })

  it('limits links, new links from an address, and counts an IPv6 network as one address', async () => {
    const { post } = await start({ maxLinks: 2 })
    expect((await post('new')).status).toBe(200)
    expect((await post('new')).status).toBe(200)
    expect((await post('new')).status).toBe(503)
    close!()
    const two = await start({ newPerAddress: 2, maxLinks: 100 })
    const from = async (ip: string) => (await two.post('new', '', { 'x-real-ip': ip })).status
    expect(await from('2001:db8::1')).toBe(200)
    expect(await from('2001:0db8:0:0:ffff::2')).toBe(200)
    expect(await from('2001:db8:0:0:1:2:3:4')).toBe(429)
    expect(await from('2001:db8:0:1::1')).toBe(200)
    expect(await from('192.0.2.1')).toBe(200)
    two.pass(601)
    expect(await from('2001:db8::1')).toBe(200)
  })

  it('limits wrong codes from an address, and from everyone, even many at once', async () => {
    let n = 0
    const { post, pass } = await start({ code: () => String(++n).padStart(6, '0') })
    const { code } = (await post('new')).json()
    const tries = await Promise.all(Array.from({ length: 30 }, () => post('join', '999999', { 'x-real-ip': '192.0.2.1' })))
    expect(tries.filter(t => t.status === 404).length).toBe(5)
    expect((await post('join', code, { 'x-real-ip': '192.0.2.1' })).status).toBe(429)
    for (let k = 0; k < 3; k++) expect((await post('join', '999999', { 'x-real-ip': `192.0.2.${10 + k}` })).status).toBe(404)
    expect((await post('join', code, { 'x-real-ip': '192.0.2.99' })).status).toBe(429)
    pass(61)
    expect((await post('join', code, { 'x-real-ip': '192.0.2.99' })).status).toBe(200)
  })

  it('limits the links one address has open, made or joined, and forgets them as they end', async () => {
    const { post } = await start({ openPerAddress: 2, maxLinks: 20 })
    const from = (ip: string) => ({ 'x-real-ip': ip })
    const one = (await post('new', '', from('192.0.2.1'))).json()
    await post('new', '', from('192.0.2.1'))
    expect((await post('new', '', from('192.0.2.1'))).status).toBe(429)
    const other = (await post('new', '', from('192.0.2.2'))).json()
    expect((await post('join', other.code, from('192.0.2.1'))).status).toBe(429)
    expect((await post('join', one.code, from('192.0.2.1'))).status).toBe(200)
    await post('end', '', { 'x-link': one.link })
    expect((await post('join', other.code, from('192.0.2.1'))).status).toBe(200)
  })

  it('limits the requests one address has waiting, and leaves room for others', async () => {
    const { post, pair } = await start({ requestsPerAddress: 2, waitSeconds: 0.4 })
    const one = await pair()
    const two = await pair()
    const from = { 'x-real-ip': '192.0.2.1' }
    const waiting = [post('take', '', { ...one.a, ...from }), post('take', '', { ...one.b, ...from })]
    await new Promise(r => setTimeout(r, 50))
    expect((await post('take', '', { ...two.a, ...from })).status).toBe(429)
    expect((await post('take', '', { ...two.a, 'x-real-ip': '192.0.2.2' })).status).toBe(204)
    for (const w of waiting) expect((await w).status).toBe(204)
    expect((await post('take', '', { ...two.a, ...from })).status).toBe(204)
  })

  it('counts wrong codes by a whole /48, and lets them fade instead of all at once', async () => {
    const { post, pass } = await start({ wrongPerMinute: 1000 })
    const wrong = async (ip: string) => (await post('join', 'nocode', { 'x-real-ip': ip })).status
    for (let k = 0; k < 5; k++) expect(await wrong(`2001:db8:1:${k}::1`)).toBe(404)
    expect(await wrong('2001:db8:1:99::1')).toBe(429)
    expect(await wrong('2001:db8:2::1')).toBe(404)
    pass(125)
    expect(await wrong('2001:db8:1:99::1')).toBe(404)
    expect(await wrong('2001:db8:1:99::1')).toBe(429)
  })

  it('reads the whole of a piece it has no room for before refusing it', async () => {
    const { post, pair, port } = await start({ maxHeldBytes: 10 })
    const { a } = await pair()
    expect((await post('send', Buffer.alloc(900), a)).status).toBe(503)
    const s = connect(port, '127.0.0.1')
    let t = ''
    s.on('data', d => (t += d)).on('error', () => {})
    s.write(`POST /link/send HTTP/1.1\r\nHost: x\r\nOrigin: ${ORIGIN}\r\nContent-Type: application/octet-stream\r\nContent-Length: 10\r\nX-Link: ${a['x-link']}\r\n\r\n12345`)
    s.write('')
    await new Promise(r => setTimeout(r, 40))
    s.write('67890')
    await new Promise(r => setTimeout(r, 60))
    expect(t === '' || /^HTTP\/1\.1 (503|204)/.test(t)).toBe(true)
    s.destroy()
  })

  describe('from many networks inside one /48', () => {
    const ip = (k: number) => ({ 'x-real-ip': `2001:db8:1:${k.toString(16)}::1` })
    const elsewhere = { 'x-real-ip': '2001:db8:2::1' }

    it('limits links made', async () => {
      const { post } = await start({ openPerAddress: 2, maxLinks: 50 })
      const got = []
      for (let k = 0; k < 10; k++) got.push((await post('new', '', ip(k))).status)
      expect(got.filter(x => x === 200).length).toBe(4)
      expect((await post('new', '', elsewhere)).status).toBe(200)
    })

    it('limits links joined', async () => {
      const { post } = await start({ openPerAddress: 2, maxLinks: 50 })
      const got = []
      for (let k = 0; k < 10; k++) {
        const { code } = (await post('new', '', { 'x-real-ip': `192.0.2.${k}` })).json()
        got.push((await post('join', code, ip(k))).status)
      }
      expect(got.filter(x => x === 200).length).toBe(4)
    })

    it('limits the rate of new links, even when each is ended', async () => {
      const { post } = await start({ newPerAddress: 2, maxLinks: 50 })
      const got = []
      for (let k = 0; k < 10; k++) {
        const r = await post('new', '', ip(k))
        got.push(r.status)
        if (r.status === 200) await post('end', '', { 'x-link': r.json().link, ...ip(k) })
      }
      expect(got.filter(x => x === 200).length).toBe(4)
    })

    it('limits requests waiting', async () => {
      const { post, pair } = await start({ requestsPerAddress: 1, waitSeconds: 0.4 })
      const pairs = [await pair(), await pair(), await pair()]
      const asks = pairs.flatMap(p => [p.a, p.b])
      const got = await Promise.all(asks.map((h, k) => post('take', '', { ...h, ...ip(k) })))
      expect(got.filter(x => x.status === 204).length).toBe(2)
      expect((await post('take', '', { ...pairs[0]!.a, ...ip(99) })).status).toBe(204)
    })
  })

  it('takes rubbish for a code as a wrong code', async () => {
    const { post } = await start({ wrongPerAddress: 50, wrongPerMinute: 50 })
    for (const c of ['', '12345', 'abcdef', '１２', '__prot', '12 456']) expect((await post('join', c)).status).toBe(404)
  })
})
