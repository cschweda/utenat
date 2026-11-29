// One file holding everything saved in this browser: settings, your texts, passages,
// beats, review state, and results. Made and read entirely in the browser.

import utenat from '../../utenat.config.ts'
import { decodeTokens } from '../../core/text.ts'
import { mergeProgress } from '../../core/merge.ts'
import { isReadableText } from '../../core/valid.ts'
import { addDays, today } from '../../core/scheduler.ts'
import { shortId } from './repo.ts'
import { unitKey } from '../../core/ranges.ts'
import { loadWork } from '../../core/work.ts'
import type { BeatRow, ConfusionRow, NoteRow, PassageRow, RecordingRow, ResultRow, ReviewRow, ScansionRow, SettingRow, TextRow, UtenatDB } from './db.ts'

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
/** In the file among the settings, but never in the database's: the browser keeps it. */
const THEME = 'theme'
const isTheme = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(utenat.theme.chrome, v)
/** The theme a backup holds, if it holds one. */
export function themeOf(b: Backup): string | undefined {
  const v = (b.tables.settings as { key?: unknown, value?: unknown }[]).find(r => r?.key === THEME)?.value
  return isTheme(v) ? v : undefined
}

export interface BrowserState {
  /** The theme, which is kept outside the database. */
  theme?: string
}

export async function makeBackup(db: UtenatDB, now = new Date(), browser: BrowserState = {}): Promise<Backup> {
  const tables = {} as Record<TableName, unknown[]>
  await db.transaction('r', TABLES.map(t => db.table(t)), async () => {
    for (const t of TABLES) tables[t] = await db.table(t).toArray()
  })
  // The time of this backup is itself not part of it.
  tables.settings = tables.settings.filter(r => (r as { key: string }).key !== LAST_BACKUP)
  tables.settings = tables.settings.filter(r => (r as { key: string }).key !== THEME)
  if (isTheme(browser.theme)) tables.settings.push({ key: THEME, value: browser.theme })
  // Recordings travel as base64 text in the file.
  tables.recordings = await Promise.all((tables.recordings as RecordingRow[]).map(async r => ({ ...r, audio: await blobToBase64(r.audio) })))
  return { app: 'utenat', format: utenat.backup.formatVersion, schema: db.verno, exported: now.toISOString(), tables }
}

/** Records that a backup was made, for the reminder. */
export async function markBackedUp(db: UtenatDB, now = new Date()): Promise<void> {
  const results = await db.results.count()
  await db.settings.put({ key: LAST_BACKUP, value: { at: now.toISOString(), results } })
}

/** The file name for a backup: utenat-backup-2026-12-01.utenat (JSON inside; older backups end in .json). */
export function backupFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `utenat-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.utenat`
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
  meaningProvider: v => typeof v === 'string' && Object.hasOwn(providers, v),
  meaningModels: v => isStringMap(v) && Object.entries(v as Record<string, string>).every(([p, m]) => Object.hasOwn(providers, p) && providers[p]!.models.some(x => x.id === m)),
  meaningUsage: v => isUsage(v),
}

/** A real day of the calendar. */
const isDay = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

