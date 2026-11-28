import { mainSpeaker } from '../../core/drill.ts'
import { snapToUnits, toStored, unitKey } from '../../core/ranges.ts'
import { resolve } from '../../core/ranges.ts'
import { isMemorized } from '../../core/scheduler.ts'
import { unitsWithin } from '../../core/work.ts'
import type { Work } from '../../core/work.ts'
import utenat from '~~/utenat.config'
import type { PassageRow } from '~/storage/db'
import { passagesFor, reviewsByUnit, savePassage, troubleByUnit } from '~/storage/repo'

/** A short title from a passage's first words: "If it were done when ’tis done…". */
export function passageTitle(work: Work, from: number, to: number): string {
  const words = work.text(from, to).split(/\s+/)
  return words.length > 6 ? `${words.slice(0, 6).join(' ')}…` : words.join(' ')
}

/** "1.7.1–28", or "1.7.1–1.8.4" across scenes. */
export function passageSpan(work: Work, from: number, to: number): string {
  const a = work.file.lines[work.lineAt(from)]?.[0] ?? ''
  const b = work.file.lines[work.lineAt(to)]?.[0] ?? ''
  if (!a || !b || a === b) return a
  const pa = a.split('.')
  const pb = b.split('.')
  return pa.slice(0, -1).join('.') === pb.slice(0, -1).join('.') ? `${a}–${pb.at(-1)}` : `${a}–${b}`
}

/** Turns tokens from..to (widened to whole lines) into a saved passage. */
export async function learnRange(work: Work, from: number, to: number): Promise<PassageRow> {
  const [a, b] = snapToUnits(work, [from, to])
  return savePassage(useDb(), toStored(work, a, b), passageTitle(work, a, b), mainSpeaker(work, a, b))
}

export interface PassageSummary {
  row: PassageRow
  span: string
  memorized: boolean
  found: boolean
}

/** The saved passages of a work, with their spans and whether each is memorized. */
export async function passageSummaries(work: Work): Promise<PassageSummary[]> {
  const db = useDb()
  const [rows, reviews] = await Promise.all([passagesFor(db, work.file.work.id), reviewsByUnit(db, work.file.work.id)])
  return rows.map((row) => {
    const r = resolve(work, { workId: row.workId, from: row.from, to: row.to, sourceVersion: row.sourceVersion })
    if (!r.ok) return { row, span: '', memorized: false, found: false }
    const [from, to] = r.range
    const keys = unitsWithin(work, from, to).map(u => unitKey(work, u))
    const memorized = isMemorized(keys.map(k => reviews.get(k)), utenat.drills)
    return { row, span: passageSpan(work, from, to), memorized, found: true }
  })
}

/** The trouble-spot step of each line of a work, from its units' recorded results. */
export async function troubleByLine(work: Work): Promise<Map<number, number>> {
  const steps = await troubleByUnit(useDb(), work.file.work.id)
  const out = new Map<number, number>()
  if (!steps.size) return out
  work.file.units.forEach((_u, k) => {
    const step = steps.get(unitKey(work, k))
    if (!step) return
    const [a, b] = work.file.units[k]!
    for (let i = work.lineAt(a); i >= 0 && i < work.file.lines.length && work.file.lines[i]![3] <= b; i++) {
      out.set(i, Math.max(out.get(i) ?? 0, step))
    }
  })
  return out
}
