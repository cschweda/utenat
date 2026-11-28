// One file holding everything saved in this browser: settings, your texts, passages,
// beats, review state, and results. Made and read entirely in the browser.

import utenat from '../../utenat.config.ts'
import type { RecordingRow, UtenatDB } from './db.ts'

export const TABLES = ['settings', 'texts', 'passages', 'beats', 'reviews', 'results', 'notes', 'scansion', 'recordings', 'confusions'] as const
/** Tables a backup of an earlier format may lack: restored as empty. */
const ADDED_LATER: Partial<Record<TableName, number>> = { notes: 2, scansion: 3, recordings: 4, confusions: 5 }

/** Audio in a backup file: base64 text, turned back into a Blob on restore. */
async function blobToBase64(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer())
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
function base64ToBlob(b64: string, mime: string): Blob {
  const s = atob(b64)
  const bytes = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}
export type TableName = (typeof TABLES)[number]

export interface Backup {
  app: 'utenat'
  format: number
  /** The database schema version the rows were saved under. */
  schema: number
  exported: string
  tables: Record<TableName, unknown[]>
}

export class BackupError extends Error {}

const LAST_BACKUP = 'lastBackup'

export async function makeBackup(db: UtenatDB, now = new Date()): Promise<Backup> {
  const tables = {} as Record<TableName, unknown[]>
  await db.transaction('r', TABLES.map(t => db.table(t)), async () => {
    for (const t of TABLES) tables[t] = await db.table(t).toArray()
  })
  // The time of this backup is itself not part of it.
  tables.settings = tables.settings.filter(r => (r as { key: string }).key !== LAST_BACKUP)
  // Recordings travel as base64 text in the file.
  tables.recordings = await Promise.all((tables.recordings as RecordingRow[]).map(async r => ({ ...r, audio: await blobToBase64(r.audio) })))
  return { app: 'utenat', format: utenat.backup.formatVersion, schema: db.verno, exported: now.toISOString(), tables }
}

/** Records that a backup was made, for the reminder. */
export async function markBackedUp(db: UtenatDB, now = new Date()): Promise<void> {
  const results = await db.results.count()
  await db.settings.put({ key: LAST_BACKUP, value: { at: now.toISOString(), results } })
}

/** The file name for a backup: utenat-backup-2026-12-01.json. */
export function backupFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `utenat-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`
}

/** Reads and checks a backup file's contents. Throws a BackupError with a plain message if it is not one. */
export function parseBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  }
  catch {
    throw new BackupError('This file is not a Utenat backup: it is not readable as one.')
  }
  const b = data as Partial<Backup>
  if (!b || b.app !== 'utenat' || typeof b.tables !== 'object' || !b.tables) throw new BackupError('This file is not a Utenat backup.')
  if (typeof b.format !== 'number' || b.format > utenat.backup.formatVersion) throw new BackupError('This backup was made by a newer version of Utenat. Reload the page to update it, then try again.')
  for (const t of TABLES) {
    // A table added after the backup's format was made is simply empty (format 1 had no notes).
    if (b.tables[t] === undefined && (ADDED_LATER[t] ?? 0) > b.format) (b.tables as Record<string, unknown[]>)[t] = []
    if (!Array.isArray(b.tables[t])) throw new BackupError(`This backup is incomplete: it has no ${t}.`)
  }
  // Checked here, before anything is replaced (security audit 2026-11-28, R3).
  if (typeof b.exported !== 'string' || Number.isNaN(new Date(b.exported).getTime())) throw new BackupError('This backup has no readable date: it may be damaged or edited.')
  return b as Backup
}

/** How much a backup holds, for the summary before restoring. */
export function summarize(b: Backup): { texts: number, passages: number, notes: number, recordings: number, questions: number, results: number, exported: string } {
  return { texts: b.tables.texts.length, passages: b.tables.passages.length, notes: b.tables.notes?.length ?? 0, recordings: b.tables.recordings?.length ?? 0, questions: b.tables.confusions?.length ?? 0, results: b.tables.results.length, exported: b.exported }
}

