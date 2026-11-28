import { describe, expect, it } from 'vitest'
import { align } from './align.ts'

const w = (s: string) => s.split(' ')
describe('lining up two versions of a text', () => {
  it('matches what is the same, and nothing else', () => {
    expect([...align(w('a b c d'), w('a b c d'))]).toEqual([0, 1, 2, 3])
    expect([...align(w('a b X d'), w('a b Y d'))]).toEqual([0, 1, -1, 3])
    expect([...align(w('a b c'), w('a Q R b c'))]).toEqual([0, 3, 4])
    expect([...align(w('x y'), w('p q'))]).toEqual([-1, -1])
    expect([...align([], w('a'))]).toEqual([])
  })
  it('never matches out of order, nor one word twice, on long texts with much repetition', () => {
    const a = Array.from({ length: 4000 }, (_, i) => ['the', 'king', 'and', `w${i % 97}`][i % 4]!)
    const b = a.filter((_, i) => i % 13 !== 5)
    const m = [...align(a, b)].filter(x => x >= 0)
    expect(m).toEqual([...new Set(m)].sort((x, y) => x - y))
    align(a, b).forEach((j, i) => j >= 0 && expect(b[j]).toBe(a[i]))
  })
})