/** A backup's rows, checked, with anything malformed or not allowed left out. */
function checkedTables(b: Backup, far: 'out' | 'in' = 'out'): Backup['tables'] {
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
    && typeof r.audio === 'string' && r.audio.length * 0.75 <= utenat.recordings.maxBytes && r.audio.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(r.audio)
    && typeof r.ms === 'number' && Number.isFinite(r.ms) && r.ms >= 0 && typeof r.created === 'string')
    .map(r => ({ ...r, audio: base64ToBlob(r.audio as string, r.mime as string) })) as Backup['tables']['recordings']
  // Stress-mark edits: a known key shape and marks made only of w, S, "-", and ".".
  tables.scansion = ((tables.scansion ?? []) as Record<string, unknown>[]).filter(r => !!r && typeof r === 'object'
    && typeof r.key === 'string' && r.key.length <= 260 && typeof r.workId === 'string' && r.key.startsWith(`${r.workId}|`)
    && wordId(r.key.slice(r.workId.length + 1)) && typeof r.marks === 'string' && /^[wS.-]{1,400}$/.test(r.marks)
    && typeof r.updated === 'string') as Backup['tables']['scansion']
  tables.settings = (tables.settings as { key?: unknown, value?: unknown }[]).filter(r =>
    typeof r?.key === 'string' && Object.hasOwn(RESTORABLE, r.key) && RESTORABLE[r.key]!(r.value)) as Backup['tables']['settings']
  // Every other row: the shape the app writes, so that no page meets one it cannot read
  // (security review, 29 November 2026, B4).
  const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
  const strs = (r: Record<string, unknown>, ...keys: string[]) => keys.every(k => typeof r[k] === 'string' && (r[k] as string).length <= 10_000)
  const keep = (t: TableName, ok: (r: Record<string, unknown>) => boolean) => {
    tables[t] = (tables[t] as unknown[]).filter(r => obj(r) && ok(r)) as never
  }
  keep('texts', r => strs(r, 'id', 'title', 'author', 'created') && /^[a-z0-9]{1,32}$/i.test(r.id as string) && isReadableText(r.file))
  keep('passages', r => strs(r, 'id', 'workId', 'from', 'to', 'sourceVersion', 'title', 'created') && (r.speaker === undefined || Number.isInteger(r.speaker)))
  keep('beats', r => strs(r, 'id', 'passageId', 'name', 'from', 'to') && Number.isFinite(r.order))
  keep('reviews', r => strs(r, 'workId', 'unitKey', 'sourceVersion') && isDay(r.due) && (r.last === null || isDay(r.last))
    && Number.isInteger(r.box) && (r.box as number) >= 1 && (r.box as number) <= 100)
  keep('results', r => strs(r, 'workId', 'unitKey', 'passageId', 'mode', 'at') && !Number.isNaN(Date.parse(r.at as string)) && isDay(r.day)
    && ['clean', 'prompted', 'missed'].includes(r.result as string) && (r.id === undefined || Number.isSafeInteger(r.id)))
  // Days and boxes within what they can be. When adding, a row beyond them is left out;
  // when restoring, a review is brought in, since nothing else holds it (B8). A clock set
  // before Utenat was made is wrong, and rules nothing out.
  const limit = today() < '2026-11-01' ? '9999-12-31' : addDays(today(), 1)
  const longest = Math.max(...utenat.drills.reviewIntervalsDays)
  const most = utenat.drills.reviewIntervalsDays.length
  keep('results', r => (r.day as string) <= limit && Date.parse(r.at as string) <= Date.parse(limit) + 2 * 86_400_000)
  const latest = (r: { last: unknown }) => addDays(typeof r.last === 'string' ? r.last : limit, longest)
  if (far === 'out') keep('reviews', r => (r.box as number) <= most && (r.last === null || (r.last as string) <= limit) && (r.due as string) <= latest(r as { last: unknown }))
  else {
    for (const r of tables.reviews as ReviewRow[]) {
      r.box = Math.min(r.box, most)
      if (r.last !== null && r.last > limit) r.last = limit
      if (r.due > latest(r)) r.due = latest(r)
    }
  }
  // What a text keeps beside its work: only in the shape the app writes.
  for (const row of tables.texts as Partial<TextRow>[]) {
    if (typeof row?.raw !== 'string' || row.raw.length > utenat.mine.maxLength) delete row?.raw
    const sc = row?.script as { names?: unknown, stage?: unknown, fountain?: unknown } | undefined
    if (sc !== undefined && !(sc && Array.isArray(sc.names) && sc.names.length <= 1000 && sc.names.every(n => typeof n === 'string' && n.length > 0 && n.length <= 80) && typeof sc.stage === 'boolean' && (sc.fountain === undefined || sc.fountain === true))) delete row.script
    if (!Number.isSafeInteger(row?.nextId) || row.nextId! < 0 || row.nextId! > 1e11) delete row?.nextId
  }
  // A text in the texts table is always your own, whatever the file claims: its work is
  // marked as yours, so nothing can pass it off as a bundled text (and around the
  // consent that guards sending your own texts to an AI provider).
  for (const row of tables.texts as { id: string, file?: { work?: Record<string, unknown> } }[]) {
    if (row.file?.work) Object.assign(row.file.work, { id: `mine/${row.id}`, library: 'mine', kind: 'text' })
  }
  return tables
}

/**
 * Replaces everything in this browser with the backup, in one transaction: all of it or
 * none of it. Rows are written as plain copies: IndexedDB cannot store a Vue reactive
 * proxy, which a backup held in a component's state would be.
 */
