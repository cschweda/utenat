// Editing one of your own texts. Every word that stays keeps its id, so what was made
// from it (passages, notes, progress, recordings) stays with it; every new word gets an
// id never used before. What an edit would change or lose is worked out before it is
// saved, to be shown. Framework-free and pure.

import { unitKey } from './ranges.ts'
import type { TokenKind } from './schema.ts'
import type { Work } from './work.ts'

/** The most comparisons one stretch of changed words may take; past it, its words count as new. */
const MOST = 4_000_000

/** For each new token, the old token it is, or -1. Each old token is used once, in order. */
export function matchTokens(oldKeys: readonly string[], newKeys: readonly string[]): Int32Array {
  const out = new Int32Array(newKeys.length).fill(-1)
  const match = (a0: number, a1: number, b0: number, b1: number) => {
    while (a0 < a1 && b0 < b1 && oldKeys[a0] === newKeys[b0]) out[b0++] = a0++
    while (a0 < a1 && b0 < b1 && oldKeys[a1 - 1] === newKeys[b1 - 1]) out[--b1] = --a1
    const n = a1 - a0
    const m = b1 - b0
    if (!n || !m) return
    if (n * m <= MOST) {
      // The longest sequence the two have in common.
      const w = m + 1
      const t = new Int32Array((n + 1) * w)
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = oldKeys[a0 + i] === newKeys[b0 + j] ? t[(i + 1) * w + j + 1]! + 1 : Math.max(t[(i + 1) * w + j]!, t[i * w + j + 1]!)
      for (let i = 0, j = 0; i < n && j < m;) {
        if (oldKeys[a0 + i] === newKeys[b0 + j]) out[b0 + j++] = a0 + i++
        else if (t[(i + 1) * w + j]! >= t[i * w + j + 1]!) i++
        else j++
      }
      return
    }
    // Long stretches: hold on to the runs of three words found once on both sides, in order.
    const runs = (keys: readonly string[], from: number, to: number) => {
      const at = new Map<string, number>()
      for (let i = from; i + 4 < to; i++) {
        const k = keys.slice(i, i + 5).join('\n')
        at.set(k, at.has(k) ? -1 : i)
      }
      return at
    }
    const A = runs(oldKeys, a0, a1)
    const pairs = [...runs(newKeys, b0, b1)].flatMap(([k, j]) => (j >= 0 && (A.get(k) ?? -1) >= 0 ? [[A.get(k)!, j] as const] : []))
    // The longest set of them that rises on both sides.
    const tails: number[] = []
    const prev = new Int32Array(pairs.length).fill(-1)
    pairs.forEach(([a], k) => {
      let lo = 0
      let hi = tails.length
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (pairs[tails[mid]!]![0] < a) lo = mid + 1
        else hi = mid
      }
      prev[k] = lo ? tails[lo - 1]! : -1
      tails[lo] = k
    })
    const chain: (readonly [number, number])[] = []
    for (let k = tails.at(-1) ?? -1; k >= 0; k = prev[k]!) chain.unshift(pairs[k]!)
    if (!chain.length) return
    let a = a0
    let b = b0
    for (const [x, y] of chain) {
      match(a, x, b, y)
      out[y] = x
      a = x + 1
      b = y + 1
    }
    match(a, a1, b, b1)
  }
  match(0, oldKeys.length, 0, newKeys.length)
  return out
}

const num = (id: string) => Number(id.slice(1))
/** The first id number never used in this text. */
export const freshFrom = (work: Work, next = 0) => Math.max(next, ...[work.tokens.id.reduce((n, id) => Math.max(n, num(id)), 0) + 10])

/** Ids for an edited text: `ids` for core/import.ts, and, after it has run, the next number never used. */
export function keepIds(old: Work, next?: number): { ids: (kind: readonly TokenKind[], text: readonly string[]) => number[], next: () => number } {
  let n = freshFrom(old, next)
  return {
    ids: (kind, text) => {
      const k = (kinds: readonly string[], t: readonly string[]) => t.map((x, i) => `${kinds[i]}${x}`)
      const from = matchTokens(k(old.tokens.kind, old.tokens.text), k(kind, text))
      // A mark changed for another in its place ("." for "!") is still that mark.
      for (let j = 0; j < from.length; j++) {
        if (from[j]! >= 0 || kind[j] !== 'p') continue
        const before = j ? from[j - 1]! : -1
        if (j && before < 0) continue
        const i = before + 1
        const after = j + 1 < from.length ? from[j + 1]! : old.tokens.id.length
        if (old.tokens.kind[i] === 'p' && after === i + 1) from[j] = i
      }
      return [...from].map((i) => {
        if (i >= 0) return num(old.tokens.id[i]!)
        n += 10
        return n - 10
      })
    },
    next: () => n,
  }
}

