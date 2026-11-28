// Finds a famous passage's first line by its scene and words, so the curated list in
// libraries/<library>/famous.json never holds a line number that could drift.

import { sectionIndex } from './layout.ts'
import type { Work } from './work.ts'

export interface FamousEntry {
  title: string
  who: string
  /** The speaker label as printed; checked by a test. */
  speaker: string
  /** URL segment of the scene: "1.7", or "epilogue". */
  scene: string
  /** Words from the passage's first line, as printed. */
  find: string
}

const norm = (s: string) => s.toLowerCase().replace(/['’]/g, '’').replace(/\s+/g, ' ')

/** The index into file.lines of the first line in the scene containing `find`, or -1. */
export function findLine(work: Work, scene: string, find: string): number {
  const s = sectionIndex(work, scene)
  if (s < 0) return -1
  const [, , , from, to] = work.file.sections[s]!
  const want = norm(find)
  return work.file.lines.findIndex(l => l[3] >= from && l[4] <= to && norm(work.text(l[3], l[4])).includes(want))
}