/**
 * Replaces everything in this browser with the backup, in one transaction: all of it or
 * none of it. Rows are written as plain copies: IndexedDB cannot store a Vue reactive
 * proxy, which a backup held in a component's state would be.
 */
const isBool = (v: unknown) => typeof v === 'boolean'
const inRange = (r: { min: number, max: number }) => (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= r.min && v <= r.max
const isStringMap = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v)
  && Object.entries(v).every(([k, x]) => k.length <= 64 && typeof x === 'string' && x.length <= 200)
const providers = utenat.meaning.providers

/** A usage tally exactly as useMeaning writes it: a dated object of per-model counts, each a finite number from zero. */
export function isUsage(v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const { since, byModel } = v as { since?: unknown, byModel?: unknown }
  if (typeof since !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(since)) return false
  if (!byModel || typeof byModel !== 'object' || Array.isArray(byModel)) return false
  return Object.entries(byModel).every(([k, u]) => k.length <= 100 && !!u && typeof u === 'object' && !Array.isArray(u)
    && ['calls', 'input', 'output', 'cost'].every(f => Number.isFinite((u as Record<string, unknown>)[f]) && ((u as Record<string, number>)[f]! >= 0)))
}

/**
 * The settings a backup may restore, each with its check (security audit 2026-11-28, R1).
 * Anything else in a backup's settings table is dropped: a backup file can be edited by
 * anyone, so it must never carry consent (online voices, sending your own texts, API keys
 * all live in localStorage, outside backups) or a value the app cannot use.
 */
export const RESTORABLE: Record<string, (v: unknown) => boolean> = {
  textScale: inRange(utenat.reader.textScale),
  stressMarks: isBool,
  scholarlyNotes: isBool,
  lineSpacing: inRange(utenat.reader.lineSpacing),
  voiceRate: inRange(utenat.voice.rate),
  alternateVoices: isBool,
  sayOnSelect: isBool,
  voiceByLibrary: isStringMap,
  secondVoiceByLibrary: isStringMap,
  meaningOn: isBool,
  meaningProvider: v => typeof v === 'string' && v in providers,
  meaningModels: v => isStringMap(v) && Object.entries(v as Record<string, string>).every(([p, m]) => providers[p]?.models.some(x => x.id === m)),
  meaningUsage: v => isUsage(v),
}

