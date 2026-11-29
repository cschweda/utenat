import utenat from '~~/utenat.config'
import { LinkError } from '~~/core/link'
import type { Carrier } from '~~/core/link'

// How a link's pieces travel: plain requests to the relay on this site (relay/relay.ts).
const TYPE = 'application/octet-stream'

/** An answer, read whole: none is larger than a piece and its seal. */
interface Answer { status: number, type: string | null, body: Uint8Array<ArrayBuffer> }
const MOST = utenat.link.pieceBytes + 17

/** Reads a body, and no further than it may go: a hostile relay can send without end. */
async function read(r: Response): Promise<Uint8Array<ArrayBuffer>> {
  const reader = r.body?.getReader()
  const parts: Uint8Array[] = []
  let n = 0
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    n += value.length
    if (n > MOST) {
      reader.cancel().catch(() => {})
      throw new LinkError('unsafe')
    }
    parts.push(value)
  }
  const all = new Uint8Array(n)
  let at = 0
  for (const p of parts) {
    all.set(p, at)
    at += p.length
  }
  return all
}

async function post(path: string, body: BodyInit, link: string | undefined, signal: AbortSignal): Promise<Answer> {
  // One signal for both reasons to stop; AbortSignal.any is too new for some phones.
  const c = new AbortController()
  const stop = () => c.abort()
  const timer = setTimeout(stop, (utenat.link.waitSeconds + 75) * 1000)
  signal.addEventListener('abort', stop)
  if (signal.aborted) stop()
  try {
    const r = await fetch(`/link/${path}`, { method: 'POST', body, signal: c.signal, headers: { 'Content-Type': TYPE, ...(link ? { 'X-Link': link } : {}) }, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'same-origin' })
    // The time limit and Stop hold until all of it is here.
    return { status: r.status, type: r.headers.get('Content-Type'), body: await read(r) }
  }
  catch (e) {
    if (e instanceof LinkError) throw e
    throw new LinkError(signal.aborted ? 'stopped' : link ? 'gone' : 'unavailable')
  }
  finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
  }
}

function carrier(link: string): Carrier {
  const stop = new AbortController()
  let over = false
  const refuse = (status: number): never => {
    throw new LinkError(status === 410 ? 'ended' : 'gone')
  }
  return {
    async send(piece) {
      for (;;) {
        if (over) throw new LinkError('stopped')
        const r = await post('send', piece as Uint8Array<ArrayBuffer>, link, stop.signal)
        if (r.status === 204) return
        // No room yet: nothing was taken in, and the same piece goes again.
        if (r.status !== 503) refuse(r.status)
        await new Promise(done => setTimeout(done, 500))
      }
    },
    async take() {
      for (;;) {
        if (over) throw new LinkError('stopped')
        const asked = Date.now()
        const r = await post('take', '', link, stop.signal)
        if (r.status === 204) {
          // It waits before saying there is nothing; one that does not is not asked again at once.
          if (Date.now() - asked < 1000) await new Promise(done => setTimeout(done, 1000))
          continue
        }
        if (r.status !== 200) refuse(r.status)
        return r.body
      }
    },
    end() {
      if (over) return
      over = true
      stop.abort()
      // "keepalive": it goes even if the page is closing.
      fetch('/link/end', { method: 'POST', keepalive: true, headers: { 'Content-Type': TYPE, 'X-Link': link }, credentials: 'omit' }).catch(() => {})
    },
  }
}

/** What the relay said, if it is the relay: anything else on the address means there is none. */
async function said(r: Answer): Promise<Record<string, unknown>> {
  if (r.status === 429) throw new LinkError('busy')
  if (r.status === 404 && r.type === TYPE) throw new LinkError('code')
  if (r.status !== 200 || r.type !== 'application/json') throw new LinkError('unavailable')
  let j: Record<string, unknown> | undefined
  try {
    j = JSON.parse(new TextDecoder().decode(r.body))
  }
  catch {
    throw new LinkError('unavailable')
  }
  if (!j || typeof j.link !== 'string' || !/^[\w-]{22}\.[\w-]{43}$/.test(j.link)) throw new LinkError('unavailable')
  return j
}

/** Asks for a code, for the other device to type. */
export async function newLink(signal: AbortSignal): Promise<{ code: string, carrier: Carrier }> {
  const j = await said(await post('new', '', undefined, signal))
  if (typeof j.code !== 'string' || !/^\d{6}$/.test(j.code)) throw new LinkError('unavailable')
  return { code: j.code, carrier: carrier(j.link as string) }
}

/** Joins the device showing this code. */
export async function joinLink(code: string, signal: AbortSignal): Promise<Carrier> {
  return carrier((await said(await post('join', code, undefined, signal))).link as string)
}
