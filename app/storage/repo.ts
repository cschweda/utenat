// Reads and writes for the app. Components call these, never Dexie directly, so the
// rules (one review state per unit, results recorded with it in one transaction,
// persistent storage asked for on the first save) hold everywhere.

import { fresh, isMemorized, review, today, troubleStep } from '../../core/scheduler.ts'
import { ownStart } from '../../core/clips.ts'
import { planEdit } from '../../core/edit.ts'
import type { Saved } from '../../core/edit.ts'
import { loadWork } from '../../core/work.ts'
import type { Day, Result, ReviewState } from '../../core/scheduler.ts'
import type { StoredRange } from '../../core/ranges.ts'
import utenat from '../../utenat.config.ts'
import Dexie from 'dexie'
import type { ConfusionRow, RecordingRow, ScansionRow, NoteRow, BeatRow, DrillMode, PassageRow, ResultRow, ReviewRow, TextRow, UtenatDB } from './db.ts'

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

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789' // no 0/o, 1/l: easy to read in a URL

/** An 8-character id for URLs (/…/learn/k3f9a2qd). */
export function shortId(): string {
  const bytes = new Uint8Array(8)
  globalThis.crypto.getRandomValues(bytes)
  return [...bytes].map(b => ALPHABET[b % ALPHABET.length]).join('')
}

export async function savePassage(db: UtenatDB, range: StoredRange, title: string, speaker?: number): Promise<PassageRow> {
  for (let attempt = 0; ; attempt++) {
    const row: PassageRow = { id: shortId(), workId: range.workId, from: range.from, to: range.to, sourceVersion: range.sourceVersion, title, created: new Date().toISOString(), ...(speaker === undefined ? {} : { speaker }) }
    try {
      await db.passages.add(row)
      await firstSave()
      return row
    }
    catch (e) {
      // An id already taken (vanishingly rare): try another.
      if ((e as Error).name !== 'ConstraintError' || attempt > 4) throw e
    }
  }
}

export function getPassage(db: UtenatDB, id: string): Promise<PassageRow | undefined> {
  return db.passages.get(id)
}

/** Deletes a passage and its beats. Review state and results stay: they belong to the lines, not the passage. */
export async function deletePassage(db: UtenatDB, id: string): Promise<void> {
  await db.transaction('rw', db.passages, db.beats, db.recordings, async () => {
    await db.beats.where('passageId').equals(id).delete()
    await db.recordings.where('passageId').equals(id).delete()
    await db.passages.delete(id)
  })
}

// ---- My voice: recordings ---------------------------------------------------------------

/** Puts right a clip stored with the one before it in front (core/clips.ts), and keeps it so. */
async function ownClip(db: UtenatDB, r: RecordingRow): Promise<RecordingRow> {
  try {
    const bytes = new Uint8Array(await r.audio.arrayBuffer())
    const at = ownStart(bytes)
    if (!at) return r
    const audio = new Blob([bytes.slice(at)], { type: r.audio.type || r.mime })
    await db.recordings.where('id').equals(r.id).and(x => x.created === r.created).modify({ audio })
    return { ...r, audio }
  }
  catch {
    return r
  }
}

/** A passage's recordings, one per unit (its first word id), the latest kept. */
export async function recordingsFor(db: UtenatDB, passageId: string): Promise<RecordingRow[]> {
  return Promise.all((await db.recordings.where('passageId').equals(passageId).toArray()).map(r => ownClip(db, r)))
}
/**
 * Saves a clip for one unit, replacing any earlier clip of it. Nothing is saved if the
 * passage has been deleted meanwhile (a clip finishing after its passage is gone).
 */
export async function saveRecording(db: UtenatDB, row: Omit<RecordingRow, 'id' | 'created'>): Promise<boolean> {
  return db.transaction('rw', db.passages, db.recordings, async () => {
    if (!(await db.passages.get(row.passageId))) return false
    await db.recordings.where('passageId').equals(row.passageId).filter(r => r.from === row.from).delete()
    await db.recordings.add({ ...row, id: shortId(), created: new Date().toISOString() })
    return true
  })
}
/** Every recording of any passage of a work, newest last. */
export async function recordingsOfWork(db: UtenatDB, workId: string): Promise<RecordingRow[]> {
  const ids = await db.passages.where('workId').equals(workId).primaryKeys()
  const rows = await Promise.all((await db.recordings.where('passageId').anyOf(ids).toArray()).map(r => ownClip(db, r)))
  return rows.sort((a, b) => a.created.localeCompare(b.created))
}
export async function deleteRecordings(db: UtenatDB, passageId: string): Promise<void> {
  await db.recordings.where('passageId').equals(passageId).delete()
}

export function beatsFor(db: UtenatDB, passageId: string): Promise<BeatRow[]> {
  return db.beats.where('passageId').equals(passageId).sortBy('order')
}

