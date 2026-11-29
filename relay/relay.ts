// The relay for linking two devices (docs/LINK.md): hands sealed pieces from one to the other.
// It keeps everything in memory, cannot read what passes, and logs nothing about anyone.

import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'

export interface RelayOptions {
  origin: string
  codeSeconds: number
  linkSeconds: number
  silentSeconds: number
  waitSeconds: number
  deliverySeconds: number
  pieceBytes: number
  maxBytes: number
  maxLinks: number
  maxHeldBytes: number
  newPerAddress: number
  wrongPerAddress: number
  wrongPerMinute: number
  openPerAddress: number
  requestsPerAddress: number
  /** For the tests. */
  now?: () => number
  code?: () => string
}

/** What sealing adds to a piece: a kind byte and GCM's tag. */
const SEAL = 17
/** The most a device may leave for one that has not joined: a SHA-256. */
const PROMISE = 32
/** Pieces waiting for a device that has not taken them. */
const QUEUE = 2
const TYPE = 'application/octet-stream'
const TEN_MINUTES = 600_000

interface Side {
  token: Buffer
  /** Pieces for this device. */
  queue: Buffer[]
  /** Bytes sent to this device so far. */
  sent: number
  seen: number
  taking: boolean
  /** The answer on its way to this device with a piece in it: one at a time. */
  delivering?: ServerResponse
  /** A piece for this device is being sent. */
  sending: boolean
  /** Wakes whoever waits on the queue: told of a piece, of room, or of the end. */
  wake: Set<() => void>
}
interface Link { id: string, code: string, made: number, joined: number, ended: boolean, sides: Side[], addresses: string[] }

/** An address, to a whole IPv6 network (a /64, or a /48 when `groups` is 3), and only as a hash with a salt made at start. */
function addressKey(address: string, salt: Buffer, groups = 4): string {
  let a = address.toLowerCase().replace(/^::ffff:(?=\d+\.)/, '')
  if (a.includes(':')) {
    const [head, tail] = a.split('::') as [string, string | undefined]
    const h = head ? head.split(':') : []
    const t = tail ? tail.split(':') : []
    const all = tail === undefined ? h : [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t]
    a = all.slice(0, groups).map(x => x.replace(/^0+(?=.)/, '')).join(':')
  }
  return createHash('sha256').update(salt).update(a).digest('base64')
}

/** A whole /48 may have this many times what one address may: above a household, far below everyone. */
const WIDE = 2

/** Counts that fade steadily, so there is no moment at which everyone's allowance comes back. */
class Fading {
  #all = new Map<string, { n: number, t: number }>()
  #max: number
  #ms: number
  #now: () => number
  constructor(max: number, ms: number, now: () => number) {
    this.#max = max
    this.#ms = ms
    this.#now = now
  }

