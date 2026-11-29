// Everything a person makes lives in this browser database: IndexedDB through Dexie.
// The layout was approved on 28 November 2026 (docs/NOTES.md). Saved ranges use word
// ids and note the source version they were made against (core/ranges.ts), never
// token positions, so they survive a rebuild of the play data.
//
// Changing the layout: add a new db.version(n + 1) with the new stores and an upgrade
// function. Never edit a version that has shipped; browsers already hold data in it.

import Dexie from 'dexie'
import type { Table } from 'dexie'
import type { Day, Result } from '../../core/scheduler.ts'
import type { ScriptOptions } from '../../core/script.ts'
import type { WorkFile } from '../../core/schema.ts'

export const DB_NAME = 'utenat'

/** Settings the person chooses: voice, text size, last backup, and so on. */
export interface SettingRow {
  key: string
  value: unknown
}

/** One of the person's own texts, stored as a full work. Never leaves the browser except in a backup. */
export interface TextRow {
  id: string
  title: string
  author: string
  created: string
  file: WorkFile
  // Not indexed, so adding them needed no schema version; absent from texts added before.
  /** Exactly what was typed or uploaded. */
  raw?: string
  /** How it is read as a script, if it is one. */
  script?: ScriptOptions
  /** The next word id number never used in this text, once it has been edited. */
  nextId?: number
}

/** A range to learn. */
export interface PassageRow {
  id: string
  workId: string
  /** First and last word ids, inclusive. */
  from: string
  to: string
  sourceVersion: string
  title: string
  created: string
  /**
   * The speaker index whose lines are learned; other speakers' lines are cues. Not
   * indexed, so adding it needed no schema version.
   */
  speaker?: number
}

/** Your note on some words: tied to them by their word ids, so it survives a rebuild. */
export interface NoteRow {
  id: string
  workId: string
  /** First and last word ids, inclusive. */
  from: string
  to: string
  sourceVersion: string
  text: string
  created: string
  updated: string
}

/** Your own stress marks for one verse line, where they differ from the suggestion. */
export interface ScansionRow {
  /** "<workId>|<first word id of the line>" */
  key: string
  workId: string
  /** Packed marks (core/scansion.ts): words separated by ".", w weak, S strong, "-" none. */
  marks: string
  updated: string
}

/** One line of your own reading of a passage (phase 2, My voice). */
export interface RecordingRow {
  id: string
  passageId: string
  /** The first and last word ids of the line or unit recorded. */
  from: string
  to: string
  audio: Blob
  mime: string
  ms: number
  created: string
}

/** Something you asked about some words, and the answer (phase 3). An empty question is the modern meaning itself. */
export interface ConfusionRow {
  id: string
  workId: string
  /** First and last word ids, inclusive. */
  from: string
  to: string
  sourceVersion: string
  question: string
  answer: string
  model: string
  created: string
}

/** A named stretch inside a passage. */
export interface BeatRow {
  id: string
  passageId: string
  name: string
  from: string
  to: string
  order: number
}

/** The review state of one drill unit. One per unit, shared by every passage that contains it. */
export interface ReviewRow {
  workId: string
  /** First and last word ids of the unit (core/ranges.ts, unitKey). */
  unitKey: string
  box: number
  due: Day
  last: Day | null
  sourceVersion: string
}

// 'build' added in phase 2; not indexed, so no schema version.
export type DrillMode = 'read' | 'hide' | 'recite' | 'review' | 'build'

/** One unit, one drill run: the history the trouble-spot bar reads. */
export interface ResultRow {
  id?: number
  workId: string
  unitKey: string
  passageId: string
  mode: DrillMode
  result: Result
  day: Day
  at: string
}

export class UtenatDB extends Dexie {
  settings!: Table<SettingRow, string>
  texts!: Table<TextRow, string>
  passages!: Table<PassageRow, string>
  beats!: Table<BeatRow, string>
  reviews!: Table<ReviewRow, [string, string]>
  results!: Table<ResultRow, number>
  notes!: Table<NoteRow, string>
  scansion!: Table<ScansionRow, string>
  recordings!: Table<RecordingRow, string>
  confusions!: Table<ConfusionRow, string>

  constructor(name = DB_NAME) {
    super(name)
    this.version(1).stores({
      settings: 'key',
      texts: 'id',
      passages: 'id, workId',
      beats: 'id, passageId',
      reviews: '[workId+unitKey], workId, due',
      results: '++id, [workId+unitKey], day, passageId',
    })
    // Version 2 adds notes (approved 2026-11-28); everything else is unchanged.
    this.version(2).stores({ notes: 'id, workId' })
    // Version 3 adds your stress-mark edits and your recordings (approved 2026-11-28).
    this.version(3).stores({ scansion: 'key, workId', recordings: 'id, passageId' })
    // Version 4 adds saved questions (approved 2026-11-28).
    this.version(4).stores({ confusions: 'id, workId' })
  }
}
