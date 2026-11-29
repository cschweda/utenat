import { describe, expect, it } from 'vitest'
import { LinkError, meet } from './link.ts'
import type { Carrier, Met } from './link.ts'

const limits = { pieceBytes: 100, maxBytes: 5000 }
const bytes = (n: number, v = 7) => new Uint8Array(n).fill(v)

/** A way for pieces, in which a hostile relay can do as it likes with the k-th piece each way. */
function wire(tamper: (from: 'a' | 'b', k: number, piece: Uint8Array) => Uint8Array[] = (_f, _k, p) => [p]) {
  const queues = { a: [] as Uint8Array[], b: [] as Uint8Array[] }
  const waiting: Record<'a' | 'b', { ok: (p: Uint8Array) => void, no: (e: Error) => void }[]> = { a: [], b: [] }
  const sent = { a: 0, b: 0 }
  const log: { from: string, piece: Uint8Array }[] = []
  let over = false
  const end = () => {
    over = true
    for (const s of ['a', 'b'] as const) for (const w of waiting[s].splice(0)) w.no(new LinkError('ended'))
  }
  const deliver = (to: 'a' | 'b', p: Uint8Array) => {
    const w = waiting[to].shift()
    if (w) w.ok(p)
    else queues[to].push(p)
  }
  const side = (me: 'a' | 'b'): Carrier => ({
    async send(piece) {
      if (over) throw new LinkError('ended')
      log.push({ from: me, piece })
      for (const p of tamper(me, sent[me]++, piece)) deliver(me === 'a' ? 'b' : 'a', p)
    },
    take() {
      const p = queues[me].shift()
      if (p) return Promise.resolve(p)
      if (over) return Promise.reject(new LinkError('ended'))
      return new Promise((ok, no) => waiting[me].push({ ok, no }))
    },
    end,
  })
  return { a: side('a'), b: side('b'), log, end, isOver: () => over, inject: deliver }
}
const meetBoth = (w: ReturnType<typeof wire>) => Promise.all([meet(w.a, true, limits), meet(w.b, false, limits)])
const agreeBoth = (m: [Met, Met]) => Promise.all(m.map(x => x.agree()))
/** Both meet, agree if the numbers match, and exchange; whichever way it goes wrong. */
async function whole(w: ReturnType<typeof wire>, da: Uint8Array, db: Uint8Array) {
  const guard = setTimeout(w.end, 300)
  try {
    const m = await meetBoth(w)
    expect(m[0].number).toBe(m[1].number)
    await agreeBoth(m)
    return await Promise.allSettled([m[0].exchange(da), m[1].exchange(db)])
  }
  finally {
    clearTimeout(guard)
  }
}

describe('two honest devices', () => {
  for (const [na, nb] of [[0, 0], [1, 99], [100, 101], [200, 5000], [5000, 0]] as const) it(`pass ${na} and ${nb} bytes`, async () => {
    const w = wire()
    const m = await meetBoth(w)
    expect(m[0].number).toMatch(/^\d{6}$/)
    expect(m[0].number).toBe(m[1].number)
    await agreeBoth(m)
    const got = await Promise.all([m[0].exchange(bytes(na)), m[1].exchange(bytes(nb, 9))])
    expect(got[0]).toEqual(bytes(nb, 9))
    expect(got[1]).toEqual(bytes(na))
    await Promise.all([m[0].finish(true), m[1].finish(false)])
    expect(w.isOver()).toBe(true)
  })

  it('show a different number, and use different keys, every time', async () => {
    const seen = new Set<string>()
    for (let k = 0; k < 10; k++) seen.add((await meetBoth(wire()))[0].number)
    expect(seen.size).toBeGreaterThan(8)
  })

  it('send nothing of theirs before both have said yes', async () => {
    const w = wire()
    const [a, b] = await meetBoth(w)
    await expect(a.exchange(bytes(500))).rejects.toThrow('unsafe')
    const one = a.agree()
    await new Promise(r => setTimeout(r, 20))
    await expect(a.exchange(bytes(500))).rejects.toThrow('unsafe')
    // The handshake's three, and A's yes.
    expect(w.log.length).toBe(4)
    await b.agree()
    await one
    expect(w.log.length).toBe(5)
  })

  it('are both told when one says no', async () => {
    const [a, b] = await meetBoth(wire())
    b.end()
    await expect(a.othersYes).rejects.toMatchObject({ fault: 'ended' })
    await expect(a.agree()).rejects.toMatchObject({ fault: 'ended' })
  })

  it('keep what passes unreadable', async () => {
    const w = wire()
    const secret = new TextEncoder().encode('When you are old and grey and full of sleep')
    await whole(w, secret, secret)
    for (const { piece } of w.log) expect(Buffer.from(piece).includes(Buffer.from('old and grey'))).toBe(false)
  })

  it('refuse to send, or to be sent, more than the limit', async () => {
    const m = await meetBoth(wire())
    await agreeBoth(m)
    await expect(m[0].exchange(bytes(5001))).rejects.toMatchObject({ fault: 'too-large' })
    const w = wire()
    const a = await meet2(w, { pieceBytes: 100, maxBytes: 1e6 }, limits)
    await agreeBoth(a)
    const r = await Promise.allSettled([a[0].exchange(bytes(6000)), a[1].exchange(bytes(1))])
    expect((r[1] as PromiseRejectedResult).reason.fault).toBe('too-large')
  })
})
const meet2 = (w: ReturnType<typeof wire>, la: typeof limits, lb: typeof limits) => Promise.all([meet(w.a, true, la), meet(w.b, false, lb)])