/** Starts a beat at a word id; its end runs to the next beat or the passage's end, worked out when read. */
export async function addBeat(db: UtenatDB, passageId: string, from: string, name: string): Promise<BeatRow> {
  const existing = await beatsFor(db, passageId)
  const row: BeatRow = { id: shortId(), passageId, name, from, to: from, order: existing.length }
  await db.beats.add(row)
  return row
}

export async function renameBeat(db: UtenatDB, id: string, name: string): Promise<void> {
  await db.beats.update(id, { name })
}

export async function deleteBeat(db: UtenatDB, id: string): Promise<void> {
  await db.beats.delete(id)
}

/** Saves one of your own texts (already built into a work by core/import.ts). */
export async function saveText(db: UtenatDB, row: TextRow): Promise<void> {
  await db.texts.add(row)
  await firstSave()
}

export function getText(db: UtenatDB, id: string): Promise<TextRow | undefined> {
  return db.texts.get(id)
}

/** Your texts, newest first, without their content. */
export async function listTexts(db: UtenatDB): Promise<Omit<TextRow, 'file'>[]> {
  const rows = await db.texts.toArray()
  return rows.map(({ file: _file, ...rest }) => rest).sort((a, b) => b.created.localeCompare(a.created))
}

/** Your texts with their content, oldest first. */
export async function allTexts(db: UtenatDB): Promise<TextRow[]> {
  return (await db.texts.toArray()).sort((a, b) => a.created.localeCompare(b.created))
}

/** What is saved about one of your texts, as core/edit.ts reads it. */
export async function savedAbout(db: UtenatDB, workId: string): Promise<Saved> {
  const passages = await db.passages.where('workId').equals(workId).toArray()
  const ids = passages.map(p => p.id)
  const [beats, notes, confusions, recordings, reviews, scansion] = await Promise.all([
    db.beats.where('passageId').anyOf(ids).sortBy('order'),
    db.notes.where('workId').equals(workId).toArray(),
    db.confusions.where('workId').equals(workId).toArray(),
    db.recordings.where('passageId').anyOf(ids).toArray(),
    db.reviews.where('workId').equals(workId).toArray(),
    db.scansion.where('workId').equals(workId).toArray(),
  ])
  return { passages, beats, notes, confusions, recordings, reviews, scansion }
}

export class TextChangedError extends Error {}

/**
 * Saves an edited text and moves what was made from it along, in one transaction: all of
 * it or none of it. Refused if the text is not the one the edit began from (it was edited
 * in another tab, or deleted).
 */
export async function editText(db: UtenatDB, before: string, row: TextRow): Promise<void> {
  const workId = `mine/${row.id}`
  await db.transaction('rw', [db.texts, db.passages, db.beats, db.reviews, db.results, db.notes, db.scansion, db.recordings, db.confusions], async () => {
    const was = await db.texts.get(row.id)
    if (!was || was.file.work.source.sha256 !== before) throw new TextChangedError()
    const plan = planEdit(loadWork(was.file), loadWork(row.file), await savedAbout(db, workId))
    const version = row.file.work.source.sha256
    for (const t of ['passages', 'notes', 'confusions'] as const) {
      await db.table(t).bulkDelete(plan.lost[t])
      // A range that lost words keeps its old version, so its page says to check it.
      for (const m of plan.moved[t]) await db.table(t).update(m.id, { from: m.from, to: m.to, ...(m.whole ? { sourceVersion: version } : {}) })
    }
    for (const p of plan.parts) await db.passages.update(p.id, { speaker: p.speaker })
    await db.beats.where('passageId').anyOf(plan.lost.passages).delete()
    await db.beats.bulkDelete(plan.lost.beats)
    for (const m of plan.moved.beats) await db.beats.update(m.id, { from: m.from, to: m.to })
    await db.recordings.bulkDelete(plan.lost.recordings)
    await db.scansion.bulkDelete(plan.scansionLost)
    await db.reviews.bulkDelete(plan.reset.map(k => [workId, k] as [string, string]))
    for (const k of plan.rekeyed) {
      const r = await db.reviews.get([workId, k.from])
      await db.reviews.delete([workId, k.from])
      if (r) await db.reviews.put({ ...r, unitKey: k.to })
      await db.results.where('[workId+unitKey]').equals([workId, k.from]).modify({ unitKey: k.to })
    }
    await db.texts.put(row)
  })
}

/** Deletes a text and everything made from it: passages, beats, review state, results. */
export async function deleteText(db: UtenatDB, id: string): Promise<void> {
  const workId = `mine/${id}`
  await db.transaction('rw', [db.texts, db.passages, db.beats, db.reviews, db.results, db.notes, db.scansion, db.recordings, db.confusions], async () => {
    const passages = await db.passages.where('workId').equals(workId).primaryKeys()
    await db.notes.where('workId').equals(workId).delete()
    await db.confusions.where('workId').equals(workId).delete()
    await db.scansion.where('workId').equals(workId).delete()
    await db.recordings.where('passageId').anyOf(passages).delete()
    await db.beats.where('passageId').anyOf(passages).delete()
    await db.passages.where('workId').equals(workId).delete()
    await db.reviews.where('workId').equals(workId).delete()
    await db.results.where('[workId+unitKey]').between([workId, Dexie.minKey], [workId, Dexie.maxKey]).delete()
    await db.texts.delete(id)
  })
}