export async function restoreBackup(db: UtenatDB, b: Backup): Promise<void> {
  const tables = JSON.parse(JSON.stringify(b.tables)) as Backup['tables']
  // Notes are kept only when well formed: word ids, a known shape, a length limit.
  const wordId = (v: unknown) => typeof v === 'string' && /^[wpc]\d{1,12}$/.test(v)
  tables.notes = ((tables.notes ?? []) as Record<string, unknown>[]).filter(n => !!n && typeof n === 'object'
    && typeof n.id === 'string' && /^[a-z0-9]{1,32}$/i.test(n.id) && typeof n.workId === 'string' && n.workId.length <= 200
    && wordId(n.from) && wordId(n.to) && typeof n.text === 'string' && n.text.length <= utenat.notes.maxChars
    && typeof n.sourceVersion === 'string' && typeof n.created === 'string' && typeof n.updated === 'string') as Backup['tables']['notes']
  // Saved questions: a known shape and length limits; one about your own text only with that text.
  const own = new Set((tables.texts as { id?: unknown }[]).map(t => `mine/${t?.id}`))
  tables.confusions = ((tables.confusions ?? []) as Record<string, unknown>[]).filter(c => !!c && typeof c === 'object'
    && typeof c.id === 'string' && /^[a-z0-9]{1,32}$/i.test(c.id) && typeof c.workId === 'string' && /^[a-z0-9/_-]{1,200}$/i.test(c.workId)
    && (!c.workId.startsWith('mine/') || own.has(c.workId)) && wordId(c.from) && wordId(c.to)
    && typeof c.question === 'string' && c.question.length <= utenat.confusions.maxQuestion
    && typeof c.answer === 'string' && c.answer.length <= utenat.confusions.maxAnswer
    && typeof c.model === 'string' && c.model.length <= 100 && typeof c.sourceVersion === 'string' && typeof c.created === 'string'
    && !Number.isNaN(new Date(c.created).getTime())) as Backup['tables']['confusions']
  // Recordings: an audio type, a size limit, base64 text turned back into audio.
  tables.recordings = ((tables.recordings ?? []) as Record<string, unknown>[]).filter(r => !!r && typeof r === 'object'
    && typeof r.id === 'string' && /^[a-z0-9]{1,32}$/i.test(r.id) && typeof r.passageId === 'string' && /^[a-z0-9]{1,32}$/i.test(r.passageId)
    && wordId(r.from) && wordId(r.to) && typeof r.mime === 'string' && /^audio\/[a-z0-9.+-]+(;[ a-z0-9=.,+-]*)?$/i.test(r.mime)
    && typeof r.audio === 'string' && r.audio.length * 0.75 <= utenat.recordings.maxBytes && /^[A-Za-z0-9+/=]*$/.test(r.audio)
    && typeof r.ms === 'number' && Number.isFinite(r.ms) && r.ms >= 0 && typeof r.created === 'string')
    .map(r => ({ ...r, audio: base64ToBlob(r.audio as string, r.mime as string) })) as Backup['tables']['recordings']
  // Stress-mark edits: a known key shape and marks made only of w, S, "-", and ".".
  tables.scansion = ((tables.scansion ?? []) as Record<string, unknown>[]).filter(r => !!r && typeof r === 'object'
    && typeof r.key === 'string' && r.key.length <= 260 && typeof r.workId === 'string' && r.key.startsWith(`${r.workId}|`)
    && wordId(r.key.slice(r.workId.length + 1)) && typeof r.marks === 'string' && /^[wS.-]{1,400}$/.test(r.marks)
    && typeof r.updated === 'string') as Backup['tables']['scansion']
  tables.settings = (tables.settings as { key?: unknown, value?: unknown }[]).filter(r =>
    typeof r?.key === 'string' && Object.hasOwn(RESTORABLE, r.key) && RESTORABLE[r.key]!(r.value)) as Backup['tables']['settings']
  // A text in the texts table is always your own, whatever the file claims: its work is
  // marked as yours, so nothing can pass it off as a bundled text (and around the
  // consent that guards sending your own texts to an AI provider).
  for (const row of tables.texts as { id: string, file?: { work?: Record<string, unknown> } }[]) {
    if (row.file?.work) Object.assign(row.file.work, { id: `mine/${row.id}`, library: 'mine', kind: 'text' })
  }
  await db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      await db.table(t).bulkAdd(tables[t])
    }
  })
  // The backup's own date was checked by parseBackup; fall back to now rather than fail
  // after the tables are already replaced (security audit 2026-11-28, R3).
  const at = new Date(b.exported)
  await markBackedUp(db, Number.isNaN(at.getTime()) ? new Date() : at)
}

/** Whether to suggest a backup, and why: enough new results, or enough days since the last one. */
export async function backupDue(db: UtenatDB, now = new Date()): Promise<{ due: boolean, newResults: number }> {
  const [count, last] = await Promise.all([db.results.count(), db.settings.get(LAST_BACKUP)])
  const prev = last?.value as { at: string, results: number } | undefined
  const passages = await db.passages.count()
  const texts = await db.texts.count()
  const newResults = count - (prev?.results ?? 0)
  // Never backed up: suggest it once anything worth keeping exists.
  if (!prev) return { due: newResults >= utenat.backup.promptAfterResults || texts > 0 || passages > 0, newResults }
  const days = (now.getTime() - new Date(prev.at).getTime()) / 86_400_000
  return { due: newResults >= utenat.backup.promptAfterResults || (newResults > 0 && days >= utenat.backup.promptAfterDays), newResults }
}
