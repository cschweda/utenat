// The Build drill (docs/DESIGN.md, Practice modes): learn the first group, then the
// first two together, then the first three, until the whole passage is said at once.
// The groups are the passage's beats when it has two or more; otherwise its printed lines,
// a few at a time. Framework-free.

import type { Work } from './work.ts'

type Range = [number, number]

/**
 * The groups Build adds one at a time over tokens from..to: the beats given (when there
 * are two or more), else printed lines in groups of `linesPerGroup`, skipping lines that
 * lie wholly in a stage direction (nothing to say).
 */
export function buildGroups(work: Work, from: number, to: number, beats: readonly Range[], linesPerGroup: number): Range[] {
  const inside = beats.map(([a, b]): Range => [Math.max(a, from), Math.min(b, to)]).filter(([a, b]) => a <= b)
  if (inside.length >= 2) return inside
  const lines = work.file.lines.filter((l) => {
    if (l[3] < from || l[4] > to) return false
    for (let i = l[3]; i <= l[4]; i++) if (work.tokens.kind[i] === 'w' && !work.isStage(i)) return true
    return false
  })
  const groups: Range[] = []
  for (let k = 0; k < lines.length; k += Math.max(1, linesPerGroup)) {
    const chunk = lines.slice(k, k + Math.max(1, linesPerGroup))
    groups.push([chunk[0]![3], chunk[chunk.length - 1]![4]])
  }
  return groups
}

/** Stage k covers groups 0 through k: each stage adds one group to what came before. */
export function buildStages(groups: readonly Range[]): Range[] {
  return groups.map(([, b]) => [groups[0]![0], b] as Range)
}
