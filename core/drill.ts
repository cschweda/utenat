// The drills: which units a passage holds, the two-state loop each unit goes through
// (docs/UI.md, Drill screens), and what each word shows in Hide and Recite.
// Framework-free and pure: every action returns a new state.

import type { Result } from './scheduler.ts'
import { unitKey } from './ranges.ts'
import type { Work } from './work.ts'

export type DrillMode = 'hide' | 'recite' | 'review' | 'build'
export type HideLevel = 1 | 2 | 3

export interface DrillItem {
  /** Index into file.units. */
  unit: number
  from: number
  to: number
  key: string
  /** Counted: the passage's own speaker, and (in Review) due. Others are cues, shown and skipped. */
  counted: boolean
  /** Indices of the words (not punctuation, not stage directions, not blanks) in the unit, in order. */
  words: number[]
}

/**
 * The units of a passage, in order. A unit counts when it is spoken by `speaker` (a
 * speaker index; undefined counts every speaker) and `isDue` allows it.
 */
export function drillItems(work: Work, from: number, to: number, speaker: number | undefined, isDue: (key: string) => boolean = () => true): DrillItem[] {
  const gaps = new Set(work.file.marks.filter(m => m[0] === 'gap').map(m => m[1]))
  const items: DrillItem[] = []
  work.file.units.forEach(([a, b], u) => {
    if (b < from || a > to) return
    const sp = work.speechAt(a)
    const own = speaker === undefined || (sp >= 0 && work.file.speeches[sp]![0] === speaker)
    const words: number[] = []
    for (let i = a; i <= b; i++) {
      if (work.tokens.kind[i] === 'w' && !work.isStage(i) && !gaps.has(i)) words.push(i)
    }
    const key = unitKey(work, u)
    items.push({ unit: u, from: a, to: b, key, counted: own && words.length > 0 && isDue(key), words })
  })
  return items
}

/** The speaker index with the most words in tokens from..to: the part being learned. */
export function mainSpeaker(work: Work, from: number, to: number): number | undefined {
  const count = new Map<number, number>()
  for (let i = from; i <= to; i++) {
    if (work.tokens.kind[i] !== 'w' || work.isStage(i)) continue
    const sp = work.speechAt(i)
    if (sp < 0) continue
    const who = work.file.speeches[sp]![0]
    count.set(who, (count.get(who) ?? 0) + 1)
  }
  let best: number | undefined
  let most = 0
  for (const [who, n] of count) {
    if (n > most) [best, most] = [who, n]
  }
  return best
}

export type Phase = 'saying' | 'checking' | 'done'

export interface DrillState {
  items: DrillItem[]
  /** Index into items of the unit being said, or items.length when the drill is over. */
  current: number
  phase: Phase
  /** Words of the current unit shown by "Line!". */
  revealed: number
  /** The current unit needed a prompt. */
  prompted: boolean
  /** Result per item index, for the units already done. */
  results: Record<number, Result>
}

const nextCounted = (items: DrillItem[], after: number) => {
  for (let k = after + 1; k < items.length; k++) if (items[k]!.counted) return k
  return items.length
}

export function startDrill(items: DrillItem[]): DrillState {
  const current = nextCounted(items, -1)
  return { items, current, phase: current < items.length ? 'saying' : 'done', revealed: 0, prompted: false, results: {} }
}

/** "Line!": the next `n` words of the current unit, never past its end. Counts as a prompt. */
export function promptLine(s: DrillState, n: number): DrillState {
  const item = s.items[s.current]
  if (s.phase !== 'saying' || !item) return s
  const revealed = Math.min(item.words.length, s.revealed + n)
  return { ...s, revealed, prompted: true }
}

/** "Check": show the whole unit, to compare with what was said. */
export function check(s: DrillState): DrillState {
  return s.phase === 'saying' ? { ...s, phase: 'checking' } : s
}

function advance(s: DrillState, result: Result): { state: DrillState, item: DrillItem, result: Result } {
  const item = s.items[s.current]!
  const current = nextCounted(s.items, s.current)
  return {
    state: { ...s, current, phase: current < s.items.length ? 'saying' : 'done', revealed: 0, prompted: false, results: { ...s.results, [s.current]: result } },
    item,
    result,
  }
}

/** "Next" (after Check): said without help, unless a prompt was used. */
export function next(s: DrillState): { state: DrillState, item: DrillItem, result: Result } | undefined {
  if (s.phase !== 'checking' || !s.items[s.current]) return undefined
  return advance(s, s.prompted ? 'prompted' : 'clean')
}

/** "Missed": in either state, mark the unit missed and go on. */
export function missed(s: DrillState): { state: DrillState, item: DrillItem, result: Result } | undefined {
  if (s.phase === 'done' || !s.items[s.current]) return undefined
  return advance(s, 'missed')
}

/** Space: Check while saying, Next while checking. */
export function space(s: DrillState): { state: DrillState, item?: DrillItem, result?: Result } {
  if (s.phase === 'saying') return { state: check(s) }
  return next(s) ?? { state: s }
}

/** How one token appears on a drill screen. */
export type View =
  | { show: 'text' }
  /** Text in the secondary color: cues, context, and units already done. */
  | { show: 'muted' }
  /** A hidden word: an empty box this many characters wide, withheld from screen readers. */
  | { show: 'hidden', width: number }
  /** Hide level 2: the first letter, then a box for the rest. */
  | { show: 'initial', letter: string, width: number }
  /** Nothing at all: punctuation of a hidden unit in Recite or Hide level 3, or a space between hidden words. */
  | { show: 'none' }

/**
 * What token i shows. `item` is the index of the drill item holding it (or -1 for a
 * token outside every unit, such as a stage direction).
 */
export function tokenView(work: Work, s: DrillState, mode: DrillMode, level: HideLevel, item: number, i: number): View {
  const kind = work.tokens.kind[i]
  const text = work.tokens.text[i]!
  if (item < 0 || work.isStage(i)) return { show: 'muted' }
  const it = s.items[item]!
  if (!it.counted) return { show: 'muted' }
  if (item < s.current || s.phase === 'done') return { show: 'muted' }
  if (item === s.current && s.phase === 'checking') return { show: 'text' }

  // A counted unit not yet checked: the current one, or one still to come.
  const ordinal = it.words.indexOf(i) // -1 for punctuation and spaces
  const shownByPrompt = item === s.current && (ordinal >= 0 ? ordinal < s.revealed : precedesRevealed(it, i, s.revealed))
  if (shownByPrompt) return { show: 'text' }

  const hideAll = mode !== 'hide' || level === 3
  if (kind === 'p') return hideAll ? { show: 'none' } : { show: 'text' }
  if (kind === 's') return hideAll ? { show: 'none' } : { show: 'text' }
  if (ordinal < 0) return { show: 'muted' } // an editorial blank
  if (hideAll) return { show: 'hidden', width: text.length }
  if (level === 1) return (ordinal + 1) % 3 === 0 ? { show: 'hidden', width: text.length } : { show: 'text' }
  // The first letter, with any leading apostrophe kept ("’tis" → "’t"), and a box for the rest.
  const lead = /^[’'‘]*\p{L}/u.exec(text)?.[0] ?? text[0]!
  return { show: 'initial', letter: lead, width: Math.max(1, text.length - lead.length) }
}

/** True for punctuation or a space that comes before the first word not yet revealed. */
function precedesRevealed(it: DrillItem, i: number, revealed: number): boolean {
  if (revealed === 0) return false
  const nextHidden = it.words[revealed]
  return nextHidden === undefined ? true : i < nextHidden
}
