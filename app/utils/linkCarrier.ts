import utenat from '~~/utenat.config'
import { LinkError } from '~~/core/link'
import type { Carrier } from '~~/core/link'

// How a link's pieces travel: plain requests to the relay on this site (relay/relay.ts).
const TYPE = 'application/octet-stream'

async function post(path: string, body: BodyInit, link: string | undefined, signal: AbortSignal): Promise<Response> {
  // One signal for both reasons to stop; AbortSignal.any is too new for some phones.
  const c = new AbortController()
  const stop = () => c.abort()
  const timer = setTimeout(stop, (utenat.link.waitSeconds + 40) * 1000)
  signal.addEventListener('abort', stop)
  if (signal.aborted) stop()
  try {
    return await fetch(`/link/${path}`, { method: 'POST', body, signal: c.signal, headers: { 'Content-Type': TYPE, ...(link ? { 'X-Link': link } : {}) }, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'same-origin' })
  }
  catch {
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
        const r = await post('take', '', link, stop.signal)
        if (r.status === 204) continue
        if (r.status !== 200) refuse(r.status)
        try {
          return new Uint8Array(await r.arrayBuffer())
        }
        catch {
          throw new LinkError(stop.signal.aborted ? 'stopped' : 'gone')
        }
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
async function said(r: Response): Promise<Record<string, unknown>> {
  if (r.status === 429) throw new LinkError('busy')
  if (r.status === 404 && r.headers.get('Content-Type') === TYPE) throw new LinkError('code')
  if (r.status !== 200 || r.headers.get('Content-Type') !== 'application/json') throw new LinkError('unavailable')
  const j = await r.json().catch(() => undefined) as Record<string, unknown> | undefined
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
