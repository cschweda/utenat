// Turns one section of a work into the rows the reader draws: speaker labels, stage
// directions, verse lines, and prose paragraphs. Framework-free, so a unit test can
// check that every word of every scene appears exactly once.

import type { LineKind } from './schema.ts'
import { missingSpace } from './text.ts'
import type { Work } from './work.ts'

/** A run of text inside a row. */
export interface Segment {
  text: string
  /** Part of a stage direction or a printed heading: shown, never spoken. */
  stage?: boolean
  /** An editorial blank: an empty word the editors left open ("And either ⟨ ⟩ the devil"). */
  gap?: boolean
  /** First and last token index, for actions on part of a line later. */
  from: number
  to: number
}

export interface PrintedLine {
  /** Index into file.lines. */
  line: number
  /** The edition's number, "1.7.64". */
  n: string
  /** What the page shows and links to: "64". */
  anchor: string
  kind: LineKind
  segments: Segment[]
  /** Index into file.lines of the share this one continues (stepped layout), or -1. */
  sharePrev: number
  /** A turned-under row: the end of the line above, set to the right. */
  turned: boolean
  /** The whole line lies inside a stage direction (Hamlet's dumb show). */
  inStage: boolean
}

export type Row =
  | { type: 'speaker', speech: number, label: string, from: number }
  | { type: 'stage', stage: number, segments: Segment[], from: number }
  | { type: 'verse', printed: PrintedLine, from: number }
  /** Consecutive prose lines of one speech, drawn as a paragraph. */
  | { type: 'prose', speech: number, lines: PrintedLine[], from: number }

export function lineAnchor(n: string): string {
  return n.slice(n.lastIndexOf('.') + 1)
}

/** Splits tokens from..to into runs of spoken text, stage text, and blanks. Spaces at the ends are dropped. */
export function segments(work: Work, from: number, to: number): Segment[] {
  const { kind, text } = work.tokens
  while (from <= to && kind[from] === 's') from++
  while (to >= from && kind[to] === 's') to--
  const gaps = new Set(work.file.marks.filter(m => m[0] === 'gap').map(m => m[1]))
  const out: Segment[] = []
  for (let i = from; i <= to; i++) {
    const stage = work.isStage(i)
    const gap = gaps.has(i)
    const last = out[out.length - 1]
    if (gap) {
      out.push({ text: '', gap: true, from: i, to: i })
      continue
    }
    // A printed line break inside a stage direction has no space token ("Servants / with").
    const space = i > from && missingSpace(work.tokens, i - 1, i) ? ' ' : ''
    if (last && !last.gap && !!last.stage === stage) {
      last.text += space + text[i]
      last.to = i
    }
    else {
      out.push({ text: text[i]!, ...(stage ? { stage: true } : {}), from: i, to: i })
    }
  }
  return out
}

/** The rows of one section (file.sections[section]), in reading order. */
export function sectionRows(work: Work, section: number): Row[] {
  const [, , , from, to] = work.file.sections[section]!
  return rangeRows(work, from, to)
}

/**
 * The rows for tokens from..to, in reading order: a scene, or a passage. A passage
 * that starts inside a speech still opens with that speaker's name.
 */
export function rangeRows(work: Work, from: number, to: number): Row[] {
  const { file } = work
  const lineIdx: number[] = []
  file.lines.forEach((l, i) => {
    if (l[3] >= from && l[4] <= to) lineIdx.push(i)
  })
  const byFtln = new Map(file.lines.map((l, i) => [l[1], i]))

  // Stage directions drawn as their own rows: those not inside a line, not nested in
  // another stage direction, and not holding lines themselves (the dumb show's lines
  // are drawn as lines instead).
  const stageRows: number[] = []
  file.stage.forEach(([, , a, b], s) => {
    if (a < from || b > to) return
    const insideLine = lineIdx.some(i => file.lines[i]![3] <= a && b <= file.lines[i]![4])
    const nested = file.stage.some(([, , c, d], t) => t !== s && c <= a && b <= d && (c < a || d > b || t < s))
    const holdsLines = lineIdx.some(i => a <= file.lines[i]![3] && file.lines[i]![4] <= b)
    if (!insideLine && !nested && !holdsLines) stageRows.push(s)
  })

  const printed = (i: number): PrintedLine => {
    const [n, , kind, a, b, prev, , continues] = file.lines[i]!
    let inStage = true
    for (let t = a; t <= b; t++) if (work.tokens.kind[t] !== 's' && !work.isStage(t)) inStage = false
    return {
      line: i,
      n,
      anchor: lineAnchor(n),
      kind,
      segments: segments(work, a, b),
      sharePrev: prev ? byFtln.get(prev) ?? -1 : -1,
      turned: continues > 0,
      inStage,
    }
  }

  type Item = { at: number, order: number, row: Row }
  const items: Item[] = []
  file.speeches.forEach(([sp, a, b], s) => {
    if (b < from || a > to) return
    const at = Math.max(a, from)
    items.push({ at, order: 0, row: { type: 'speaker', speech: s, label: file.speakers[sp]![1], from: at } })
  })
  for (const s of stageRows) {
    const [, , a, b] = file.stage[s]!
    items.push({ at: a, order: 1, row: { type: 'stage', stage: s, segments: segments(work, a, b), from: a } })
  }
  for (const i of lineIdx) {
    const p = printed(i)
    items.push({ at: file.lines[i]![3], order: 1, row: { type: 'verse', printed: p, from: file.lines[i]![3] } })
  }
  items.sort((x, y) => x.at - y.at || x.order - y.order)

  // Consecutive prose lines of the same speech become one paragraph.
  const rows: Row[] = []
  for (const { row } of items) {
    if (row.type === 'verse' && row.printed.kind === 'p' && !row.printed.inStage) {
      const speech = work.speechAt(row.from)
      const last = rows[rows.length - 1]
      if (last?.type === 'prose' && last.speech === speech) last.lines.push(row.printed)
      else rows.push({ type: 'prose', speech, lines: [row.printed], from: row.from })
      continue
    }
    rows.push(row)
  }
  return rows
}

/** The section index for a URL segment: "1.7", or "epilogue" / "prologue". -1 if none. */
export function sectionIndex(work: Work, slug: string): number {
  return work.file.sections.findIndex(s => sectionSlug(s[0]) === slug.toLowerCase())
}

/** The URL segment for a section label: "1.7" stays, "Epilogue" becomes "epilogue". */
export function sectionSlug(label: string): string {
  return label.toLowerCase()
}