// ---- Stress marks ----------------------------------------------------------------------

/** Your own marks for a work's lines: first word id → packed marks. */
export async function scansionEdits(db: UtenatDB, workId: string): Promise<Map<string, string>> {
  const rows = await db.scansion.where('workId').equals(workId).toArray()
  return new Map(rows.map(r => [r.key.slice(workId.length + 1), r.marks]))
}
export async function saveScansionEdit(db: UtenatDB, workId: string, firstId: string, marks: string): Promise<void> {
  await db.scansion.put({ key: `${workId}|${firstId}`, workId, marks, updated: new Date().toISOString() })
}
export async function deleteScansionEdit(db: UtenatDB, workId: string, firstId: string): Promise<void> {
  await db.scansion.delete(`${workId}|${firstId}`)
}

// ---- Saved questions -------------------------------------------------------------------

/** Keeps a question and its answer; nothing if it is about a text of yours deleted meanwhile. */
export async function saveConfusion(db: UtenatDB, range: StoredRange, a: { question: string, answer: string, model: string }): Promise<boolean> {
  return db.transaction('rw', db.texts, db.confusions, async () => {
    if (range.workId.startsWith('mine/') && !(await db.texts.get(range.workId.slice(5)))) return false
    await db.confusions.add({
      id: shortId(), workId: range.workId, from: range.from, to: range.to, sourceVersion: range.sourceVersion,
      question: a.question.slice(0, utenat.confusions.maxQuestion), answer: a.answer.slice(0, utenat.confusions.maxAnswer), model: a.model, created: new Date().toISOString(),
    })
    return true
  })
}
/** Every saved question, newest first. */
export async function allConfusions(db: UtenatDB): Promise<ConfusionRow[]> {
  return (await db.confusions.toArray()).sort((a, b) => b.created.localeCompare(a.created))
}
export async function deleteConfusion(db: UtenatDB, id: string): Promise<void> {
  await db.confusions.delete(id)
}
export async function clearConfusions(db: UtenatDB): Promise<void> {
  await db.confusions.clear()
}

// ---- Notes -----------------------------------------------------------------------------

/** Saves a new note on a range of words. */
export async function saveNote(db: UtenatDB, range: StoredRange, text: string): Promise<NoteRow> {
  const now = new Date().toISOString()
  for (let attempt = 0; ; attempt++) {
    const row: NoteRow = { id: shortId(), workId: range.workId, from: range.from, to: range.to, sourceVersion: range.sourceVersion, text: text.slice(0, utenat.notes.maxChars), created: now, updated: now }
    try {
      await db.notes.add(row)
      return row
    }
    catch (e) {
      if ((e as Error).name !== 'ConstraintError' || attempt > 4) throw e
    }
  }
}

/** Changes a note's text. */
export async function updateNote(db: UtenatDB, id: string, text: string): Promise<void> {
  await db.notes.update(id, { text: text.slice(0, utenat.notes.maxChars), updated: new Date().toISOString() })
}

export async function deleteNote(db: UtenatDB, id: string): Promise<void> {
  await db.notes.delete(id)
}

/** A work's notes, oldest first. */
export async function notesFor(db: UtenatDB, workId: string): Promise<NoteRow[]> {
  return (await db.notes.where('workId').equals(workId).toArray()).sort((a, b) => a.created.localeCompare(b.created))
}

/** The trouble-spot step (0 to 5) of every drilled unit of a work, by unit key, in one query. */
export async function troubleByUnit(db: UtenatDB, workId: string): Promise<Map<string, number>> {
  const rows = await db.results.where('[workId+unitKey]').between([workId, Dexie.minKey], [workId, Dexie.maxKey]).toArray()
  const by = new Map<string, Result[]>()
  for (const r of rows.sort((a, b) => String(a.at ?? '').localeCompare(String(b.at ?? '')) || (a.id ?? 0) - (b.id ?? 0))) {
    const list = by.get(r.unitKey) ?? []
    list.push(r.result)
    by.set(r.unitKey, list)
  }
  const out = new Map<string, number>()
  for (const [key, results] of by) {
    const step = troubleStep(results, settings)
    if (step > 0) out.set(key, step)
  }
  return out
}

/** The review state of every unit of a work that has one, by unit key. */
export async function reviewsByUnit(db: UtenatDB, workId: string): Promise<Map<string, ReviewRow>> {
  const rows = await db.reviews.where('workId').equals(workId).toArray()
  return new Map(rows.map(r => [r.unitKey, r]))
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
  const rows = await db.results.where('[workId+unitKey]').equals([workId, unitKey]).sortBy('at')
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
