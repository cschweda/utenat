// Turns a text someone pastes or uploads into a work, in the same shape as a converted
// play, so the reader, Say it, and the drills work on it unchanged. Runs in the browser;
// the text never leaves it.
//
// Rules (docs/KICKOFF.md, milestone 7):
// - The wording and punctuation are never changed. Each line break in the text is a
//   line. Runs of spaces within a line are stored as one space, and a line's leading
//   and trailing spaces and blank lines are dropped: layout, not wording.
// - A long line (unbroken prose) is drilled a sentence at a time; a short line (verse,
//   or prose already broken into lines) a line at a time.
// - Word ids are assigned once, here, in steps of 10 like Folger's, and stored with
//   the text. They are never renumbered; an edited text will be a new version.

import { SCHEMA_VERSION } from './schema.ts'
import type { DrillUnit, Line, TokenKind, WorkFile } from './schema.ts'
import { splitSentences } from './sentences.ts'

export interface ImportOptions {
  /** The text's id: "mine/<id>". */
  id: string
  title: string
  author: string
  /** An identifier for this version of the text, recorded on saved passages (e.g. a hash). */
  version: string
}

export interface ImportSettings {
  /** A line longer than this many characters is treated as prose. */
  proseLineLength: number
  /** Most characters accepted. */
  maxLength: number
}

export class ImportError extends Error {}

// A word: letters or digits, with apostrophes and hyphens inside or at either end
// ("’tis", "th’", "don’t", "well-a-day"). Anything else that is not a space is punctuation,
// one token per run of the same mark ("…", "--", "!?").
const WORD = /[’'‘]*[\p{L}\p{N}]+(?:[’'‘\-][\p{L}\p{N}]+)*[’']?/uy
const SPACE = /[ \t ]+/y
const PUNCT = /([^\p{L}\p{N}\s])\1*/uy

/** Splits one line of text into word, space, and punctuation tokens. Never changes a character. */
export function tokenizeLine(src: string): { kind: TokenKind, text: string }[] {
  const out: { kind: TokenKind, text: string }[] = []
  let at = 0
  while (at < src.length) {
    for (const [re, k] of [[WORD, 'w'], [SPACE, 's'], [PUNCT, 'p']] as const) {
      re.lastIndex = at
      const m = re.exec(src)
      if (!m) continue
      out.push({ kind: k, text: k === 's' ? ' ' : m[0] })
      at = re.lastIndex
      break
    }
  }
  return out
}

export function importText(raw: string, opts: ImportOptions, s: ImportSettings): WorkFile {
  if (raw.length > s.maxLength) throw new ImportError(`The text is too long: ${raw.length.toLocaleString()} characters; the most is ${s.maxLength.toLocaleString()}.`)
  const sourceLines = raw.replace(/\r\n?/g, '\n').split('\n').map(l => l.trim()).filter(l => l !== '')
  if (!sourceLines.length) throw new ImportError('The text is empty.')

  const kind: TokenKind[] = []
  const text: string[] = []
  const lines: Line[] = []
  for (const [n, src] of sourceLines.entries()) {
    const from = kind.length
    for (const t of tokenizeLine(src)) {
      kind.push(t.kind)
      text.push(t.text)
    }
    const ln = n + 1
    lines.push([String(ln), ln, src.length > s.proseLineLength ? 'p' : 'v', from, kind.length - 1, 0, 0, 0])
  }

  // Drill units: a verse line each; consecutive prose lines split into sentences.
  const trim = (a: number, b: number): DrillUnit | null => {
    while (a <= b && kind[a] === 's') a++
    while (b >= a && kind[b] === 's') b--
    return a <= b ? [a, b] : null
  }
  const units: DrillUnit[] = []
  let run: number[] = []
  const flush = () => {
    units.push(...splitSentences(run, kind, text, trim))
    run = []
  }
  for (const [, , k, a, b] of lines) {
    if (k === 'p') {
      for (let i = a; i <= b; i++) run.push(i)
      continue
    }
    flush()
    const u = trim(a, b)
    if (u) units.push(u)
  }
  flush()

  const last = kind.length - 1
  return {
    schema: SCHEMA_VERSION,
    work: {
      id: opts.id,
      title: opts.title,
      author: opts.author,
      library: 'mine',
      kind: 'text',
      source: { name: 'Your text', format: 'text', file: '', edition: '1', date: '', sha256: opts.version },
      license: 'Yours',
    },
    speakers: [['', '']],
    // Ids in steps of 10, like Folger's, so a later edit can slot new words between.
    // Delta-encoded ids: every step is 10, so the ids run 10, 20, 30, … with room between.
    tok: { k: kind.join(''), id: kind.map(() => 10), t: text.filter((_, i) => kind[i] !== 's') },
    sections: [['1', 1, 1, 0, last]],
    lines,
    speeches: [[0, 0, last]],
    stage: [],
    units,
    marks: [],
    markLabels: {},
  }
}