describe('a hostile relay', () => {
  it('in the middle, with a key of its own for each, makes the numbers differ', async () => {
    let differ = 0
    for (let k = 0; k < 20; k++) {
      const left = wire()
      const right = wire()
      const [a, , , b] = await Promise.all([meet(left.a, true, limits), meet(left.b, false, limits), meet(right.a, true, limits), meet(right.b, false, limits)])
      if (a.number !== b.number) differ++
    }
    expect(differ).toBeGreaterThanOrEqual(19)
  })

  it('that changes its key after the promise is refused', async () => {
    const other = wire()
    const made = await (async () => {
      const p = meet(other.a, true, limits)
      const promise = await other.b.take()
      await other.b.send((await (async () => {
        const x = wire()
        meet(x.b, false, limits).catch(() => {})
        x.inject('b', promise)
        return await x.a.take()
      })()))
      await p
      return await other.b.take()
    })()
    const w = wire((from, k, p) => from === 'a' && k === 1 ? [made] : [p])
    const r = await Promise.allSettled(await Promise.all([meet(w.a, true, limits).catch(e => e), meet(w.b, false, limits).catch(e => e)]))
    expect((r[1] as PromiseFulfilledResult<LinkError>).value.fault).toBe('unsafe')
    expect(w.isOver()).toBe(true)
  })

  it('that sends a device its own words back gets nowhere', async () => {
    const w = wire()
    const p = meet(w.a, true, limits)
    const promise = await w.b.take()
    w.inject('a', promise)
    await expect(p).rejects.toMatchObject({ fault: 'unsafe' })
  })

  // Bytes of every handshake piece, altered one at a time: either refused, or the numbers differ.
  it('that alters any byte of the handshake is refused, or the numbers differ', async () => {
    for (const [from, k, len] of [['a', 0, 32], ['b', 0, 81], ['a', 1, 81]] as const) for (let at = 0; at < len; at += 5) {
      const w = wire((f, n, p) => {
        if (f !== from || n !== k) return [p]
        const q = p.slice()
        q[at]! ^= 1
        return [q]
      })
      const guard = setTimeout(w.end, 300)
      const r = await Promise.allSettled([meet(w.a, true, limits), meet(w.b, false, limits)])
      clearTimeout(guard)
      const n = r.map(x => x.status === 'fulfilled' ? x.value.number : undefined)
      expect(n[0] === undefined || n[1] === undefined || n[0] !== n[1], `${from}${k} byte ${at}`).toBe(true)
    }
  })

  it('that answers the handshake with rubbish is refused', async () => {
    for (const first of [true, false]) for (const size of [0, 1, 31, 32, 64, 65, 80, 81, 82, 5000]) {
      const w = wire()
      const p = meet(first ? w.a : w.b, first, limits)
      p.catch(() => {})
      for (let k = 0; k < 2; k++) w.inject(first ? 'a' : 'b', globalThis.crypto.getRandomValues(new Uint8Array(size)))
      await expect(p, `${first} ${size}`).rejects.toMatchObject({ fault: 'unsafe' })
    }
  })

  // A's pieces after the handshake (0, 1): 2 yes, 3 size, 4.. parts.
  const tampers: [string, (p: Uint8Array) => Uint8Array[]][] = [
    ['drops', () => []],
    ['repeats', p => [p, p]],
    ['alters', p => [p.map((x, i) => i === 3 ? x ^ 1 : x)]],
    ['cuts short', p => [p.slice(0, -1)]],
    ['empties', () => [new Uint8Array()]],
    ['lengthens', p => [new Uint8Array([...p, 0])]],
    ['replaces', p => [globalThis.crypto.getRandomValues(new Uint8Array(p.length))]],
  ]
  for (const [what, how] of tampers) for (const at of [2, 3, 4, 6, 8]) it(`that ${what} piece ${at} is noticed, and nothing is kept`, async () => {
    let w!: ReturnType<typeof wire>
    const r = await whole(w = wire((f, k, p) => f === 'a' && k === at ? how(p) : [p]), bytes(500), bytes(50))
      .catch(e => [{ status: 'rejected', reason: e }, { status: 'rejected', reason: e }] as PromiseRejectedResult[])
    // The last piece repeated leaves nothing wrong with what arrived, which is whole.
    if (what === 'repeats' && at === 8) expect((r[1] as PromiseFulfilledResult<Uint8Array>).value).toEqual(bytes(500))
    else {
      expect(r[1]!.status).toBe('rejected')
      expect(w.isOver()).toBe(true)
    }
  })

  it('that swaps two pieces is noticed', async () => {
    let kept: Uint8Array | undefined
    const r = await whole(wire((f, k, p) => {
      if (f === 'a' && k === 4) return ((kept = p), [])
      if (f === 'a' && k === 5) return [p, kept!]
      return [p]
    }), bytes(500), bytes(50))
    expect(r[1].status).toBe('rejected')
  })

  it('that plays one direction back, or an old link, is noticed', async () => {
    const old = wire()
    await whole(old, bytes(500), bytes(50))
    const oldA = old.log.filter(x => x.from === 'a').map(x => x.piece)
    const r = await whole(wire((f, k, p) => [f === 'a' && k === 4 ? oldA[4]! : p]), bytes(500), bytes(50))
    expect(r[1].status).toBe('rejected')
    const w = wire()
    const [a] = await meetBoth(w)
    const yes = a.agree()
    yes.catch(() => {})
    w.inject('a', w.log.at(-1)!.piece)
    await new Promise(r2 => setTimeout(r2, 10))
    w.inject('a', w.log.at(-1)!.piece)
    await expect(yes).rejects.toMatchObject({ fault: 'unsafe' })
  })

  it('that keeps the pieces back, and says the link is over, leaves nothing kept', async () => {
    const r = await whole(wire((f, k, p) => f === 'a' && k >= 5 ? [] : [p]), bytes(500), bytes(50))
    expect(r[1].status).toBe('rejected')
  })
})

