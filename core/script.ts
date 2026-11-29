// Reads a pasted text as lines: what is spoken, by whom, and what is a stage direction.
// Nothing is decided for good here: the names found are shown to be corrected before the
// text is saved. Framework-free.

import { readFountain } from './fountain.ts'

/** How a text is read as a script; absent for a text with no speakers. */
export interface ScriptOptions {
  /** The names that begin a speech, exactly as written. */
  names: string[]
  /** Whether words in ( ) or [ ] are stage directions. */
  stage: boolean
  /** Read as Fountain (core/fountain.ts): the rest is then not used. */
  fountain?: true
}

export type SourceLine =
  /** `text` is spoken, but for `stage`: ranges of characters of it, [from, to). */
  | { type: 'line', text: string, lead: number, gap: boolean, stage: [number, number][], speaker?: string, /** The first line after a name. */ opens?: boolean }
  | { type: 'stage', text: string, label: boolean, /** A scene begins here. */ scene?: true }

const CAPS = String.raw`(?:(?:MRS?|MS|DR|ST|PROF|REV|SGT|CAPT|LT)\. )?\p{Lu}[\p{Lu}\p{M}\p{N}'’&/\- ]{0,40}?`
const PAREN = String.raw`(?:\s*(\([^()]*\)|\[[^\[\]]*\]))?`
/** A name in capitals alone on its line, or before a colon or a full stop and what is said. */
const ALONE = new RegExp(`^(${CAPS})${PAREN}[.:]?$`, 'u')
const BEFORE = new RegExp(`^(${CAPS})${PAREN}[.:]\\s+(\\S[\\s\\S]*)$`, 'u')
/** "Anna: …": a name not in capitals, taken only where it comes up again. */
const MIXED = new RegExp(String.raw`^(\p{Lu}[\p{L}\p{M}'’.\-]*(?: [\p{L}\p{M}'’.\-]+){0,2})${PAREN}:(?:\s+\S[\s\S]*)?$`, 'u')
/** What may follow a name: words in brackets, then the end of the line, or a mark and what is said. */
const AFTER = new RegExp(`^${PAREN}(?:[.:]?$|[.:]\\s)`, 'u')
const HEADING = /^(?:ACT|SCENE|PROLOGUE|EPILOGUE|INTERMISSION|CURTAIN|BLACKOUT|THE END|END OF|FADE|CUT TO|DISSOLVE|INT\.|EXT\.|INT\/EXT)(?=$|[\s.:,])/
/** The headings that begin a scene. */
export const SCENE_HEADING = /^(?:ACT|SCENE|PROLOGUE|EPILOGUE|INT\.|EXT\.|INT\/EXT)(?=$|[\s.:,])/
const ROMAN = /^[IVXLCDM]+\.?$/
const possible = (name: string) => name.length <= 40 && name.split(' ').length <= 5 && (name.match(/\p{L}/gu)?.length ?? 0) >= 2 && !ROMAN.test(name) && !HEADING.test(name)

/** More than any play has. */
const MOST_NAMES = 500

export const sourceLines = (raw: string) => raw.replace(/\r\n?/g, '\n').split('\n')

/** The names that look like speakers, each with how many speeches it begins, and whether the text looks like a script. */
export function findSpeakers(raw: string): { names: { name: string, count: number }[], script: boolean } {
  const all = sourceLines(raw).map(l => l.trim())
  const found = new Map<string, number>()
  const mixed = new Map<string, number>()
  let before = 0
  all.forEach((l, i) => {
    const m = BEFORE.exec(l)
    // Alone on its line, a name has something under it.
    const a = m ? null : ALONE.exec(l)
    const name = (m ?? a)?.[1]
    if (name && possible(name) && (m || (all[i + 1] ?? '') !== '')) {
      found.set(name, (found.get(name) ?? 0) + 1)
      if (m) before++
      return
    }
    const x = MIXED.exec(l)
    if (x && possible(x[1]!)) mixed.set(x[1]!, (mixed.get(x[1]!) ?? 0) + 1)
  })
  const twice = [...mixed].filter(([, n]) => n > 1)
  for (const [n, k] of twice) found.set(n, (found.get(n) ?? 0) + k)
  const names = [...found].slice(0, MOST_NAMES).map(([name, count]) => ({ name, count }))
  return { names, script: names.some(n => n.count > 1) || (before > 1 && names.length > 1) }
}

/** The ranges of `s` in round or square brackets, brackets included. */
function bracketed(s: string): [number, number][] {
  return [...s.matchAll(/\([^()]*\)|\[[^[\]]*\]/g)].map(m => [m.index, m.index + m[0].length])
}

/** A text's lines, read as a script if `script` is given. */
export function readLines(raw: string, script?: ScriptOptions): SourceLine[] {
  if (script?.fountain) return readFountain(raw)
  const names = new Set(script?.names ?? [])
  // Longest first: ANNA B before ANNA.
  const lengths = [...new Set([...names].map(n => n.length))].sort((a, b) => b - a)
  const out: SourceLine[] = []
  let gap = false
  /** Set by a name: who the lines from here on are spoken by. */
  let speaker: string | undefined
  let opens = false
  for (const whole of sourceLines(raw)) {
    let text = whole.trim()
    if (!text) {
      gap = out.length > 0
      continue
    }
    const lead = /^[^\S\n]*/.exec(whole)![0].replace(/\t/g, '    ').length
    if (script) {
      const name = lengths.filter(n => names.has(text.slice(0, n))).map(n => text.slice(0, n)).find(n => AFTER.test(text.slice(n.length)))
      if (name !== undefined) {
        const m = new RegExp(`^${PAREN}[.:]?\\s*([\\s\\S]*)$`, 'u').exec(text.slice(name.length))!
        speaker = name
        opens = true
        gap = false
        // "ANNA (quietly): yes": the words in brackets go with what is said.
        text = [m[1], m[2]].filter(Boolean).join(' ')
        if (!text) continue
      }
      else if (HEADING.test(text)) {
        out.push({ type: 'stage', text, label: true, ...(SCENE_HEADING.test(text) ? { scene: true as const } : {}) })
        gap = false
        continue
      }
    }
    const stage = script?.stage ? bracketed(text) : []
    const spoken = stage.reduceRight((t, [a, b]) => t.slice(0, a) + t.slice(b), text)
    if (script?.stage && !/[\p{L}\p{N}]/u.test(spoken)) {
      out.push({ type: 'stage', text, label: false })
      gap = false
      continue
    }
    out.push({ type: 'line', text, lead, gap, stage, ...(speaker !== undefined ? { speaker } : {}), ...(opens ? { opens } : {}) })
    opens = false
    gap = false
  }
  return out
}
