// Rehearse (scene mode): you take a part, the others' lines are given, and it stops at
// yours. Which lines are yours, the steps of each kind of run, how long a line takes, and
// who speaks in which voice. Framework-free and pure.

import { drillItems } from './drill.ts'
import type { DrillItem, DrillState } from './drill.ts'
import type { Work } from './work.ts'

export interface Part { key: string, label: string, speeches: number, words: number }

/** The people a speaker entry stands for: Folger names each ("#A #B" for both); your own scripts give one name. */
const people = (key: string) => (key.startsWith('#') ? key.split(/\s+/).map(k => k.slice(1)) : key ? [key] : [])

/** The parts in tokens from..to, in the order they first speak. One who speaks only with others is not listed. */
export function parts(work: Work, from: number, to: number): Part[] {
  const out = new Map<string, Part>()
  for (const [s, a, b] of work.file.speeches) {
    if (b < from || a > to) continue
    const [key, label] = work.file.speakers[s]!
    const who = people(key)
    if (who.length !== 1 || !label) continue
    const p = out.get(who[0]!) ?? { key: who[0]!, label, speeches: 0, words: 0 }
    p.speeches++
    for (let i = a; i <= b; i++) if (work.tokens.kind[i] === 'w' && !work.isStage(i)) p.words++
    out.set(p.key, p)
  }
  return [...out.values()]
}

/** Whether a speaker entry is this part, alone or with others ("ALL"). */
export const isPart = (work: Work, speaker: number, key: string) => people(work.file.speakers[speaker]?.[0] ?? '').includes(key)

/** The drill units of tokens from..to, counted where they are the part's. */
export function rehearsalItems(work: Work, from: number, to: number, key: string): DrillItem[] {
  return drillItems(work, from, to, undefined).map((it) => {
    const sp = work.speechAt(it.from)
    return { ...it, counted: it.words.length > 0 && sp >= 0 && isPart(work, work.file.speeches[sp]![0], key) }
  })
}

/** full: everything in order. cue: only the words just before each of your speeches. mine: only yours. */
export type Run = 'full' | 'cue' | 'mine'
export type Step =
  /** Someone else's line; only its words from `start` on, in a cue-only run. */
  | { type: 'cue', item: number, speaker: number, start?: number }
  /** Your speech: the units of one turn to speak. */
  | { type: 'mine', items: number[], words: number }

export function steps(work: Work, items: readonly DrillItem[], run: Run, cueWords: number): Step[] {
  const all: Step[] = []
  let speech = -1
  items.forEach((it, k) => {
    if (!it.words.length) return
    const s = work.speechAt(it.from)
    const last = all.at(-1)
    if (!it.counted) all.push({ type: 'cue', item: k, speaker: s >= 0 ? work.file.speeches[s]![0] : -1 })
    else if (last?.type === 'mine' && speech === s) {
      last.items.push(k)
      last.words += it.words.length
    }
    else all.push({ type: 'mine', items: [k], words: it.words.length })
    speech = s
  })
  if (run === 'full') return all
  if (run === 'mine') return all.filter(x => x.type === 'mine')
  return all.flatMap((x, i): Step[] => {
    if (x.type === 'mine') return [x]
    if (all[i + 1]?.type !== 'mine') return []
    // The last words of the line; the whole of a short one, with the line before it left out.
    const w = items[x.item]!.words
    return [w.length > cueWords ? { ...x, start: w[w.length - cueWords]! } : x]
  })
}

/** What a cue step says: the whole unit, or its last words. */
export function cueText(work: Work, items: readonly DrillItem[], s: Step & { type: 'cue' }): string {
  const it = items[s.item]!
  return work.text(s.start ?? it.from, it.to)
}

/**
 * How the text is drawn at a step, as a drill: what is before it is shown, your lines from
 * it on are hidden but for the words `revealed` by Line!.
 */
export function viewAt(items: DrillItem[], step: Step | undefined, revealed: number): DrillState {
  const base = { items, prompted: false, results: {} }
  if (!step) return { ...base, current: items.length, phase: 'done', revealed: 0 }
  if (step.type === 'cue') return { ...base, current: step.item, phase: 'checking', revealed: 0 }
  let left = revealed
  for (const k of step.items) {
    const n = items[k]!.words.length
    if (left < n || k === step.items.at(-1)) return { ...base, current: k, phase: 'saying', revealed: Math.min(left, n) }
    left -= n
  }
  return { ...base, current: step.items[0]!, phase: 'saying', revealed: 0 }
}

/** How long a speech is given before the scene goes on by itself. */
export function gapMs(words: number, s: { wordsPerMinute: number, extraMs: number }, pace: number): number {
  return Math.round(s.extraMs + (words * 60_000) / (s.wordsPerMinute * pace))
}

export interface CastVoice { voiceId: string, pitch: number, rate: number }
/**
 * A voice for each of `n` speakers, in order: each voice as it is, then again higher or
 * lower and a little faster or slower, so that each stays different from the rest.
 */
export function castVoices(voiceIds: readonly string[], n: number): CastVoice[] {
  if (!voiceIds.length) return []
  const turns = [[1, 1], [0.75, 0.95], [1.3, 1.05], [0.6, 1.08], [1.55, 0.92]] as const
  return Array.from({ length: n }, (_, i) => {
    const [pitch, rate] = turns[Math.floor(i / voiceIds.length) % turns.length]!
    return { voiceId: voiceIds[i % voiceIds.length]!, pitch, rate }
  })
}
