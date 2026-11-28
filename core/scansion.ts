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
  // "-ed" is silent unless it follows t or d ("untrimmed", but "wanted"); so is "-es" after most letters.
  w = w.toLowerCase().replace(/[^a-z]/g, '').replace(/([^aeioutd])ed$/, '$1d').replace(/([^aeioucsxzgh])es$/, '$1s')
  const groups = w.match(/[aeiouy]+/g)?.length ?? 1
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

/**
 * Other lengths a word is commonly said at in early modern verse, besides the dictionary's:
 * "our", "fire", "heaven", "spirit" and "being" as one syllable, "every" as two, and "-ious",
 * "-ience" and the like run together. Only these are tried, so a line is never made to fit
 * by dropping a syllable anyone would sound.
 */
export function variants(printed: string, s: string): string[] {
  const w = printed.toLowerCase().replace(/[‘’`]/g, '\'')
  if (s.length === 2 && /^(our|ours|hours?|fires?|fired|desire|power|powers|flowers?|towers?|bowers?|showers?|tire|ire|lyre|choir|squire|heavens?|heav'n|heaven's|seven|eleven|even|evil|devils?|spirits?|either|neither|whether|being|doing|going|seeing|dying|lying|flying|having|given|driven|riven|stolen|fallen|prayers?|lower|higher|nearer|poet|poem|quiet|cruel|jewels?|dial|trial|lion|riot|iron|ruin|violet|over|ever|never)$/.test(w)) return [s, '?']
  if (/^(desires?|desired|entire|retire|inspire|aspire|acquire|require|attire|admire)$/.test(w) && s.length === 3) return [s, '01']
  if (s.length >= 3) {
    const cut = (i: number) => s.slice(0, i) + s.slice(i + 1)
    // every, several, flattering, temperate, memory, natural: the light middle syllable.
    if (/(every|several|different|general|temperate|reverence|sovereign|interest|flattering|wandering|suffering|offering|whispering|glittering|slumbering|memory|victory|history|mystery|misery|enemy|enemies|natural|capital|marvelous|dangerous|prosperous|amorous|murderous|perilous|poisonous|ignorant|innocent|ministers?|unnatural|majesty|medicine|prisoner|prisoners|traveler|heavenly)$/.test(w)) {
      const i = s.lastIndexOf('0', s.length - 2)
      if (i > 0) return [s, cut(i)]
    }
    // -ious, -ience, -ient, -ion(s) after a vowel sound, -ual, -uous, -ier, -iest: two syllables said as one.
    if (/(ious|eous|uous|ience|iences|ient|iance|iant|ual|ually|ial|ier|iest|ius|ium|ia|io|ian|ians|iage)('s)?$/.test(w) && s.endsWith('00')) return [s, s.slice(0, -1)]
  }
  return [s]
}

/** The marks for a line, one string per word, fitted to the best meter. */
export function scanLine(d: Dict, words: readonly string[]): Marks[] {
  const base = words.map(w => wordStresses(d, w))
  const fn = words.map(w => FUNCTION.has(w.toLowerCase().replace(/[‘’']/g, '\'')))
  let choices: { per: string[], cost: number }[] = [{ per: [], cost: 0 }]
  base.forEach((s, k) => {
    const v = variants(words[k]!, s)
    // At most 64 readings of a line are tried.
    const use = choices.length * v.length > 64 ? v.slice(0, 1) : v
    choices = choices.flatMap(c => use.map((x, i) => ({ per: [...c.per, x], cost: c.cost + (i ? 0.3 : 0) })))
  })
  const pats: Pattern[] = [iambic, inverted, trochaic]
  let best: { per: string[], pat: Pattern, cost: number } | undefined
  for (const c of choices) {
    const n = c.per.reduce((m, s) => m + s.length, 0)
    for (const pat of pats) {
      let cost = c.cost + (pat === inverted ? 0.5 : 0)
      // A beat the line cannot fill, and forms English verse hardly uses: a trochaic line of
      // five beats or more, an iambic line of six. Possible, but only with no better reading.
      if (pat === trochaic) cost += n >= 9 ? 2.5 : 0
      else if (n === 12 && !lastWeak(c.per)) cost += 0.6
      let i = 0
      c.per.forEach((s, k) => {
        for (let j = 0; j < s.length; j++) {
          const want = pat(i++, n)
          const x = s[j]
          const mono = s.length === 1
          if (!mono && x === '1' && want === 'w') cost += 2
          else if (!mono && x === '0' && want === 'S') cost += promotable(s, j) ? 0.3 : 1
          else if (mono && fn[k] && want === 'S') cost += 0.4
          else if (mono && !fn[k] && x !== '?' && want === 'w') cost += 0.4
        }
      })
      if (!best || cost < best.cost - 1e-9) best = { per: c.per, pat, cost }
    }
  }
  const { per, pat } = best!
  const n = per.reduce((m, s) => m + s.length, 0)
  let i = 0
  return per.map(s => [...s].map((c, j) => {
    const want = pat(i++, n)
    if (s.length > 1 && c === '1') return 'S'
    if (s.length > 1 && c === '0') return promotable(s, j) ? want : 'w'
    return want
  }).join(''))
}

/** A light syllable two away from its word's stress can carry a beat ("consequence", "harbinger"). */
const promotable = (s: string, j: number) => s.length >= 3 && s[j - 1] !== '1' && s[j + 1] !== '1'
const lastWeak = (per: readonly string[]) => {
  const s = [...per].reverse().find(Boolean) ?? ''
  return s.length > 1 && s.endsWith('0')
}

/** A line's marks as one string, words separated by "." ("w.S.w.Sw"); an elided word is "-". */
export const packMarks = (marks: readonly Marks[]) => marks.map(m => m || '-').join('.')
export const unpackMarks = (s: string): Marks[] => s.split('.').map(m => (m === '-' ? '' : m))
