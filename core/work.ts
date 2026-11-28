// A loaded work: the data file, decoded once, with the lookups the reader and the
// drills need. Framework-free; no Vue, no browser APIs.

import { SCHEMA_VERSION } from './schema.ts'
import type { DrillUnit, Line, Section, StageDirection, WorkFile } from './schema.ts'
import { decodeTokens, lineStartMask, rangeText, stageMask } from './text.ts'
import type { Tokens } from './text.ts'

export interface Work {
  file: WorkFile
  tokens: Tokens
  /** The source this work was built from; saved records note it (see ranges.ts). */
  sourceVersion: string
  /** Token index for a source id such as "w0066730", or undefined. */
  indexOf: (id: string) => number | undefined
  isStage: (i: number) => boolean
  isLineStart: (i: number) => boolean
  /** The line with this number ("1.7.1"), or undefined. */
  line: (n: string) => Line | undefined
  /** The section ("1.7"), or undefined. */
  section: (label: string) => Section | undefined
  /** Index into file.lines of the line containing token i, or -1. */
  lineAt: (i: number) => number
  /** Index into file.speeches of the speech containing token i, or -1. */
  speechAt: (i: number) => number
  /** Index into file.units of the drill unit containing token i, or -1. */
  unitAt: (i: number) => number
  /** Exact text of tokens from..to: stage directions left out, a space at a prose line break. */
  text: (from: number, to: number, opts?: { keepStage?: boolean }) => string
  stageAt: (i: number) => StageDirection | undefined
}

export class WorkFormatError extends Error {}

/** Checks the parts of a data file a reader relies on, so a bad or stale file fails clearly. */
function check(data: unknown): WorkFile {
  const f = data as Partial<WorkFile>
  if (!f || typeof f !== 'object') throw new WorkFormatError('Not a work file')
  if (f.schema !== SCHEMA_VERSION) throw new WorkFormatError(`Work file schema ${String(f.schema)}; this app reads schema ${SCHEMA_VERSION}`)
  const n = f.tok?.k?.length ?? -1
  if (n <= 0 || f.tok!.id.length !== n) throw new WorkFormatError('Token arrays do not line up')
  for (const key of ['speakers', 'sections', 'lines', 'speeches', 'stage', 'units', 'marks'] as const) {
    if (!Array.isArray(f[key])) throw new WorkFormatError(`Missing ${key}`)
  }
  return f as WorkFile
}

/** Lookup from token index to the index of the range containing it, for sorted, non-overlapping ranges. */
function owner(count: number, ranges: readonly (readonly [number, number])[]): Int32Array {
  const at = new Int32Array(count).fill(-1)
  ranges.forEach(([from, to], r) => at.fill(r, from, to + 1))
  return at
}

export function loadWork(data: unknown): Work {
  const file = check(data)
  const tokens = decodeTokens(file)
  const count = tokens.id.length
  const ids = new Map(tokens.id.map((id, i) => [id, i]))
  const isStage = stageMask(file)
  const isLineStart = lineStartMask(file)
  const lines = new Map(file.lines.map(l => [l[0], l]))
  const sections = new Map(file.sections.map(s => [s[0], s]))
  const lineOwner = owner(count, file.lines.map(l => [l[3], l[4]] as const))
  const speechOwner = owner(count, file.speeches.map(s => [s[1], s[2]] as const))
  const unitOwner = owner(count, file.units)
  const stageOwner = new Int32Array(count).fill(-1)
  file.stage.forEach(([, , from, to], s) => {
    for (let i = from; i <= to; i++) if (stageOwner[i] === -1) stageOwner[i] = s // outermost first
  })

  return {
    file,
    tokens,
    sourceVersion: file.work.source.sha256,
    indexOf: id => ids.get(id),
    isStage,
    isLineStart,
    line: n => lines.get(n),
    section: label => sections.get(label),
    lineAt: i => lineOwner[i] ?? -1,
    speechAt: i => speechOwner[i] ?? -1,
    unitAt: i => unitOwner[i] ?? -1,
    text: (from, to, opts = {}) => rangeText(tokens, from, to, { skip: opts.keepStage ? undefined : isStage, lineStart: isLineStart }),
    stageAt: (i) => {
      const s = stageOwner[i]
      return s === undefined || s < 0 ? undefined : file.stage[s]
    },
  }
}

/** Drill units that lie wholly inside tokens from..to, as indices into file.units. */
export function unitsWithin(work: Work, from: number, to: number): number[] {
  const out: number[] = []
  work.file.units.forEach(([a, b]: DrillUnit, u) => {
    if (a >= from && b <= to) out.push(u)
  })
  return out
}
