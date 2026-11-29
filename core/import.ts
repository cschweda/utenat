// Turns a text someone pastes or uploads into a work, in the same shape as a converted
// play, so the reader, Say it, and the drills work on it unchanged. Runs in the browser;
// the text never leaves it.
//
// Rules (docs/KICKOFF.md, milestone 7):
// - The wording and punctuation are never changed. Each line break in the text is a
//   line. Runs of spaces within a line are stored as one space. A blank line becomes a
//   stanza or paragraph break, and leading spaces an indentation, as marks. The text as
//   typed is kept beside the work (TextRow.raw), so nothing is lost.
// - In a script (core/script.ts), names begin speeches and are not words to be said, and
//   stage directions are shown and never drilled, as in the plays.
// - A long line (unbroken prose) is drilled a sentence at a time; a short line (verse,
//   or prose already broken into lines) a line at a time.
// - Word ids are assigned once, here, in steps of 10 like Folger's, and stored with
//   the text. They are never renumbered. Editing a text keeps the id of every word that
//   stays (core/edit.ts) and gives new words ids never used before.

import { SCHEMA_VERSION } from './schema.ts'
import type { DrillUnit, Line, Mark, Speech, StageDirection, TokenKind, WorkFile } from './schema.ts'
import { readLines } from './script.ts'
import type { ScriptOptions } from './script.ts'
import { splitSentences } from './sentences.ts'