  #level(key: string): number {
    const e = this.#all.get(key)
    return e ? Math.max(0, e.n - (this.#now() - e.t) * this.#max / this.#ms) : 0
  }

  full(key: string): boolean {
    return this.#level(key) + 1 > this.#max || (!this.#all.has(key) && this.#all.size >= 100_000)
  }

  add(key: string): void {
    this.#all.set(key, { n: this.#level(key) + 1, t: this.#now() })
  }

  forget(): void {
    for (const key of this.#all.keys()) if (this.#level(key) === 0) this.#all.delete(key)
  }
}

export function makeRelay(o: RelayOptions): { server: Server, sweep: () => void, held: () => number, open: () => number } {
  const now = o.now ?? (() => performance.now())
  const salt = randomBytes(32)
  const byCode = new Map<string, Link>()
  const byId = new Map<string, Link>()
  let held = 0
  const news = new Fading(o.newPerAddress, TEN_MINUTES, now)
  const newsWide = new Fading(o.newPerAddress * WIDE, TEN_MINUTES, now)
  const wrongs = new Fading(o.wrongPerAddress, TEN_MINUTES, now)
  const wrongAll = new Fading(o.wrongPerMinute, 60_000, now)
  /** Requests being answered, by address. */
  const busy = new Map<string, number>()
  let forgot = now()

  const makeSide = (): Side => ({ token: randomBytes(32), queue: [], sent: 0, seen: now(), taking: false, sending: false, wake: new Set() })
  const wake = (s: Side) => {
    for (const w of [...s.wake]) w()
  }
  function end(l: Link) {
    if (l.ended) return
    l.ended = true
    byCode.delete(l.code)
    byId.delete(l.id)
    for (const s of l.sides) {
      for (const p of s.queue) held -= p.length
      s.queue = []
      s.delivering?.destroy()
      wake(s)
    }
  }
  function sweep() {
    const t = now()
    for (const l of [...byId.values()]) {
      const over = !l.joined ? t - l.made > o.codeSeconds * 1000 : t - l.joined > o.linkSeconds * 1000
      // A device with a request waiting has not gone quiet.
      const silent = !!l.joined && l.sides.some(s => !s.taking && t - s.seen > o.silentSeconds * 1000)
      if (over || silent) end(l)
    }
    if (t - forgot > 60_000) {
      forgot = t
      news.forget()
      newsWide.forget()
      wrongs.forget()
    }
  }

  function answer(res: ServerResponse, status: number, body?: Buffer | string, held = false) {
    if (res.destroyed || res.headersSent) return false
    // A refusal can come before the body was read; the connection is not used again.
    if (status >= 400) res.setHeader('Connection', 'close')
    res.setHeader('Content-Type', typeof body === 'string' ? 'application/json' : TYPE)
    res.setHeader('Content-Length', body ? Buffer.byteLength(body) : 0)
    res.writeHead(status)
    res.end(body)
    return !held
  }

  /** The link and device a request's header names: "id.token", both made by this program. */
  function who(req: IncomingMessage): { link: Link, me: Side, other: Side } | undefined {
    const m = /^([\w-]{22})\.([\w-]{43})$/.exec(String(req.headers['x-link'] ?? ''))
    const link = m && byId.get(m[1]!)
    if (!link) return
    const token = Buffer.from(m[2]!, 'base64url')
    // Both compared every time, so the time taken says nothing.
    const hits = link.sides.map(s => token.length === 32 && timingSafeEqual(s.token, token))
    const i = hits.indexOf(true)
    if (i < 0) return
    return { link, me: link.sides[i]!, other: link.sides[1 - i]! }
  }

  /** Reads exactly the length the request declares, which is at most `max`. */
  function read(req: IncomingMessage, length: number): Promise<Buffer | undefined> {
    return new Promise((done) => {
      // One buffer of the length declared, so that many small parts cost no more than is counted.
      const all = Buffer.alloc(length)
      let n = 0
      req.on('data', (d: Buffer) => {
        if (n + d.length <= length) d.copy(all, n)
        n += d.length
      })
      req.on('end', () => done(n === length ? all : undefined))
      req.on('close', () => done(undefined))
      req.on('error', () => done(undefined))
    })
  }

  /** Waits for `ready`, for the link's end, for the time limit, or for the device to hang up. */
  function until(ready: () => boolean, side: Side, link: Link, res: ServerResponse): Promise<void> {
    if (ready() || link.ended || res.destroyed) return Promise.resolve()
    return new Promise((done) => {
      const finish = () => {
        clearTimeout(timer)
        side.wake.delete(check)
        res.off('close', finish)
        done()
      }
      const check = () => {
        if (ready() || link.ended) finish()
      }
      const timer = setTimeout(finish, o.waitSeconds * 1000)
      side.wake.add(check)
      res.on('close', finish)
    })
  }

  const credential = (l: Link, s: Side) => `${l.id}.${s.token.toString('base64url')}`

  const openFrom = (key: string) => [...byId.values()].filter(l => l.addresses.includes(key)).length

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const from = String(req.headers['x-real-ip'] ?? req.socket.remoteAddress ?? '')
    const key = addressKey(from, salt)
    // The /48 too: one customer can have every /64 in it.
    const wide = `wide ${addressKey(from, salt, 3)}`
    const counted = [[key, o.requestsPerAddress], [wide, o.requestsPerAddress * WIDE]] as const
    if (counted.some(([k, most]) => (busy.get(k) ?? 0) >= most)) return void answer(res, 429)
    const tooManyOpen = () => openFrom(key) >= o.openPerAddress || openFrom(wide) >= o.openPerAddress * WIDE
    for (const [k] of counted) busy.set(k, (busy.get(k) ?? 0) + 1)
    res.once('close', () => {
      for (const [k] of counted) {
        const left = busy.get(k)! - 1
        if (left) busy.set(k, left)
        else busy.delete(k)
      }
    })
    const path = req.url
    if (req.method !== 'POST' || req.headers.origin !== o.origin || req.headers['content-type'] !== TYPE) return void answer(res, 403)
    const said = String(req.headers['content-length'] ?? '')
    const length = /^\d{1,9}$/.test(said) ? Number(said) : -1
    if (length < 0 || req.headers['transfer-encoding'] || length > o.pieceBytes + SEAL) return void answer(res, 413)
    if (path !== '/link/send' && length > 6) return void answer(res, 413)
    sweep()

    if (path === '/link/new') {
      if (news.full(key) || newsWide.full(wide) || tooManyOpen()) return void answer(res, 429)
      if (byId.size >= o.maxLinks) return void answer(res, 503)
      news.add(key)
      newsWide.add(wide)
      let code = ''
      for (let k = 0; k < 20 && (!code || byCode.has(code)); k++) code = o.code?.() ?? String(randomInt(1_000_000)).padStart(6, '0')
      if (byCode.has(code)) return void answer(res, 503)
      const link: Link = { id: randomBytes(16).toString('base64url'), code, made: now(), joined: 0, ended: false, sides: [makeSide(), makeSide()], addresses: [key, wide] }
      byCode.set(code, link)
      byId.set(link.id, link)
      return void answer(res, 200, JSON.stringify({ code, link: credential(link, link.sides[0]!), seconds: o.codeSeconds }))
    }

    if (path === '/link/join') {
      const tooMany = () => wrongs.full(wide) || wrongAll.full('')
      if (tooMany()) return void answer(res, 429)
      const body = await read(req, length)
      // Again: many guesses may have been in flight together.
      if (tooMany()) return void answer(res, 429)
      const code = body?.toString('latin1') ?? ''
      const link = /^\d{6}$/.test(code) ? byCode.get(code) : undefined
      if (!link || link.joined || link.ended) {
        wrongs.add(wide)
        wrongAll.add('')
        return void answer(res, 404)
      }
      // Joining one's own is counted once; anyone else's counts against the one who joins.
      if (!link.addresses.includes(key) && tooManyOpen()) return void answer(res, 429)
      link.addresses.push(key, wide)
      link.joined = now()
      for (const s of link.sides) s.seen = now()
      return void answer(res, 200, JSON.stringify({ link: credential(link, link.sides[1]!) }))
    }

    const w = who(req)
    if (path !== '/link/send' && path !== '/link/take' && path !== '/link/end') return void answer(res, 404)
    if (!w) return void answer(res, 410)
    const { link, me } = w
    me.seen = now()

    if (path === '/link/end') {
      end(link)
      return void answer(res, 204)
    }

    if (path === '/link/send') {
      const other = w.other
      // Before the code is typed, only the promise the first device makes may wait.
      if (!link.joined && length > PROMISE) return void answer(res, 413)
      if (other.sending) return void answer(res, 409)
      if (other.sent + length > o.maxBytes + o.maxBytes / 100) {
        end(link)
        return void answer(res, 410)
      }
      if (held + length > o.maxHeldBytes) {
        // Read, and let go of as it comes: refused halfway, nginx would call it a fault.
        await new Promise<void>((done) => {
          req.resume()
          req.once('end', done)
          req.once('close', done)
        })
        return void answer(res, 503)
      }
      other.sending = true
      held += length
      let kept = false
      try {
        const piece = await read(req, length)
        if (!piece || !length) return void answer(res, 400)
        await until(() => other.queue.length < QUEUE, other, link, res)
        if (link.ended) return void answer(res, 410)
        // Not taken in: the same piece can be sent again.
        if (other.queue.length >= QUEUE) return void answer(res, 503)
        if (res.destroyed) return
        kept = true
        other.queue.push(piece)
        other.sent += length
        answer(res, 204)
      }
      finally {
        if (!kept) held -= length
        other.sending = false
        me.seen = now()
        wake(other)
      }
      return
    }

    if (me.taking) return void answer(res, 409)
    me.taking = true
    try {
      await until(() => me.queue.length > 0 && !me.delivering, me, link, res)
      if (link.ended) return void answer(res, 410)
      if (res.destroyed) return
      if (me.delivering) return void answer(res, 204)
      const piece = me.queue.shift()
      if (!piece) return void answer(res, 204)
      wake(me)
      // Counted until it has been handed over, and the next waits for it, so that a slow reader
      // cannot pile pieces up and use everyone's share.
      me.delivering = res
      const late = setTimeout(() => res.destroy(), o.deliverySeconds * 1000)
      res.once('close', () => {
        clearTimeout(late)
        held -= piece.length
        me.delivering = undefined
        me.seen = now()
        wake(me)
      })
      answer(res, 200, piece)
    }
    finally {
      me.taking = false
      me.seen = now()
    }
  }

  const server = createServer({ maxHeaderSize: 4096, headersTimeout: 10_000, requestTimeout: 60_000, connectionsCheckingInterval: 5000 }, (req, res) => {
    // Any body left unread is let go; nothing is said about what went wrong.
    req.on('error', () => {})
    res.on('error', () => {})
    handle(req, res).catch(() => answer(res, 500))
  })
  server.maxConnections = o.maxLinks * 5
  // A device that stops reading an answer, or sending a piece, is let go.
  server.setTimeout((o.waitSeconds + 20) * 1000, s => s.destroy())
  return { server, sweep, held: () => held, open: () => byId.size }
}
