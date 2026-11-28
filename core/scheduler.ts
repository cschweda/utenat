// The review scheduler and the trouble-spot measure: plain arithmetic on boxes
// (docs/DESIGN.md, Practice modes). Settings are passed in, so this stays free of the
// app; the app passes the values from utenat.config.ts (drills).

export type Result = 'clean' | 'prompted' | 'missed'

/** A day, local to the user, as "YYYY-MM-DD". Days, not times, so a review late at night counts for that day. */
export type Day = string

export interface ReviewState {
  /** 1-based box. */
  box: number
  /** The first day the unit is due again. */
  due: Day
  /** The day of the last attempt, or null if never drilled. */
  last: Day | null
}

export interface SchedulerSettings {
  /** Days until due again, per box; box 1 is index 0. */
  reviewIntervalsDays: readonly number[]
  memorizedBox: number
}

export function addDays(day: Day, n: number): Day {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return t.toISOString().slice(0, 10)
}

/** Today in the user's own time zone. */
export function today(now = new Date()): Day {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** A unit never drilled: box 1, due now. */
export function fresh(day: Day): ReviewState {
  return { box: 1, due: day, last: null }
}

export function isDue(state: ReviewState, day: Day): boolean {
  return state.due <= day
}

/**
 * The state after one attempt on `day`:
 * - clean: up one box, but only when the unit was due, so repeating a passage in one
 *   sitting doesn't mark it learned;
 * - prompted: down one box (never below 1);
 * - missed: back to box 1.
 * The unit is then due again after its box's interval. A box beyond the last (after
 * the intervals list is shortened) counts as the last box.
 */
export function review(state: ReviewState, result: Result, day: Day, s: SchedulerSettings): ReviewState {
  const last = s.reviewIntervalsDays.length
  let box = Math.min(state.box, last)
  if (result === 'clean' && isDue(state, day)) box = Math.min(box + 1, last)
  else if (result === 'prompted') box = Math.max(box - 1, 1)
  else if (result === 'missed') box = 1
  else if (result === 'clean') return { ...state, box, last: day } // not due yet: no move
  return { box, due: addDays(day, s.reviewIntervalsDays[box - 1]!), last: day }
}

/** A passage is memorized when every one of its units has reached the memorized box. */
export function isMemorized(states: readonly (ReviewState | undefined)[], s: SchedulerSettings): boolean {
  return states.length > 0 && states.every(st => st !== undefined && st.box >= s.memorizedBox)
}

export interface TroubleSettings {
  troubleWindow: number
  /** Ascending counts that light steps 1 to 5. */
  troubleSteps: readonly number[]
}

/**
 * The trouble-spot step for a unit, 0 (no bar) to 5, from its results oldest first:
 * how many of the most recent `troubleWindow` attempts needed a prompt or were missed.
 */
export function troubleStep(results: readonly Result[], s: TroubleSettings): number {
  const recent = results.slice(-s.troubleWindow)
  const troubled = recent.filter(r => r !== 'clean').length
  let step = 0
  s.troubleSteps.forEach((min, k) => {
    if (troubled >= min) step = k + 1
  })
  return step
}
