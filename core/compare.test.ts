import { describe, expect, it } from 'vitest'
import { addAnchor, placeAt } from './compare.ts'

describe('where a recitation is', () => {
  it('gives each line time by its length', () => {
    expect([0, 999, 1000, 2999, 3000, 3999, 4000, 9000].map(t => placeAt([10, 20, 10], [], 4000, t))).toEqual([0, 0, 1, 1, 2, 2, 2, 2])
  })
  it('goes by what the listener says, and estimates the rest from there', () => {
    const a = addAnchor([], { t: 3000, i: 1 })
    expect([0, 2999, 3000, 3499, 3500, 4000].map(t => placeAt([10, 10, 10], a, 4000, t))).toEqual([0, 0, 1, 1, 2, 2])
  })
  it('drops what a later word contradicts, and keeps what it does not', () => {
    const a = addAnchor(addAnchor([], { t: 1000, i: 1 }), { t: 5000, i: 4 })
    expect(addAnchor(a, { t: 3000, i: 2 })).toEqual([{ t: 1000, i: 1 }, { t: 3000, i: 2 }, { t: 5000, i: 4 }])
    expect(addAnchor(a, { t: 3000, i: 0 })).toEqual([{ t: 3000, i: 0 }, { t: 5000, i: 4 }])
    expect(addAnchor(a, { t: 1000, i: 2 })).toEqual([{ t: 1000, i: 2 }, { t: 5000, i: 4 }])
  })
  it('always shows the line just said to be heard, anywhere, and never goes back as time passes', () => {
    let seed = 7
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let k = 0; k < 300; k++) {
      const w = Array.from({ length: 1 + rnd(12) }, () => 1 + rnd(60))
      let a: { t: number, i: number }[] = []
      for (let j = 0; j < 5; j++) {
        const x = { t: rnd(10000), i: rnd(w.length) }
        a = addAnchor(a, x)
        expect(placeAt(w, a, 10000, x.t)).toBe(x.i)
      }
      let last = 0
      for (let t = 0; t <= 10000; t += 100) {
        const p = placeAt(w, a, 10000, t)
        expect(p).toBeGreaterThanOrEqual(last)
        expect(p).toBeLessThan(w.length)
        last = p
      }
    }
  })
  it('has no place in no lines', () => expect(placeAt([], [], 1000, 0)).toBe(-1))
})
