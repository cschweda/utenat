// Word ranges as saved: by source word id, never by token index, so a saved passage
// survives a rebuild of the data (docs/DESIGN.md, "Word ids survive a rebuild").

import type { Work } from './work.ts'

/** A range of a work as it is stored: first and last word id, inclusive, and the source it was made against. */
export interface StoredRange {
  workId: string
  from: string
  to: string
  /** The source hash of the work when the range was saved (Work.sourceVersion). */
  sourceVersion: string
}

/** Token index range [from, to]. */
export type IndexRange = [number, number]

/** Saves tokens from..to as word ids. The ends move inward past spaces, so a range always starts and ends on text. */
export function toStored(work: Work, from: number, to: number): StoredRange {
  if (from > to) [from, to] = [to, from]
  while (from < to && work.tokens.kind[from] === 's') from++
  while (to > from && work.tokens.kind[to] === 's') to--
  return { workId: work.file.work.id, from: work.tokens.id[from]!, to: work.tokens.id[to]!, sourceVersion: work.sourceVersion }
}

export type ResolveResult =
  | { ok: true, range: IndexRange, sameSource: boolean }
  | { ok: false, reason: 'other-work' | 'missing-word' }

/**
 * Finds a saved range in a loaded work. If the work was rebuilt from a different
 * source version, the range still resolves as long as both words still exist;
 * sameSource tells the caller to check it and say so.
 */
export function resolve(work: Work, stored: StoredRange): ResolveResult {
  if (stored.workId !== work.file.work.id) return { ok: false, reason: 'other-work' }
  const from = work.indexOf(stored.from)
  const to = work.indexOf(stored.to)
  if (from === undefined || to === undefined) return { ok: false, reason: 'missing-word' }
  return { ok: true, range: from <= to ? [from, to] : [to, from], sameSource: stored.sourceVersion === work.sourceVersion }
}

/** A stable key for a drill unit in saved data: its first and last word ids. */
export function unitKey(work: Work, unit: number): string {
  const [from, to] = work.file.units[unit]!
  return `${work.tokens.id[from]}-${work.tokens.id[to]}`
}

export function overlaps(a: IndexRange, b: IndexRange): boolean {
  return a[0] <= b[1] && b[0] <= a[1]
}

export function contains(outer: IndexRange, inner: IndexRange): boolean {
  return outer[0] <= inner[0] && inner[1] <= outer[1]
}

/**
 * Widens a selection to whole drill units, so "Learn this" on part of a line takes
 * the whole line. Tokens outside any unit (stage directions) are left as they are.
 */
export function snapToUnits(work: Work, [from, to]: IndexRange): IndexRange {
  const first = work.unitAt(from)
  const last = work.unitAt(to)
  return [first >= 0 ? work.file.units[first]![0] : from, last >= 0 ? work.file.units[last]![1] : to]
}
