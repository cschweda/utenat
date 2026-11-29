// Linking two devices (docs/LINK.md): proves to both that there is nobody between them, then
// passes a backup each way, sealed. Nothing here trusts the relay. WebCrypto only.

/** How pieces travel. Every method rejects with a LinkError when the link is over. */
export interface Carrier {
  send(piece: Uint8Array): Promise<void>
  /** The other device's next piece, waited for. */
  take(): Promise<Uint8Array>
  /** Ends the link for both. Never rejects. */
  end(): void
}

export type LinkFault = 'ended' | 'cut' | 'gone' | 'unsafe' | 'stopped' | 'too-large' | 'unavailable' | 'code' | 'busy'
export class LinkError extends Error {
  fault: LinkFault
  constructor(fault: LinkFault) {
    super(`Link: ${fault}`)
    this.fault = fault
  }
}

type Bytes = Uint8Array<ArrayBuffer>
const VERSION = new TextEncoder().encode('utenat-link-1')
const KEY = 65
const NONCE = 16
const HELLO = KEY + NONCE
/** What each sealed piece is, its first byte inside the seal. */
const YES = 1
const SIZE = 2
const PART = 3
const LAST = 4
const GOT = 5

const subtle = () => globalThis.crypto.subtle
const own = (b: Uint8Array): Bytes => new Uint8Array(b)
function join(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
const sha256 = async (...parts: Uint8Array[]): Promise<Bytes> => new Uint8Array(await subtle().digest('SHA-256', join(...parts)))
function same(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a[i]! ^ b[i]!
  return d === 0
}

/** One direction: its own key, and a count that makes each piece's place part of its seal. */
class Seal {
  #key: CryptoKey
  #n = 0
  constructor(key: CryptoKey) {
    this.#key = key
  }

  #iv(): Bytes {
    const iv = new Uint8Array(12)
    new DataView(iv.buffer).setUint32(8, this.#n++)
    return iv
  }

  async seal(kind: number, body: Uint8Array = new Uint8Array()): Promise<Bytes> {
    return new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: this.#iv(), additionalData: VERSION }, this.#key, join(new Uint8Array([kind]), body)))
  }

  async open(piece: Uint8Array): Promise<{ kind: number, body: Bytes }> {
    try {
      const b = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: this.#iv(), additionalData: VERSION }, this.#key, own(piece)))
      if (!b.length) throw new Error('empty')
      return { kind: b[0]!, body: b.subarray(1) }
    }
    catch {
      throw new LinkError('unsafe')
    }
  }
}

export interface LinkLimits { pieceBytes: number, maxBytes: number }
export interface Progress { sent: number, toSend: number, got: number, toGet: number }

/** Two devices that have met: the number to compare, and what can be done once it agrees. */
export class Met {
  /** Six digits, the same on both devices unless somebody is between them. */
  readonly number: string
  #carrier: Carrier
  #out: Seal
  #in: Seal
  #limits: LinkLimits
  #yes?: Promise<void>
  #agreed?: Promise<void>

  constructor(carrier: Carrier, number: string, out: Seal, inn: Seal, limits: LinkLimits) {
    this.#carrier = carrier
    this.number = number
    this.#out = out
    this.#in = inn
    this.#limits = limits
    // Listening from the start, so that the other device's ending it is noticed at once.
    this.#yes = this.#take(YES).then(() => {})
    this.#yes.catch(() => this.end())
  }

  /** Settles when the other device has said yes, or rejects when the link is over. */
  get othersYes(): Promise<void> {
    return this.#yes!
  }

  async #take(kind: number): Promise<Bytes> {
    const m = await this.#in.open(await this.#carrier.take())
    if (m.kind !== kind) throw new LinkError('unsafe')
    return m.body
  }

  /** The person here said the numbers match. Resolves when the person there has too. */
  agree(): Promise<void> {
    return this.#agreed ??= this.#agree()
  }

  async #agree(): Promise<void> {
    try {
      await this.#carrier.send(await this.#out.seal(YES))
      await this.#yes
      this.#both = true
    }
    catch (e) {
      this.end()
      throw e
    }
  }

  #both = false
  #exchanged = false

  /** Sends `data` and receives the other's, both at once. Only after both have agreed. */
  async exchange(data: Uint8Array, progress: (p: Progress) => void = () => {}): Promise<Uint8Array> {
    if (!this.#both || this.#exchanged) throw new LinkError('unsafe')
    this.#exchanged = true
    const p: Progress = { sent: 0, toSend: data.length, got: 0, toGet: 0 }
    const { pieceBytes, maxBytes } = this.#limits
    if (data.length > maxBytes) {
      this.end()
      throw new LinkError('too-large')
    }
    const sending = async () => {
      const size = new Uint8Array(4)
      new DataView(size.buffer).setUint32(0, data.length)
      await this.#carrier.send(await this.#out.seal(SIZE, size))
      for (let at = 0; ; at += pieceBytes) {
        const part = data.subarray(at, at + pieceBytes)
        const last = at + pieceBytes >= data.length
        await this.#carrier.send(await this.#out.seal(last ? LAST : PART, part))
        p.sent += part.length
        progress({ ...p })
        if (last) return
      }
    }
    const receiving = async () => {
      const size = await this.#take(SIZE)
      if (size.length !== 4) throw new LinkError('unsafe')
      p.toGet = new DataView(size.buffer, size.byteOffset).getUint32(0)
      if (p.toGet > maxBytes) throw new LinkError('too-large')
      // Made as it arrives, not all at once on the other device's word.
      const parts: Bytes[] = []
      for (;;) {
        const m = await this.#in.open(await this.#carrier.take())
        if ((m.kind !== PART && m.kind !== LAST) || m.body.length > pieceBytes || (m.kind === PART && !m.body.length)) throw new LinkError('unsafe')
        p.got += m.body.length
        if (p.got > p.toGet) throw new LinkError('unsafe')
        parts.push(m.body)
        progress({ ...p })
        if (m.kind === LAST) break
      }
      if (p.got !== p.toGet) throw new LinkError('unsafe')
      return join(...parts)
    }
    try {
      const [, got] = await Promise.all([sending(), receiving()])
      return got
    }
    catch (e) {
      this.end()
      throw e
    }
  }

  /**
   * Tells the other device everything arrived, and hears the same. The second device speaks
   * first and the first device answers, so the second can end the link with nothing in it.
   */
  async finish(first: boolean): Promise<void> {
    try {
      if (first) {
        await this.#take(GOT)
        await this.#carrier.send(await this.#out.seal(GOT))
      }
      else {
        await this.#carrier.send(await this.#out.seal(GOT))
        await this.#take(GOT)
        this.end()
      }
    }
    catch (e) {
      this.end()
      throw e
    }
  }

  end(): void {
    this.#carrier.end()
  }
}

