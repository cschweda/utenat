// Combining what two devices know of one line's progress. A review state is the replay of
// its results (scheduler.ts), so two histories can be put together and replayed, rather
// than one thrown away. Framework-free and pure.

import { fresh, review } from './scheduler.ts'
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
 * The progress of a line drilled on two devices. The one whose history holds the other's is
 * the later. Otherwise they are put together, if each is what its history says; if not (an
 * edit began the line again, or the settings have changed), the one drilled last, and of
 * two drilled the same day the one that claims less. The same whichever is called ours.
 */
export function mergeProgress(ours: ReviewState, oursDone: readonly Attempt[], theirs: ReviewState, theirsDone: readonly Attempt[], s: SchedulerSettings): ReviewState {
  const all = union(oursDone, theirsDone)
  const [a, b] = [union(oursDone, []).length, union(theirsDone, []).length]
  if (a !== b) {
    if (all.length === a) return ours
    if (all.length === b) return theirs
  }
  const [x, y] = [replay(oursDone, s), replay(theirsDone, s)]
  if (all.length > Math.max(a, b) && x && y && same(x, ours) && same(y, theirs)) return replay(all, s)!
  if (same(ours, theirs)) return ours
  if (ours.last !== theirs.last) return (ours.last ?? '') > (theirs.last ?? '') ? ours : theirs
  if (ours.box !== theirs.box) return ours.box < theirs.box ? ours : theirs
  return ours.due <= theirs.due ? ours : theirs
}
