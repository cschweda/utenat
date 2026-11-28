// What Say it reads, and how: a range split into one chunk per verse line or prose
// sentence (the drill units), with stage directions left out and elisions respelled
// for the voice. The screen never sees the respelled text. Framework-free.

import type { Work } from './work.ts'

export interface Chunk {
  /** The text as printed. */
  text: string
  /** The text as sent to the voice, respelled. */
  say: string
  /** Indices into file.lines that this chunk covers, for highlighting. */
  lines: number[]
  /** The speaker index of the speech this chunk is in, or -1. Say it switches voice when it changes. */
  speaker: number
  from: number
  to: number
}

export interface PronunciationSettings {
  pronunciation: readonly (readonly [string, string])[]
  sayAccentedEd: boolean
}

const apostrophes = /['’]/g
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Builds the respelling function once from the table. */
export function respeller(s: PronunciationSettings): (text: string) => string {
  // Longest forms first, so "o’er" wins over "o’". A form matches as a whole word,
  // whichever apostrophe the text uses.
  const rules = [...s.pronunciation]
    .sort((a, b) => b[0].length - a[0].length)
    .map(([form, said]) => {
      const pattern = escape(form).replace(apostrophes, '[\'’]')
      return [new RegExp(`(?<![\\p{L}'’])${pattern}(?![\\p{L}'’])`, 'giu'), said] as const
    })
  return (text) => {
    let out = text
    for (const [re, said] of rules) out = out.replace(re, said)
    if (s.sayAccentedEd) out = out.replace(/(\p{L})èd\b/gu, '$1-ed')
    return out
  }
}

/**
 * The chunks Say it reads for tokens from..to: every drill unit that overlaps the
 * range, in order. Units never include stage directions or the dumb show, so neither
 * is read aloud.
 */
export function chunks(work: Work, from: number, to: number, respell: (t: string) => string): Chunk[] {
  const out: Chunk[] = []
  for (const [a, b] of work.file.units) {
    if (b < from || a > to) continue
    const text = work.text(a, b)
    const lines: number[] = []
    for (let i = work.lineAt(a); i >= 0 && i < work.file.lines.length && work.file.lines[i]![3] <= b; i++) lines.push(i)
    const sp = work.speechAt(a)
    out.push({ text, say: respell(text), lines, speaker: sp >= 0 ? work.file.speeches[sp]![0] : -1, from: a, to: b })
  }
  return out
}
