import { describe, expect, it } from 'vitest'
import utenat from '../utenat.config.ts'
import { addDays, fresh, isDue, isMemorized, review, today, troubleStep } from './scheduler.ts'
import type { Result, ReviewState } from './scheduler.ts'

const s = utenat.drills
const D = '2026-12-01'

/** Runs a sequence of [day, result] through review, from a fresh unit. */
function run(steps: [string, Result][]): ReviewState {
  return steps.reduce((st, [day, r]) => review(st, r, day, s), fresh(steps[0]![0]))
}

describe('days', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })
  it('uses the local date, not UTC', () => {
    expect(today(new Date(2026, 11, 1, 23, 30))).toBe('2026-12-01')
  })
})

describe('review', () => {
  it('starts a unit in box 1, due now', () => {
    expect(fresh(D)).toEqual({ box: 1, due: D, last: null })
    expect(isDue(fresh(D), D)).toBe(true)
  })

  it('moves a clean unit up one box and sets the next due day from that box', () => {
    const st = review(fresh(D), 'clean', D, s)
    expect(st).toEqual({ box: 2, due: addDays(D, s.reviewIntervalsDays[1]!), last: D })
  })

  it('does not move a unit up when it was not due, so one sitting cannot mark it learned', () => {
    const once = review(fresh(D), 'clean', D, s)
    const again = review(once, 'clean', D, s)
    expect(again.box).toBe(2)
    expect(again.due).toBe(once.due)
  })

  it('moves a prompted unit down one box, never below box 1', () => {
    const up = run([[D, 'clean'], [addDays(D, 1), 'clean']])
    expect(up.box).toBe(3)
    expect(review(up, 'prompted', addDays(D, 2), s).box).toBe(2)
    expect(review(fresh(D), 'prompted', D, s).box).toBe(1)
  })

  it('sends a missed unit back to box 1, due now', () => {
    const up = run([[D, 'clean'], [addDays(D, 1), 'clean']])
    expect(review(up, 'missed', addDays(D, 5), s)).toEqual({ box: 1, due: addDays(D, 5), last: addDays(D, 5) })
  })

  it('stops at the last box', () => {
    let st = fresh(D)
    let day = D
    for (let k = 0; k < 10; k++) {
      st = review(st, 'clean', day, s)
      day = st.due
    }
    expect(st.box).toBe(s.reviewIntervalsDays.length)
  })

  it('treats a box beyond the list (after the intervals are shortened) as the last box', () => {
    const st = review({ box: 9, due: D, last: null }, 'clean', D, s)
    expect(st.box).toBe(s.reviewIntervalsDays.length)
  })
})

describe('memorized', () => {
  it('reaches the memorized box only after clean recitals on separate days', () => {
    // Box 4 needs three clean steps up, each on a day the unit was due.
    let st = fresh(D)
    const days: string[] = []
    while (st.box < s.memorizedBox) {
      days.push(st.due)
      st = review(st, 'clean', st.due, s)
    }
    expect(new Set(days).size).toBe(s.memorizedBox - 1)
    expect(isMemorized([st], s)).toBe(true)
  })

  it('needs every unit of the passage there, and at least one unit', () => {
    const done: ReviewState = { box: s.memorizedBox, due: D, last: D }
    expect(isMemorized([done, done], s)).toBe(true)
    expect(isMemorized([done, { ...done, box: s.memorizedBox - 1 }], s)).toBe(false)
    expect(isMemorized([done, undefined], s)).toBe(false)
    expect(isMemorized([], s)).toBe(false)
  })
})

describe('trouble-spot step', () => {
  const r = (n: number, bad: Result = 'prompted'): Result[] => Array.from({ length: n }, () => bad)

  it('shows no bar for a unit never troubled', () => {
    expect(troubleStep([], s)).toBe(0)
    expect(troubleStep(r(6, 'clean'), s)).toBe(0)
  })

  it('maps troubled attempts to the five steps', () => {
    expect([1, 2, 3, 4, 5, 7, 8, 10].map(n => troubleStep(r(n, 'missed'), s))).toEqual([1, 2, 3, 3, 4, 4, 5, 5])
  })

  it('looks back only over the most recent attempts, so old trouble fades', () => {
    expect(troubleStep([...r(8), ...r(s.troubleWindow, 'clean')], s)).toBe(0)
  })
})
