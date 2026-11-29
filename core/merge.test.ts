import { describe, expect, it } from 'vitest'
import utenat from '../utenat.config.ts'
import { mergeProgress, replay, union } from './merge.ts'
import type { Attempt } from './merge.ts'
import { addDays } from './scheduler.ts'
import type { Result, ReviewState } from './scheduler.ts'

const S = utenat.drills
const at = (n: number, result: Result = 'clean'): Attempt => ({ result, day: addDays('2026-12-01', n), at: `${addDays('2026-12-01', n)}T10:00:00.000Z`, passageId: 'p', mode: 'recite' })
const st = (a: Attempt[]) => replay(a, S)!
const bare = (r: ReviewState) => ({ box: r.box, due: r.due, last: r.last })

describe('the progress of a line drilled on two devices', () => {
  const base = [at(0)]
  it('one that went on from the other is the later, whichever asks', () => {
    const more = [...base, at(1), at(4)]
    expect(mergeProgress(st(base), base, st(more), more, S)).toEqual(st(more))
    expect(mergeProgress(st(more), more, st(base), base, S)).toEqual(st(more))
  })
  it('two that went on apart are put together in the order they happened', () => {
    const phone = [...base, at(1, 'missed')]
    const computer = [...base, at(2)]
    expect(mergeProgress(st(phone), phone, st(computer), computer, S)).toEqual(st([at(0), at(1, 'missed'), at(2)]))
  })
  it('a miss is never lost by combining', () => {
    const phone = [at(0), at(5)]
    const computer = [at(0), at(6, 'missed')]
    expect(mergeProgress(st(phone), phone, st(computer), computer, S).box).toBe(1)
  })
  it('a state its history does not explain is not recalculated: the one that claims less, whichever was drilled last', () => {
    const odd: ReviewState = { box: 5, due: '2027-01-01', last: addDays('2026-12-01', 1) }
    const later = [...base, at(3)]
    expect(mergeProgress(odd, [...base, at(1)], st(later), later, S)).toEqual(st(later))
    const a: ReviewState = { box: 2, due: '2026-12-09', last: '2026-12-08' }
    const b: ReviewState = { box: 4, due: '2026-12-15', last: '2026-12-08' }
    expect(mergeProgress(a, [], b, [], S)).toEqual(a)
    expect(mergeProgress(b, [], a, [], S)).toEqual(a)
  })
  it('for any two histories: the same both ways, stable when repeated, and never a higher box than a history could reach', () => {
    let x = 3
    const r = (n: number) => (x = (x * 48271) % 2147483647) % n
    const some = () => Array.from({ length: r(5) }, () => at(r(40), (['clean', 'clean', 'prompted', 'missed'] as const)[r(4)]!))
    for (let i = 0; i < 4000; i++) {
      const common = some()
      const a = union(common, [...some(), at(50 + r(5))])
      const b = union(common, [...some(), at(50 + r(5))])
      const m = mergeProgress(st(a), a, st(b), b, S)
      expect(bare(mergeProgress(st(b), b, st(a), a, S))).toEqual(bare(m))
      const all = union(a, b)
      expect(bare(mergeProgress(m, all, st(b), b, S))).toEqual(bare(m))
      expect(bare(mergeProgress(st(a), a, m, all, S))).toEqual(bare(m))
      expect(m.box).toBeLessThanOrEqual(S.reviewIntervalsDays.length)
      expect(bare(m)).toEqual(bare(st(all)))
    }
  })
  it('three devices in any order come to the same', () => {
    const a = [at(0), at(1), at(9, 'missed')], b = [at(0), at(3)], c = [at(0), at(12), at(13)]
    const two = (x: Attempt[], y: Attempt[]) => mergeProgress(st(x), x, st(y), y, S)
    const end = (x: Attempt[], y: Attempt[], z: Attempt[]) => mergeProgress(two(x, y), union(x, y), st(z), z, S)
    expect(end(a, b, c)).toEqual(end(c, b, a))
    expect(end(b, c, a)).toEqual(end(a, b, c))
  })
})
