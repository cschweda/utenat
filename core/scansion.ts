// Scansion: a suggested weak or strong mark for each syllable of a verse line, made at
// build time from a pronouncing dictionary (CMUdict) and the meter, and labelled
// approximate (docs/DESIGN.md, Reader). Framework-free.
//
// Each word gets its syllables from the dictionary, with the elisions of early modern
// verse ("th'", "o'er", "'tis", "lov'd") and the sounded "-èd". A word of two or more
// syllables keeps the dictionary's stress; one-syllable words are free. The line is then
// fitted to the best of iambic, iambic with an inverted first foot, or trochaic, and the
// free syllables take that meter's beat.

import type { Work } from './work.ts'

/** The spoken words of a printed line (not stage directions), as token indices: what marks align to. */
export function lineWords(work: Work, line: number): number[] {
  const l = work.file.lines[line]!
  const out: number[] = []
  for (let i = l[3]; i <= l[4]; i++) if (work.tokens.kind[i] === 'w' && !work.isStage(i)) out.push(i)
  return out
}

/** How marks are drawn: ˘ for a weak syllable, / for a strong one. */
export const showMarks = (m: string) => [...m].map(c => (c === 'S' ? '/' : '˘')).join('\u2009')

/** One syllable's mark: w weak, S strong. A word's marks are a string ("wS"); "" for no syllable (th'). */
export type Marks = string

export type Dict = Map<string, string[]> // word → phonemes, stress digits on vowels

/** Reads CMUdict's text format ("word  PH1 ON0 EMES", alternates "word(2)"). The first pronunciation wins. */
export function parseCmudict(text: string): Dict {
  const d: Dict = new Map()
  for (const line of text.split('\n')) {
    if (!line || line.startsWith(';;;')) continue
    const [w, ...rest] = line.split(' ')
    if (!w || w.includes('(') || d.has(w)) continue
    // A "#" starts a comment at the end of an entry.
    const end = rest.findIndex(p => p.startsWith('#'))
    d.set(w, (end >= 0 ? rest.slice(0, end) : rest).filter(Boolean))
  }
  return d
}

const FUNCTION = new Set('a an the and or but nor if as at by for from in into of off on onto to up upon with without than that this these those i me my mine thou thee thy thine you your yours he him his she her hers it its we us our they them their is am are was were be been being do does did have has had shall should will would may might must can could not no so too then thus o oh ah ay yea what which who whom whose where when why how there here all some such each own nay yet doth hath art dost wilt shalt’'.split(' '))

/** Syllable stresses from the dictionary for one spelling: '1' primary, '2' secondary, '0' none. */
function stressesOf(d: Dict, w: string): string | undefined {
  const ph = d.get(w)
  if (!ph) return undefined
  return ph.filter(p => /\d$/.test(p)).map(p => p.slice(-1)).join('')
}

/** A rough syllable count for a word not in the dictionary: groups of vowels, less a silent final e. */
function estimate(w: string): number {
  const groups = w.toLowerCase().replace(/[^a-z]/g, '').match(/[aeiouy]+/g)?.length ?? 1
  return Math.max(1, groups - (/[^aeiou]e$/.test(w) && groups > 1 ? 1 : 0))
}

/**
 * The stresses of one word as printed ('1', '2', '0' per syllable; '?' when only estimated;
 * '' for an elided word with no syllable of its own).
 */
export function wordStresses(d: Dict, printed: string): string {
  const raw = printed.toLowerCase().replace(/[‘’`]/g, '\'')
  if (/^(th|i|o|t|w|h)'$/.test(raw) || /^'s$/.test(raw)) return '' // th', i', o': no syllable of its own
  if (/^'(tis|twas|twere|twill|twould|gainst|scape|em)$/.test(raw)) return '0'
  if (/^(o'er|e'er|ne'er|e'en|ta'en|ma'am|whe'er)$/.test(raw)) return '0'
  const accented = /èd$/.test(raw)
  let w = raw.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^'+|'+$/g, '')
  if (w.includes('-')) return w.split('-').filter(Boolean).map(p => wordStresses(d, p)).join('')
  let s = stressesOf(d, w)
  if (s === undefined && /'d$/.test(w)) s = stressesOf(d, `${w.slice(0, -2)}ed`) ?? stressesOf(d, `${w.slice(0, -2)}d`)
  if (s === undefined && /'st$/.test(w)) s = stressesOf(d, w.slice(0, -3))
  if (s === undefined && /'s$/.test(w)) s = stressesOf(d, w.slice(0, -2))
  if (s === undefined) w = w.replace(/'/g, '')
  if (s === undefined) s = stressesOf(d, w)
  if (s === undefined) {
    const n = estimate(w)
    s = n === 1 ? '?' : `1${'0'.repeat(n - 1)}`.replace(/1/, '?')
  }
  // "-èd" is sounded: one more, weak syllable than the dictionary's silent "-ed".
  if (accented) s += '0'
  return s
}

type Pattern = (i: number, n: number) => 'w' | 'S'
const iambic: Pattern = i => (i % 2 ? 'S' : 'w')
const inverted: Pattern = i => (i === 0 ? 'S' : i === 1 ? 'w' : i % 2 ? 'S' : 'w')
const trochaic: Pattern = i => (i % 2 ? 'w' : 'S')

/** The marks for a line, one string per word, fitted to the best meter. */
export function scanLine(d: Dict, words: readonly string[]): Marks[] {
  const per = words.map(w => wordStresses(d, w))
  const syl: { s: string, fn: boolean, mono: boolean }[] = []
  per.forEach((s, k) => {
    for (const c of s) syl.push({ s: c, fn: FUNCTION.has(words[k]!.toLowerCase().replace(/[‘’']/g, '\'')), mono: s.length === 1 })
  })
  const n = syl.length
  const cost = (pat: Pattern) => syl.reduce((sum, x, i) => {
    const want = pat(i, n)
    if (!x.mono && x.s === '1' && want === 'w') return sum + 2
    if (!x.mono && x.s === '0' && want === 'S') return sum + 1
    if (x.mono && x.fn && want === 'S') return sum + 0.4
    if (x.mono && !x.fn && x.s !== '?' && want === 'w') return sum + 0.2
    return sum
  }, 0)
  const pats: Pattern[] = [iambic, inverted, trochaic]
  const best = pats.reduce((a, b) => (cost(b) < cost(a) ? b : a))
  let i = 0
  return per.map(s => [...s].map((c) => {
    const want = best(i++, n)
    if (s.length > 1 && c === '1') return 'S'
    if (s.length > 1 && c === '0') return 'w'
    return want
  }).join(''))
}

/** A line's marks as one string, words separated by "." ("w.S.w.Sw"); an elided word is "-". */
export const packMarks = (marks: readonly Marks[]) => marks.map(m => m || '-').join('.')
export const unpackMarks = (s: string): Marks[] => s.split('.').map(m => (m === '-' ? '' : m))