export interface ImportOptions {
  /** The text's id: "mine/<id>". */
  id: string
  title: string
  author: string
  /** An identifier for this version of the text, recorded on saved passages (e.g. a hash). */
  version: string
  /** How to read it as a script, if it is one. */
  script?: ScriptOptions
  /** The number of each token's id; 10, 20, 30, … if not given (core/edit.ts keeps old ones). */
  ids?: (kind: readonly TokenKind[], text: readonly string[]) => number[]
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
// Every kind of space (em, full-width, no-break, a form feed, …), each run stored as one: exactly
// what PUNCT leaves out, so that the three between them take every character.
const SPACE = /\s+/uy
const PUNCT = /([^\p{L}\p{N}\s])\1*/uy

/** Splits one line of text into word, space, and punctuation tokens. Never changes a character. */
export function tokenizeLine(src: string): { kind: TokenKind, text: string }[] {
  const out: { kind: TokenKind, text: string }[] = []
  let at = 0
  /** Up to here are quote marks no word follows: not looked through again at each of them. */
  let bare = 0
  while (at < src.length) {
    const start = at
    for (const [re, k] of [[WORD, 'w'], [SPACE, 's'], [PUNCT, 'p']] as const) {
      if (k === 'w' && at < bare) continue
      re.lastIndex = at
      const m = re.exec(src)
      if (!m) {
        if (k === 'w') for (bare = at; bare < src.length && '’\'‘'.includes(src[bare]!);) bare++
        continue
      }
      out.push({ kind: k, text: k === 's' ? ' ' : m[0] })
      at = re.lastIndex
      break
    }
    // Never reached while the three cover every character; a loop that cannot end would freeze the page.
    if (at === start) {
      const c = String.fromCodePoint(src.codePointAt(at)!)
      out.push({ kind: 'p', text: c })
      at += c.length
    }
  }
  return out
}

export function importText(raw: string, opts: ImportOptions, s: ImportSettings): WorkFile {
  if (raw.length > s.maxLength) throw new ImportError(`The text is too long: ${raw.length.toLocaleString()} characters; the most is ${s.maxLength.toLocaleString()}.`)
  const source = readLines(raw, opts.script)
  if (!source.length) throw new ImportError('The text is empty.')
  if (!source.some(l => l.type === 'line')) throw new ImportError('Nothing in the text is spoken: every line is a name or a stage direction.')

  const kind: TokenKind[] = []
  const text: string[] = []
  const inStage: boolean[] = []
  const lines: Line[] = []
  const stage: StageDirection[] = []
  const marks: Mark[] = []
  const speakers: [string, string][] = []
  const speakerOf = (name: string) => {
    const k = speakers.findIndex(x => x[1] === name)
    return k >= 0 ? k : speakers.push([name, name]) - 1
  }
  const speeches: Speech[] = []
  const push = (src: string, isStage: boolean): [number, number] => {
    const from = kind.length
    for (const t of tokenizeLine(src)) {
      kind.push(t.kind)
      text.push(t.text)
      inStage.push(isStage)
    }
    return [from, kind.length - 1]
  }
  const margin = Math.min(...source.map(l => (l.type === 'line' ? l.lead : Infinity)))
  let said: string | undefined
  // Scenes: each begins at its heading. Headings with nothing said between them, such as
  // "ACT ONE" and "SCENE 1", begin one scene, named by both.
  const scenes: { title: string[], from: number, lines: number }[] = [{ title: [], from: 0, lines: 0 }]
  for (const l of source) {
    if (l.type === 'stage') {
      if (l.scene && scenes.at(-1)!.lines) scenes.push({ title: [], from: kind.length, lines: 0 })
      if (l.scene) {
        scenes.at(-1)!.title.push(l.text)
        // Whoever was speaking begins again after it.
        said = undefined
      }
      const [a, b] = push(l.text, true)
      stage.push([`SD ${stage.length + 1}`, l.label ? 'label' : 'stage', a, b, 0])
      continue
    }
    const from = kind.length
    let at = 0
    for (const [a, b] of l.stage) {
      push(l.text.slice(at, a), false)
      // The space after it goes with it, so what is said on both sides has one space between.
      const end = b + /^\s*/.exec(l.text.slice(b))![0].length
      const [x, y] = push(l.text.slice(a, end), true)
      stage.push([`SD ${stage.length + 1}`, 'stage', x, y, 1])
      at = end
    }
    push(l.text.slice(at), false)
    const to = kind.length - 1
    scenes.at(-1)!.lines++
    const ln = lines.length + 1
    lines.push([String(ln), ln, l.text.length > s.proseLineLength ? 'p' : 'v', from, to, 0, 0, 0])
    const name = l.speaker ?? ''
    const opens = !speeches.length || said !== name || l.opens
    if (opens) speeches.push([speakerOf(name), from, to])
    else speeches.at(-1)![2] = to
    said = name
    // The name above a speech already sets it apart.
    if (l.gap && !(opens && name)) marks.push(['stanza', from, from])
    // Two spaces to a step, as the reader draws it; at most nine steps.
    if (l.lead > margin) marks.push([`indent${Math.max(1, Math.min(9, Math.round((l.lead - margin) / 2)))}`, from, from])
  }

  // Drill units: a verse line each; a paragraph of prose split into sentences. A stage
  // direction is never part of one, unless words are said on both sides of it.
  const trim = (a: number, b: number): DrillUnit | null => {
    while (a <= b && (kind[a] === 's' || inStage[a])) a++
    while (b >= a && (kind[b] === 's' || inStage[b])) b--
    for (let i = a; i <= b; i++) if (kind[i] !== 's' && !inStage[i]) return [a, b]
    return null
  }
  const units: DrillUnit[] = []
  let run: number[] = []
  const flush = () => {
    units.push(...splitSentences(run, kind, text, trim))
    run = []
  }
  const breaks = new Set([...speeches.map(x => x[1]), ...marks.filter(m => m[0] === 'stanza').map(m => m[1])])
  for (const [, , k, a, b] of lines) {
    if (breaks.has(a)) flush()
    if (k === 'p') {
      for (let i = a; i <= b; i++) if (!inStage[i]) run.push(i)
      continue
    }
    flush()
    const u = trim(a, b)
    if (u) units.push(u)
  }
  flush()

  // A heading at the very end begins nothing.
  while (scenes.length > 1 && !scenes.at(-1)!.lines) scenes.pop()
  const several = scenes.length > 1
  const last = kind.length - 1
  const ids = opts.ids?.(kind, text) ?? kind.map((_, i) => (i + 1) * 10)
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
    speakers,
    // Ids are stored as differences: 10 each in a new text, whatever they must be in an edited one.
    tok: { k: kind.join(''), id: ids.map((n, i) => n - (ids[i - 1] ?? 0)), t: text.filter((_, i) => kind[i] !== 's') },
    sections: scenes.map((s, i) => [String(i + 1), 1, i + 1, s.from, (scenes[i + 1]?.from ?? kind.length) - 1]),
    ...(several ? { sectionTitles: scenes.map((s, i) => s.title.join(' · ') || (i ? `Scene ${i + 1}` : 'Opening')) } : {}),
    lines,
    speeches,
    stage,
    units,
    marks,
    markLabels: {},
  }
}
