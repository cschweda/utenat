import { describe, expect, it } from 'vitest'
import { ownStart } from './clips.ts'

const bytes = (...p: (string | number[])[]) => new Uint8Array(p.flatMap(x => (typeof x === 'string' ? [...x].map(c => c.charCodeAt(0)) : x)))
const webm = (body: string) => bytes([0x1A, 0x45, 0xDF, 0xA3, 0x9F, 0x42, 0x86, 0x81, 1, 0x42, 0x82, 0x84], 'webm', body)
const mp4 = (body: string) => bytes([0, 0, 0, 20], 'ftypiso5', [0, 0, 2, 0], 'iso5', body)
const join = (...a: Uint8Array[]) => new Uint8Array(a.flatMap(x => [...x]))

describe('a clip with the one before it in front', () => {
  for (const [name, make] of [['WebM', webm], ['MP4', mp4]] as const) {
    it(`${name}: its own begins where the last file does`, () => {
      const [a, b] = [make('first line'), make('second')]
      expect(ownStart(a)).toBe(0)
      expect(join(a, b).slice(ownStart(join(a, b)))).toEqual(b)
      expect(join(a, a, b).slice(ownStart(join(a, a, b)))).toEqual(b)
    })
  }
  it('bytes that only happen to look like a beginning are left alone', () => {
    expect(ownStart(webm('xx\x1A\x45\xDF\xA3 and no name'))).toBe(0)
    expect(ownStart(mp4('the word ftyp, said'))).toBe(0)
    expect(ownStart(mp4('\x7F\x00\x00\x00ftypiso5'))).toBe(0)
    // The other kind's beginning, inside this kind.
    expect(ownStart(join(webm('a'), mp4('b')))).toBe(0)
  })
  it('anything else is left as it is', () => {
    for (const b of [bytes(), bytes('x'), bytes('OggS....'), new Uint8Array(1000)]) expect(ownStart(b)).toBe(0)
  })
  it('a large clip is looked through quickly', () => {
    const big = join(webm('a'), new Uint8Array(5_000_000).fill(0x1A))
    const t = performance.now()
    ownStart(big)
    expect(performance.now() - t).toBeLessThan(1500)
  })
})