/**
 * Meets the other device. The first promises its key before seeing the second's, so that
 * somebody in between has one guess at the number, not as many as they like.
 */
export async function meet(carrier: Carrier, first: boolean, limits: LinkLimits): Promise<Met> {
  // Whether anyone has joined: a link cut after that is not a code that ran out.
  let joined = !first
  try {
    const pair = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']) as CryptoKeyPair
    const mine = join(new Uint8Array(await subtle().exportKey('raw', pair.publicKey)), globalThis.crypto.getRandomValues(new Uint8Array(NONCE)))
    let promise: Bytes
    let theirs: Bytes
    if (first) {
      promise = await sha256(VERSION, mine)
      await carrier.send(promise)
      theirs = own(await carrier.take())
      joined = true
      if (theirs.length !== HELLO) throw new LinkError('unsafe')
      await carrier.send(mine)
    }
    else {
      promise = own(await carrier.take())
      if (promise.length !== 32) throw new LinkError('unsafe')
      await carrier.send(mine)
      theirs = own(await carrier.take())
      if (theirs.length !== HELLO || !same(await sha256(VERSION, theirs), promise)) throw new LinkError('unsafe')
    }
    const [a, b] = first ? [mine, theirs] : [theirs, mine]
    let shared: ArrayBuffer
    try {
      const key = await subtle().importKey('raw', theirs.subarray(0, KEY), { name: 'ECDH', namedCurve: 'P-256' }, false, [])
      shared = await subtle().deriveBits({ name: 'ECDH', public: key }, pair.privateKey, 256)
    }
    catch {
      throw new LinkError('unsafe')
    }
    const salt = await sha256(VERSION, promise, a, b)
    const base = await subtle().importKey('raw', shared, 'HKDF', false, ['deriveKey', 'deriveBits'])
    const info = (what: string) => ({ name: 'HKDF', hash: 'SHA-256', salt, info: join(VERSION, new TextEncoder().encode(what)) })
    const keyFor = (what: string, use: KeyUsage) => subtle().deriveKey(info(what), base, { name: 'AES-GCM', length: 256 }, false, [use])
    const out = await keyFor(first ? ' a to b' : ' b to a', 'encrypt')
    const inn = await keyFor(first ? ' b to a' : ' a to b', 'decrypt')
    const bits = new DataView(await subtle().deriveBits(info(' number'), base, 64))
    const number = String(bits.getBigUint64(0) % 1_000_000n).padStart(6, '0')
    return new Met(carrier, number, new Seal(out), new Seal(inn), limits)
  }
  catch (e) {
    carrier.end()
    throw joined && e instanceof LinkError && e.fault === 'ended' ? new LinkError('cut') : e
  }
}
