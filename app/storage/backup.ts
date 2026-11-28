// One file holding everything saved in this browser: settings, your texts, passages,
// beats, review state, and results. Made and read entirely in the browser.

import utenat from '../../utenat.config.ts'
import type { UtenatDB } from './db.ts'

export const TABLES = ['settings', 'texts', 'passages', 'beats', 'reviews', 'results'] as const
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
    if (!Array.isArray(b.tables[t])) throw new BackupError(`This backup is incomplete: it has no ${t}.`)
  }
  return b as Backup
}

/** How much a backup holds, for the summary before restoring. */
export function summarize(b: Backup): { texts: number, passages: number, results: number, exported: string } {
  return { texts: b.tables.texts.length, passages: b.tables.passages.length, results: b.tables.results.length, exported: b.exported }
}

/**
 * Replaces everything in this browser with the backup, in one transaction: all of it or
 * none of it. Rows are written as plain copies: IndexedDB cannot store a Vue reactive
 * proxy, which a backup held in a component's state would be.
 */
export async function restoreBackup(db: UtenatDB, b: Backup): Promise<void> {
  const tables = JSON.parse(JSON.stringify(b.tables)) as Backup['tables']
  await db.transaction('rw', TABLES.map(t => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      await db.table(t).bulkAdd(tables[t])
    }
  })
  await markBackedUp(db, new Date(b.exported))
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