interface Range { from: string, to: string }
export interface Saved {
  passages: readonly (Range & { id: string, title: string, speaker?: number })[]
  beats: readonly (Range & { id: string, passageId: string })[]
  notes: readonly (Range & { id: string })[]
  confusions: readonly (Range & { id: string })[]
  recordings: readonly (Range & { id: string, passageId: string })[]
  reviews: readonly { unitKey: string }[]
  scansion: readonly { key: string }[]
}
export interface EditPlan {
  /** Where a passage, note, beat, or question now begins and ends. */
  moved: Record<'passages' | 'beats' | 'notes' | 'confusions', { id: string, from: string, to: string, whole: boolean }[]>
  /** Their rows to delete: none of their words is left, or, for a recording, not all of them are. */
  lost: Record<'passages' | 'beats' | 'notes' | 'confusions' | 'recordings', string[]>
  /** The part each passage is learned as, by its number in the edited text. */
  parts: { id: string, speaker: number | undefined }[]
  /** Drill units: the key each has now. */
  rekeyed: { from: string, to: string }[]
  reset: string[]
  scansionLost: string[]
}

/** The words of a range, by id: what makes it what it is. Punctuation and spaces do not count. */
const words = (w: Work, a: number, b: number) => {
  const out: string[] = []
  for (let i = a; i <= b; i++) if (w.tokens.kind[i] === 'w') out.push(w.tokens.id[i]!)
  return out
}

export function planEdit(old: Work, now: Work, saved: Saved): EditPlan {
  const plan: EditPlan = {
    moved: { passages: [], beats: [], notes: [], confusions: [] },
    lost: { passages: [], beats: [], notes: [], confusions: [], recordings: [] },
    parts: [], rekeyed: [], reset: [], scansionLost: [],
  }
  const place = (r: Range): { from: string, to: string, whole: boolean } | undefined => {
    let a = old.indexOf(r.from)
    let b = old.indexOf(r.to)
    if (a === undefined || b === undefined) return undefined
    if (a > b) [a, b] = [b, a]
    const left: number[] = []
    for (let i = a; i <= b; i++) {
      const j = old.tokens.kind[i] === 's' ? undefined : now.indexOf(old.tokens.id[i]!)
      if (j !== undefined) left.push(j)
    }
    if (!left.some(j => now.tokens.kind[j] === 'w')) return undefined
    const from = Math.min(...[left[0]!])
    const to = left.at(-1)!
    return { from: now.tokens.id[from]!, to: now.tokens.id[to]!, whole: words(old, a, b).join() === words(now, from, to).join() }
  }
  for (const table of ['passages', 'notes', 'confusions'] as const) {
    for (const r of saved[table]) {
      const p = place(r)
      if (p) plan.moved[table].push({ id: r.id, ...p })
      else plan.lost[table].push(r.id)
    }
  }
  const gone = new Set(plan.lost.passages)
  for (const p of saved.passages) {
    if (p.speaker === undefined || gone.has(p.id)) continue
    // Speakers are numbered as they come; the part is the one with the same name.
    const label = old.file.speakers[p.speaker]?.[1]
    const k = now.file.speakers.findIndex(x => x[1] === label)
    plan.parts.push({ id: p.id, speaker: k >= 0 ? k : undefined })
  }
  const starts = new Set<string>()
  for (const b of saved.beats) {
    const a = old.indexOf(b.from)
    const p = plan.moved.passages.find(x => x.id === b.passageId)
    const end = p ? now.indexOf(p.to)! : -1
    // A beat begins at a line; its first word that is left, if it is still in the passage.
    let at: string | undefined
    for (let i = a ?? Infinity; p && i < old.tokens.id.length && at === undefined; i++) {
      const j = old.tokens.kind[i] === 'w' ? now.indexOf(old.tokens.id[i]!) : undefined
      if (j !== undefined) at = j <= end && j >= now.indexOf(p.from)! ? old.tokens.id[i]! : ''
    }
    const key = `${b.passageId}|${at}`
    if (!at || starts.has(key)) plan.lost.beats.push(b.id)
    else {
      starts.add(key)
      plan.moved.beats.push({ id: b.id, from: at, to: at, whole: true })
    }
  }
  const unitNow = new Map(now.file.units.map(([a, b], u) => [words(now, a, b).join(), unitKey(now, u)]))
  const oldUnits = new Map(old.file.units.map(([a, b], u) => [unitKey(old, u), words(old, a, b).join()]))
  for (const r of saved.reviews) {
    const to = unitNow.get(oldUnits.get(r.unitKey) ?? ' ')
    if (!to) plan.reset.push(r.unitKey)
    else if (to !== r.unitKey) plan.rekeyed.push({ from: r.unitKey, to })
  }
  // A clip is of its unit's words, and is found by the unit's first token.
  const firsts = new Map(now.file.units.map(([a, b]) => [now.tokens.id[a]!, words(now, a, b).join()]))
  for (const r of saved.recordings) {
    const a = old.indexOf(r.from)
    const b = old.indexOf(r.to)
    const same = a !== undefined && b !== undefined && firsts.get(r.from) === words(old, a, b).join()
    if (!same || gone.has(r.passageId)) plan.lost.recordings.push(r.id)
  }
  const lineWords = (w: Work, id: string) => {
    const i = w.indexOf(id)
    const l = i === undefined ? undefined : w.file.lines[w.lineAt(i)]
    return l && words(w, l[3], l[4]).join()
  }
  for (const s of saved.scansion) {
    const id = s.key.slice(s.key.lastIndexOf('|') + 1)
    if (!lineWords(now, id) || lineWords(now, id) !== lineWords(old, id)) plan.scansionLost.push(s.key)
  }
  return plan
}
