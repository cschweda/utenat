// Turns one section of a work into the rows the reader draws: speaker labels, stage
// directions, verse lines, and prose paragraphs. Framework-free, so a unit test can
// check that every word of every scene appears exactly once.

import type { LineKind, Section } from './schema.ts'
import { missingSpace } from './text.ts'
import type { Work } from './work.ts'

/** A run of text inside a row. */
export interface Segment {
  text: string
  /** Part of a stage direction or a printed heading: shown, never spoken. */
  stage?: boolean
  /** Words the King James translators added: printed in italics. */
  added?: boolean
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
  /** Poems: indentation steps as the source prints them (0 at the margin). */
  indent: number
  /** Poems: a new stanza or verse paragraph begins here. */
  stanza: boolean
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

const tokenMarksCache = new WeakMap<Work, { gaps: Set<number>, added: Set<number> }>()
/** The tokens that are editorial blanks, and those the King James translators added. */
function tokenMarks(work: Work): { gaps: Set<number>, added: Set<number> } {
  let t = tokenMarksCache.get(work)
  if (!t) {
    t = { gaps: new Set(), added: new Set() }
    for (const [k, a, b] of work.file.marks) {
      if (k === 'gap') t.gaps.add(a)
      else if (k === 'added') for (let i = a; i <= b; i++) t.added.add(i)
    }
    tokenMarksCache.set(work, t)
  }
  return t
}

/** Splits tokens from..to into runs of spoken text, stage text, and blanks. Spaces at the ends are dropped. */
export function segments(work: Work, from: number, to: number): Segment[] {
  const { kind, text } = work.tokens
  while (from <= to && kind[from] === 's') from++
  while (to >= from && kind[to] === 's') to--
  const { gaps, added } = tokenMarks(work)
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
    if (last && !last.gap && !!last.stage === stage && !!last.added === added.has(i)) {
      last.text += space + text[i]
      last.to = i
    }
    else {
      out.push({ text: text[i]!, ...(stage ? { stage: true } : {}), ...(added.has(i) ? { added: true } : {}), from: i, to: i })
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
  const { indent, stanza } = lineMarks(work)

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
      indent: indent.get(a) ?? 0,
      stanza: stanza.has(a),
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
      if (last?.type === 'prose' && last.speech === speech && !row.printed.stanza) last.lines.push(row.printed)
      else rows.push({ type: 'prose', speech, lines: [row.printed], from: row.from })
      continue
    }
    rows.push(row)
  }
  return rows
}

const marksCache = new WeakMap<Work, { indent: Map<number, number>, stanza: Set<number> }>()
/** Indentation (by a line's first token) and stanza starts, from the work's marks. */
export function lineMarks(work: Work): { indent: Map<number, number>, stanza: Set<number> } {
  let m = marksCache.get(work)
  if (!m) {
    m = { indent: new Map(), stanza: new Set() }
    for (const [kind, from] of work.file.marks) {
      if (kind === 'stanza') m.stanza.add(from)
      else if (/^indent\d$/.test(kind)) m.indent.set(from, Number(kind.slice(6)))
    }
    marksCache.set(work, m)
  }
  return m
}

/** The section index for a URL segment: "1.7", or "epilogue" / "prologue". -1 if none. */
export function sectionIndex(work: Work, slug: string): number {
  return work.file.sections.findIndex(s => sectionSlug(s[0]) === slug.toLowerCase())
}

/** The URL segment for a section label: "1.7" and "the-flea" stay, "Epilogue" becomes "epilogue". */
export function sectionSlug(label: string): string {
  return label.toLowerCase()
}

/** What a play's section is called, from its label: "Act 1, Scene 7", "Act 2, Chorus", "Induction, Scene 1". */
export function sectionNameOf(s: Section): string {
  const chorus = /^(\d+)\.Chorus$/.exec(s[0])
  if (chorus) return `Act ${chorus[1]}, Chorus`
  const front = /^([A-Z]\w+)\.(\d+)$/.exec(s[0])
  if (front) return `${front[1]}, Scene ${front[2]}`
  return s[2] === 0 ? s[0] : `Act ${s[1]}, Scene ${s[2]}`
}

/** What a section is called: "Act 1, Scene 7", "Epilogue", "Book IV", "The Flea". */
export function sectionName(work: Work, i: number): string {
  const s = work.file.sections[i]
  if (!s) return ''
  const title = work.file.sectionTitles?.[i]
  if (title) return title
  // A text of your own is one whole, with no acts or scenes.
  if (work.file.work.kind === 'text') return 'The whole text'
  return sectionNameOf(s)
}

/** The big numeral for a section: "1.7", "Epi.", a book's number, a poem's place in the list. */
export function sectionNumeral(work: Work, i: number): string {
  const s = work.file.sections[i]
  if (!s) return ''
  if (s[0] === 'Epilogue') return 'Epi.'
  if (s[0] === 'Prologue') return 'Pro.'
  if (s[0] === 'Induction') return 'Ind.'
  if (s[0].startsWith('Induction.')) return `Ind.${s[2]}`
  if (s[0].endsWith('.Chorus')) return `${s[1]}.Cho.`
  return /^[\d.]+$/.test(s[0]) ? s[0] : String(i + 1)
}

/**
 * How a line is cited: "1.7.64" in a play, "1.263" in Paradise Lost (book and line),
 * "The Flea 5" in a poem whose address is a name rather than a number.
 */
export function lineLabel(work: Work, line: number): string {
  const l = work.file.lines[line]
  if (!l) return ''
  const s = work.file.sections.findIndex(x => l[3] >= x[3] && l[4] <= x[4])
  const sec = work.file.sections[s]
  // Your own text's lines are numbered through, whatever its scenes.
  if (!sec || /^[\d.]+$/.test(sec[0]) || !work.file.sectionTitles) return l[0]
  return `${work.file.sectionTitles[s]} ${lineAnchor(l[0])}`
}

/** Short name for the pager: a play's "1.7", or a poem's title. */
export function sectionShort(work: Work, i: number): string {
  return work.file.sectionTitles?.[i] ?? work.file.sections[i]?.[0] ?? ''
}