export async function restoreBackup(db: UtenatDB, b: Backup): Promise<void> {
  const tables = checkedTables(b, 'in')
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

export interface Added {
  texts: number, passages: number, notes: number, recordings: number, questions: number, results: number
  beats: number, marks: number, progress: number, settings: number
  /** What is here and in the file, and newer in the file. */
  newer: { progress: number, notes: number, marks: number, recordings: number }
  /** Your own texts that are here and in the file in different versions: the one here stays. */
  differ: number
  /** Rows left out because they are malformed, or about words this browser does not have. */
  skipped: number
}

/**
 * Adds what the backup has and this browser does not, and takes what is newer in it, in one
 * transaction. Nothing here is removed. A line drilled on both devices has both histories
 * (core/merge.ts); of a note, a line's stress marks, or a recording, the newer is kept; of
 * everything else, what is here. `dry` says what would be done, and does none of it.
 */
export async function addBackup(db: UtenatDB, b: Backup, dry = false): Promise<Added> {
  const t = checkedTables(b)
  const out: Added = { texts: 0, passages: 0, notes: 0, recordings: 0, questions: 0, results: 0, beats: 0, marks: 0, progress: 0, settings: 0, newer: { progress: 0, notes: 0, marks: 0, recordings: 0 }, differ: 0, skipped: 0 }
  // Counted with those left out below. Settings are not: most are left out by design.
  for (const x of TABLES) if (x !== 'settings') out.skipped += b.tables[x].length - t[x].length
  const DRY = new Error('dry run')
  const str = (v: unknown): v is string => typeof v === 'string' && v.length <= 10_000
  await db.transaction('rw', TABLES.map(x => db.table(x)), async () => {
    /** A moment that can be one: not in the future, whatever a file or a wrong clock says. */
    const when = (v: unknown) => {
      const ms = typeof v === 'string' ? Date.parse(v) : NaN
      return ms <= Date.now() + 86_400_000 ? ms : NaN
    }
    /** Adds the rows whose key is not here, and takes those newer than what is; `ok` says which are sound. */
    const add = async <R>(table: string, rows: unknown[], key: (r: R) => unknown, ok: (r: R) => boolean, newer?: { count: 'notes' | 'marks', same: (a: R, b: R) => boolean, take: (r: R) => Partial<R>, at: (r: R) => unknown }): Promise<number> => {
      let n = 0
      for (const raw of rows) {
        const r = raw as R
        if (!r || typeof r !== 'object' || !ok(r)) out.skipped++
        else {
          const here = await db.table(table).get(key(r) as never) as R | undefined
          if (!here) {
            await db.table(table).add(r)
            n++
          }
          // The same thing, about the same words: an id alone does not make it so (B3).
          else if (newer && newer.same(r, here) && when(newer.at(r)) > when(newer.at(here))) {
            await db.table(table).put({ ...here, ...newer.take(r) })
            out.newer[newer.count]++
          }
        }
      }
      return n
    }
    out.settings = await add<SettingRow>('settings', t.settings, r => r.key, () => true)
    out.texts = await add<TextRow>('texts', t.texts, r => r.id, (r) => {
      if (!/^[a-z0-9]{1,32}$/i.test(String(r.id))) return false
      return true
    })
    // Your text here may have been edited, or both copies have been, apart: a saved range
    // needs its words to be in it, and to be the same words.
    const wordsOf = (x: TextRow) => {
      // One stored already that cannot be read has no words, and stops nothing (B7).
      if (!isReadableText(x.file)) return new Map<string, string>()
      const { id, text } = decodeTokens(x.file)
      return new Map(id.map((w, i) => [w, text[i]!]))
    }
    const ids = new Map<string, Set<string>>()
    /** For a text that differs: the lines that are word for word the same in both. */
    const units = new Map<string, Set<string>>()
    for (const x of await db.texts.toArray()) {
      const theirs = (t.texts as TextRow[]).find(y => y?.id === x.id)
      const ours = wordsOf(x)
      let same = [...ours.keys()]
      if (theirs && theirs.file.work.source.sha256 !== x.file?.work?.source?.sha256) {
        units.set(`mine/${x.id}`, new Set())
        try {
          const [w, v] = [loadWork(x.file), loadWork(theirs.file)]
          const of = (k: typeof w) => new Map(k.file.units.map(([a, z], u) => [unitKey(k, u), k.text(a, z)]))
          const [mineNow, other2] = [of(w), of(v)]
          units.set(`mine/${x.id}`, new Set([...mineNow.keys()].filter(k => mineNow.get(k) === other2.get(k))))
          out.differ++
          const other = wordsOf(theirs)
          same = same.filter(w => other.get(w) === ours.get(w))
        }
        catch {
          // Not a text that can be read: nothing tied to it is taken.
          same = []
        }
      }
      ids.set(`mine/${x.id}`, new Set(same))
    }
    const known = (workId: unknown, ...words: unknown[]) => str(workId) && words.every(str)
      && (!workId.startsWith('mine/') || (ids.has(workId) && words.every(w => ids.get(workId)!.has(w as string))))
    out.passages = await add<PassageRow>('passages', t.passages, r => r.id, r => str(r.id) && str(r.title) && str(r.created) && known(r.workId, r.from, r.to))
    const passages = new Map((await db.passages.toArray()).map(p => [p.id, p]))
    const inPassage = (id: string, ...words: unknown[]) => passages.has(id) && known(passages.get(id)!.workId, ...words)
    out.beats = await add<BeatRow>('beats', t.beats, r => r.id, r => str(r.id) && str(r.name) && inPassage(r.passageId, r.from, r.to ?? r.from))
    // ---- Progress: the results first told apart by device, then the two put together ----
    const unitOk = (workId: string, unit: string) => known(workId, ...unit.split('-').filter(w => /^[wpc]\d+$/.test(w))) && (!units.has(workId) || units.get(workId)!.has(unit))
    const said = (r: ResultRow) => [r.workId, r.unitKey, r.passageId, r.mode, r.result, r.day, r.at].join('|')
    const unitOf = (r: { workId: string, unitKey: string }) => `${r.workId}|${r.unitKey}`
    const byUnit = (rows: ResultRow[]) => {
      const m = new Map<string, ResultRow[]>()
      for (const r of rows) {
        const all = m.get(unitOf(r))
        if (all) all.push(r)
        else m.set(unitOf(r), [r])
      }
      return m
    }
    const ourRows = await db.results.toArray()
    const theirRows = (t.results as ResultRow[]).filter((r) => {
      const ok = unitOk(r.workId, r.unitKey)
      if (!ok) out.skipped++
      return ok
    })
    const [ours, theirs] = [byUnit(ourRows), byUnit(theirRows)]
    const met = new Set<string>()
    for (const r of t.reviews as ReviewRow[]) {
      // A line's progress is said once; said again, it is not a device's work, and costs time.
      const ok = unitOk(r.workId, r.unitKey) && !met.has(unitOf(r))
      met.add(unitOf(r))
      if (!ok) {
        out.skipped++
        continue
      }
      const here = await db.reviews.get([r.workId, r.unitKey])
      if (!here) {
        await db.reviews.add(r)
        out.progress++
        continue
      }
      const m = mergeProgress(here, ours.get(unitOf(r)) ?? [], r, theirs.get(unitOf(r)) ?? [], utenat.drills)
      if (m.box === here.box && m.due === here.due && m.last === here.last) continue
      await db.reviews.put({ ...here, box: m.box, due: m.due, last: m.last })
      out.newer.progress++
    }
    const done = new Set(ourRows.map(said))
    for (const { id: _id, ...r } of theirRows) {
      if (done.has(said(r))) continue
      done.add(said(r))
      await db.results.add(r)
      out.results++
    }
    out.notes = await add<NoteRow>('notes', t.notes, r => r.id, r => known(r.workId, r.from, r.to), { count: 'notes', same: (x, y) => x.workId === y.workId && x.from === y.from && x.to === y.to && !!x.text.trim(), take: r => ({ text: r.text, updated: r.updated }), at: r => r.updated })
    out.marks = await add<ScansionRow>('scansion', t.scansion, r => r.key, r => known(r.workId, r.key.slice(r.workId.length + 1)), { count: 'marks', same: (x, y) => x.workId === y.workId, take: r => ({ marks: r.marks, updated: r.updated }), at: r => r.updated })
    out.questions = await add<ConfusionRow>('confusions', t.confusions, r => r.id, r => known(r.workId, r.from, r.to))
    // One clip a line: the newer.
    const clipKey = (r: RecordingRow) => `${r.passageId}|${r.from}`
    const clips = new Map((await db.recordings.toArray()).map(r => [clipKey(r), r]))
    for (const r of t.recordings as RecordingRow[]) {
      const here = clips.get(clipKey(r))
      if (!inPassage(r.passageId, r.from, r.to) || Number.isNaN(when(r.created))) {
        out.skipped++
        continue
      }
      if (here && !(when(r.created) > when(here.created))) continue
      if (here && here.to !== r.to) {
        out.skipped++
        continue
      }
      // Under the id of the clip it replaces, or its own, or, if another line's clip has that, a new one (B2).
      const id = here?.id ?? ((await db.recordings.get(r.id)) ? shortId() : r.id)
      const row: RecordingRow = { id, passageId: r.passageId, from: r.from, to: r.to, audio: r.audio, mime: r.mime, ms: r.ms, created: r.created }
      await db.recordings.put(row)
      clips.set(clipKey(r), row)
      if (here) out.newer.recordings++
      else out.recordings++
    }
    if (dry) throw DRY
  }).catch((e) => {
    if (e !== DRY && (e as { inner?: unknown })?.inner !== DRY) throw e
  })
  return out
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
