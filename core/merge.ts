// Combining what two devices know of one line's progress. A review state is the replay of
// its results (scheduler.ts), so two histories can be put together and replayed, rather
// than one thrown away. Framework-free and pure.

import { addDays, fresh, review } from './scheduler.ts'
import type { Day, Result, ReviewState, SchedulerSettings } from './scheduler.ts'

export interface Attempt { result: Result, day: Day, at: string, passageId: string, mode: string }

const key = (a: Attempt) => [a.at, a.result, a.day, a.mode, a.passageId].join('|')
const byTime = (a: Attempt, b: Attempt) => Date.parse(a.at) - Date.parse(b.at) || (key(a) < key(b) ? -1 : 1)
const same = (a: ReviewState, b: ReviewState) => a.box === b.box && a.due === b.due && a.last === b.last

/** Both histories as one, each attempt once, in the order they happened. */
export function union(a: readonly Attempt[], b: readonly Attempt[]): Attempt[] {
  return [...new Map([...a, ...b].map(x => [key(x), x])).values()].sort(byTime)
}

export function replay(attempts: readonly Attempt[], s: SchedulerSettings): ReviewState | undefined {
  const all = [...attempts].sort(byTime)
  return all.length ? all.reduce<ReviewState>((st, a) => review(st, a.result, a.day, s), fresh(all[0]!.day)) : undefined
}

/**
 * The progress of a line drilled on two devices. If ours has all of theirs, ours is the
 * later. Theirs is taken, or the two put together, only where what is claimed is what the
 * history says. Where it is not (an edit began the line again, the settings have changed,
 * or the file has been tampered with) what is here is kept if its history bears it out, and
 * otherwise the least that either claims.
 */
export function mergeProgress(ours: ReviewState, oursDone: readonly Attempt[], theirs: ReviewState, theirsDone: readonly Attempt[], s: SchedulerSettings): ReviewState {
  const all = union(oursDone, theirsDone)
  const [a, b] = [union(oursDone, []).length, union(theirsDone, []).length]
  if (a !== b) {
    if (all.length === a) return ours
  }
  const [x, y] = [replay(oursDone, s), replay(theirsDone, s)]
  if (a !== b && all.length === b && y && same(y, theirs)) return theirs
  if (all.length > Math.max(a, b) && x && y && same(x, ours) && same(y, theirs)) return replay(all, s)!
  if (same(ours, theirs)) return ours
  if (x && same(x, ours)) return ours
  // Nothing vouches for either: the smaller box, the earlier day, and that no later than the
  // box allows, so that no claim can put a line off.
  const box = Math.min(ours.box, theirs.box, s.reviewIntervalsDays.length)
  const last = [ours.last, theirs.last].reduce((p, q) => ((p ?? '') >= (q ?? '') ? p : q))
  const due = [ours.due, theirs.due, ...(last ? [addDays(last, s.reviewIntervalsDays[box - 1]!)] : [])].sort()[0]!
  return { box, due, last }
}
