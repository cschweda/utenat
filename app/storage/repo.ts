// Reads and writes for the app. Components call these, never Dexie directly, so the
// rules (one review state per unit, results recorded with it in one transaction,
// persistent storage asked for on the first save) hold everywhere.

import { fresh, isMemorized, review, today, troubleStep } from '../../core/scheduler.ts'
import type { Day, Result, ReviewState } from '../../core/scheduler.ts'
import type { StoredRange } from '../../core/ranges.ts'
import utenat from '../../utenat.config.ts'
import type { DrillMode, PassageRow, ResultRow, ReviewRow, UtenatDB } from './db.ts'

const settings = utenat.drills

/**
 * Asks the browser not to clear this site's data under storage pressure. Safari and
 * Chrome decide by engagement and Home Screen install; Firefox may ask the person.
 * Asked once, on the first save, rather than on load.
 */
export async function requestPersistence(): Promise<boolean | undefined> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return undefined
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}

let asked = false
async function firstSave() {
  if (asked) return
  asked = true
  await requestPersistence().catch(() => undefined)
}

const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`)

export async function savePassage(db: UtenatDB, range: StoredRange, title: string): Promise<PassageRow> {
  const row: PassageRow = { id: newId(), workId: range.workId, from: range.from, to: range.to, sourceVersion: range.sourceVersion, title, created: new Date().toISOString() }
  await db.passages.add(row)
  await firstSave()
  return row
}

export function passagesFor(db: UtenatDB, workId: string): Promise<PassageRow[]> {
  return db.passages.where('workId').equals(workId).sortBy('created')
}

/** Review state for each unit key; a unit never drilled is fresh and due today. */
export async function reviewStates(db: UtenatDB, workId: string, unitKeys: readonly string[], day: Day = today()): Promise<ReviewState[]> {
  const rows = await db.reviews.bulkGet(unitKeys.map(k => [workId, k] as [string, string]))
  return rows.map(r => (r ? { box: r.box, due: r.due, last: r.last } : fresh(day)))
}

/**
 * Records one drill unit's result and moves its review box, in one transaction, so
 * the history and the box can never disagree.
 */
export async function recordResult(
  db: UtenatDB,
  a: { workId: string, unitKey: string, passageId: string, mode: DrillMode, result: Result, sourceVersion: string, day?: Day },
): Promise<ReviewRow> {
  const day = a.day ?? today()
  const row = await db.transaction('rw', db.reviews, db.results, async () => {
    const prev = await db.reviews.get([a.workId, a.unitKey])
    const next = review(prev ?? fresh(day), a.result, day, settings)
    const updated: ReviewRow = { workId: a.workId, unitKey: a.unitKey, ...next, sourceVersion: a.sourceVersion }
    await db.reviews.put(updated)
    const result: ResultRow = { workId: a.workId, unitKey: a.unitKey, passageId: a.passageId, mode: a.mode, result: a.result, day, at: new Date().toISOString() }
    await db.results.add(result)
    return updated
  })
  await firstSave()
  return row
}

/** The trouble-spot step (0 to 5) for one unit, from its most recent results. */
export async function troubleFor(db: UtenatDB, workId: string, unitKey: string): Promise<number> {
  const rows = await db.results.where('[workId+unitKey]').equals([workId, unitKey]).sortBy('id')
  return troubleStep(rows.map(r => r.result), settings)
}

/** Whether every unit of a passage has reached the memorized box. */
export async function passageMemorized(db: UtenatDB, workId: string, unitKeys: readonly string[]): Promise<boolean> {
  return isMemorized(await reviewStates(db, workId, unitKeys), settings)
}

/** Units due on or before `day`, for the Review drill. */
export function dueReviews(db: UtenatDB, workId: string, day: Day = today()): Promise<ReviewRow[]> {
  return db.reviews.where('due').belowOrEqual(day).and(r => r.workId === workId).toArray()
}

export async function getSetting<T>(db: UtenatDB, key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key)
  return row === undefined ? fallback : (row.value as T)
}

/**
 * Stores a setting. Objects are stored as a plain copy: IndexedDB cannot store a Vue
 * reactive proxy, and the write would fail without a sound. Settings are plain data.
 */
export async function setSetting(db: UtenatDB, key: string, value: unknown): Promise<void> {
  const plain = value !== null && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value
  await db.settings.put({ key, value: plain })
}

/** A short summary of a work's saved progress, for the library page. */
export async function progressFor(db: UtenatDB, workId: string): Promise<{ passages: number }> {
  return { passages: await db.passages.where('workId').equals(workId).count() }
}