it('a device that lies about its size is refused', async () => {
  // Sealed by a device that met properly, so only the checks inside are tested.
  for (const lie of [0, 499, 501, 5001, 4294967295]) {
    const w = wire()
    const m = await meetBoth(w)
    await agreeBoth(m)
    const set = DataView.prototype.setUint32
    let once = false
    DataView.prototype.setUint32 = function (at: number, v: number, le?: boolean) {
      if (v === 500 && !once) {
        once = true
        return set.call(this, at, lie, le)
      }
      return set.call(this, at, v, le)
    }
    try {
      const r = await Promise.allSettled([m[0].exchange(bytes(500)), m[1].exchange(bytes(10))])
      expect(r[1].status, String(lie)).toBe('rejected')
    }
    finally {
      DataView.prototype.setUint32 = set
    }
  }
})

it('a link cut after something joined is not taken for a code that ran out', async () => {
  const w = wire()
  const p = meet(w.a, true, limits)
  p.catch(() => {})
  await w.b.take()
  // A's key cannot be handed over once the hello has come: cut there.
  const send = w.a.send
  w.a.send = async (x) => {
    w.end()
    return send(x)
  }
  await w.b.send(bytes(81))
  await expect(p).rejects.toMatchObject({ fault: 'cut' })
  const v = wire()
  const q = meet(v.a, true, limits)
  q.catch(() => {})
  await new Promise(r => setTimeout(r, 10))
  v.end()
  await expect(q).rejects.toMatchObject({ fault: 'ended' })
})

it('agreeing twice is agreeing once', async () => {
  const w = wire()
  const [a, b] = await meetBoth(w)
  await Promise.all([a.agree(), a.agree(), b.agree()])
  expect(w.log.length).toBe(5)
})
