import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { importText } from '../../core/import.ts'
import { toStored, unitKey } from '../../core/ranges.ts'
import { loadWork, unitsWithin } from '../../core/work.ts'
import { addBackup, backupDue, backupFileName, BackupError, makeBackup, markBackedUp, parseBackup, restoreBackup, summarize, themeOf } from '../../app/storage/backup.ts'
import { UtenatDB } from '../../app/storage/db.ts'
import { addBeat, recordResult, savePassage, saveText, setSetting } from '../../app/storage/repo.ts'
import utenat from '../../utenat.config.ts'

const work = loadWork(JSON.parse(readFileSync('libraries/shakespeare/macbeth.json', 'utf8')))
const a = work.line('1.7.1')!
const units = unitsWithin(work, a[3], work.line('1.7.3')![4]).map(u => unitKey(work, u))

let db: UtenatDB
let other: UtenatDB
let n = 0
beforeEach(async () => {
  db = new UtenatDB(`backup-a-${n}`)
  other = new UtenatDB(`backup-b-${n++}`)
  await Promise.all([db.open(), other.open()])
})
afterEach(async () => {
  db.close()
  other.close()
  await Promise.all([db.delete(), other.delete()])
})

async function fill(target: UtenatDB) {
  const file = importText('My own line.\nAnother.', { id: 'mine/abcdefgh', title: 'Mine', author: 'Me', version: 'v' }, utenat.mine)
  await saveText(target, { id: 'abcdefgh', title: 'Mine', author: 'Me', created: '2026-11-01T00:00:00Z', file })
  const p = await savePassage(target, toStored(work, a[3], work.line('1.7.3')![4]), 'If it were done', 2)
  await addBeat(target, p.id, 'w0066730', 'The deed')
  await recordResult(target, { workId: work.file.work.id, unitKey: units[0]!, passageId: p.id, mode: 'recite', result: 'prompted', sourceVersion: work.sourceVersion, day: '2026-11-01' })
  await setSetting(target, 'textScale', 1.2)
}

describe('backups', () => {
  it('carries everything to another browser exactly, through a file', async () => {
    await fill(db)
    const file = JSON.stringify(await makeBackup(db))
    const b = parseBackup(file)
    expect(summarize(b)).toMatchObject({ texts: 1, passages: 1, results: 1 })
    await restoreBackup(other, b)
    for (const t of ['texts', 'passages', 'beats', 'reviews', 'results'] as const) {
      expect(await other.table(t).toArray(), t).toEqual(await db.table(t).toArray())
    }
    expect((await other.settings.get('textScale'))?.value).toBe(1.2)
  })

  it('restores rows held in reactive proxies, as a page’s state would hold them', async () => {
    await fill(db)
    const b = await makeBackup(db)
    const proxied = { ...b, tables: Object.fromEntries(Object.entries(b.tables).map(([t, rows]) => [t, rows.map(r => new Proxy(r as object, {}))])) } as typeof b
    await restoreBackup(other, proxied)
    expect(await other.passages.count()).toBe(1)
  })

  it('replaces what was in the browser rather than mixing it in', async () => {
    await fill(other)
    await savePassage(other, toStored(work, a[3], a[4]), 'Extra')
    const empty = await makeBackup(db)
    await restoreBackup(other, empty)
    expect(await other.passages.count()).toBe(0)
    expect(await other.texts.count()).toBe(0)
  })

  it('refuses files that are not backups, are incomplete, or come from a newer version', () => {
    expect(() => parseBackup('not json')).toThrow(BackupError)
    expect(() => parseBackup('{"app":"other","tables":{}}')).toThrow('not a Utenat backup')
    expect(() => parseBackup(JSON.stringify({ app: 'utenat', format: 1, tables: { settings: [] } }))).toThrow('incomplete')
    expect(() => parseBackup(JSON.stringify({ app: 'utenat', format: 99, tables: {} }))).toThrow('newer version')
  })

  it('names the file by date', () => {
    expect(backupFileName(new Date(2026, 11, 1))).toBe('utenat-backup-2026-12-01.utenat')
  })

  it('suggests a backup after enough new results, and not right after one', async () => {
    await fill(db)
    expect((await backupDue(db)).due).toBe(true) // a text and a passage, never backed up
    await markBackedUp(db)
    expect((await backupDue(db)).due).toBe(false)
    const p = (await db.passages.toArray())[0]!
    for (let k = 0; k < utenat.backup.promptAfterResults; k++) {
      await recordResult(db, { workId: work.file.work.id, unitKey: units[1]!, passageId: p.id, mode: 'recite', result: 'clean', sourceVersion: work.sourceVersion, day: '2026-11-02' })
    }
    expect(await backupDue(db)).toEqual({ due: true, newResults: utenat.backup.promptAfterResults })
  })

  it('suggests a backup after a week if anything new was saved', async () => {
    await fill(db)
    await markBackedUp(db, new Date('2026-11-01T00:00:00Z'))
    const p = (await db.passages.toArray())[0]!
    await recordResult(db, { workId: work.file.work.id, unitKey: units[1]!, passageId: p.id, mode: 'recite', result: 'clean', sourceVersion: work.sourceVersion, day: '2026-11-02' })
    expect((await backupDue(db, new Date('2026-11-03T00:00:00Z'))).due).toBe(false)
    expect((await backupDue(db, new Date('2026-11-09T00:00:00Z'))).due).toBe(true)
  })

  it('does not include the time of the backup in the backup', async () => {
    await markBackedUp(db)
    const b = await makeBackup(db)
    expect(b.tables.settings.some(r => (r as { key: string }).key === 'lastBackup')).toBe(false)
  })
})

describe('a doctored backup', () => {
  it('cannot pass one of your own texts off as a bundled one', async () => {
    const db = new UtenatDB(`doctored-${Math.random()}`)
    const file = importText('A line.', { id: 'shakespeare/hamlet', title: 'Not Hamlet', author: '', version: 'v' }, utenat.mine)
    Object.assign(file.work, { library: 'shakespeare', kind: 'play' })
    await restoreBackup(db, {
      app: 'utenat', format: 1, schema: 1, exported: new Date().toISOString(),
      tables: { settings: [], texts: [{ id: 'abcdefgh', title: 'Mine', author: '', created: '', file }], passages: [], beats: [], reviews: [], results: [] },
    } as never)
    const row = await db.texts.get('abcdefgh')
    expect(row!.file.work).toMatchObject({ id: 'mine/abcdefgh', library: 'mine', kind: 'text' })
  })
})

describe('a doctored backup’s settings (security audit 2026-11-28, R1)', () => {
  it('cannot switch on online voices, send your own texts, or set impossible values; ordinary settings survive', async () => {
    const db = new UtenatDB(`settings-${Math.random()}`)
    await restoreBackup(db, {
      app: 'utenat', format: 1, schema: 1, exported: new Date().toISOString(),
      tables: {
        settings: [
          { key: 'allowRemoteVoices', value: true },
          { key: 'allowRemoteVoicesMine', value: true },
          { key: 'meaningMine', value: true },
          { key: 'textScale', value: 1000 },
          { key: 'meaningModels', value: { anthropic: 'some-unlisted-model' } },
          { key: 'meaningProvider', value: 'evil' },
          { key: 'sayOnSelect', value: 'yes' },
          { key: '__proto__', value: { polluted: true } },
          { key: 'lineSpacing', value: 1.2 },
          { key: 'meaningProvider', value: 'openai' },
        ],
        texts: [], passages: [], beats: [], reviews: [], results: [],
      },
    } as never)
    const keys = (await db.settings.toArray()).map(r => r.key).filter(k => k !== 'lastBackup').sort()
    expect(keys).toEqual(['lineSpacing', 'meaningProvider'])
    expect((await db.settings.get('meaningProvider'))!.value).toBe('openai')
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})

describe('a backup with a bad date (security audit 2026-11-28, R3)', () => {
  it('is refused before anything in the browser is touched', () => {
    const text = JSON.stringify({ app: 'utenat', format: 1, schema: 1, exported: 'not a date', tables: { settings: [], texts: [], passages: [], beats: [], reviews: [], results: [] } })
    expect(() => parseBackup(text)).toThrow(/no readable date/)
  })
})

describe('the usage count’s check (review of the audit fixes, F3)', () => {
  it('accepts only a dated object of finite counts from zero', async () => {
    const { isUsage } = await import('../../app/storage/backup.ts')
    const ok = { since: '2026-11-28', byModel: { 'anthropic/claude-haiku-5-5': { calls: 1, input: 10, output: 5, cost: 0.0001 } } }
    expect(isUsage(ok)).toBe(true)
    expect(isUsage({ since: '2026-11-28', byModel: {} })).toBe(true)
    expect(isUsage({ ...ok, since: 'yesterday' })).toBe(false)
    expect(isUsage({ ...ok, byModel: [] })).toBe(false)
    expect(isUsage({ ...ok, byModel: 'x' })).toBe(false)
    expect(isUsage({ since: '2026-11-28', byModel: { a: { calls: Infinity, input: 0, output: 0, cost: 0 } } })).toBe(false)
    expect(isUsage({ since: '2026-11-28', byModel: { a: { calls: -1, input: 0, output: 0, cost: 0 } } })).toBe(false)
    expect(isUsage(null)).toBe(false)
  })
})

describe('notes in backups', () => {
  it('a format 1 backup (made before notes) restores, with no notes', async () => {
    const text = JSON.stringify({ app: 'utenat', format: 1, schema: 1, exported: new Date().toISOString(), tables: { settings: [], texts: [], passages: [], beats: [], reviews: [], results: [] } })
    const b = parseBackup(text)
    expect(b.tables.notes).toEqual([])
    const db = new UtenatDB(`format1-${Math.random()}`)
    await restoreBackup(db, b)
    expect(await db.notes.count()).toBe(0)
  })
  it('keeps only well-formed notes', async () => {
    const db = new UtenatDB(`notes-${Math.random()}`)
    const good = { id: 'abcdefgh', workId: 'shakespeare/macbeth', from: 'w0066730', to: 'w0066790', sourceVersion: 'x', text: 'A note.', created: '2026-11-28', updated: '2026-11-28' }
    await restoreBackup(db, { app: 'utenat', format: 2, schema: 2, exported: new Date().toISOString(),
      tables: { settings: [], texts: [], passages: [], beats: [], reviews: [], results: [], notes: [good, { ...good, id: 'bad id!' }, { ...good, id: 'zzzzzzzz', from: '<script>' }, { ...good, id: 'yyyyyyyy', text: 'x'.repeat(30000) }] } } as never)
    expect((await db.notes.toArray()).map(n => n.id)).toEqual(['abcdefgh'])
  })
})

describe('stress-mark edits in backups', () => {
  it('keeps only well-formed edits', async () => {
    const db = new UtenatDB(`scan-${Math.random()}`)
    const good = { key: 'shakespeare/hamlet|w0012340', workId: 'shakespeare/hamlet', marks: 'w.S.w.Sw', updated: '2026-11-28' }
    await restoreBackup(db, { app: 'utenat', format: 3, schema: 3, exported: new Date().toISOString(),
      tables: { settings: [], texts: [], passages: [], beats: [], reviews: [], results: [], notes: [], scansion: [good, { ...good, key: 'other|w1', marks: 'w' }, { ...good, key: 'shakespeare/hamlet|w0012350', marks: '<b>' }] } } as never)
    expect((await db.scansion.toArray()).map(r => r.key)).toEqual(['shakespeare/hamlet|w0012340'])
  })
})

describe('recordings in backups', () => {
  it('carries audio as base64 and restores only well-formed clips', async () => {
    const db = new UtenatDB(`rec-${Math.random()}`)
    await db.recordings.add({ id: 'r1', passageId: 'p1', from: 'w0000010', to: 'w0000090', audio: new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'audio/webm' }), mime: 'audio/webm', ms: 900, created: '2026-11-28' })
    const b = await makeBackup(db)
    const rec = (b.tables.recordings as unknown as { audio: string }[])[0]!
    expect(rec.audio).toBe('AQID+g==')
    const db2 = new UtenatDB(`rec2-${Math.random()}`)
    const bad = { ...rec, id: 'r2', mime: 'text/html' }
    await restoreBackup(db2, JSON.parse(JSON.stringify({ ...b, tables: { ...b.tables, recordings: [rec, bad] } })))
    const rows = await db2.recordings.toArray()
    expect(rows.map(r => r.id)).toEqual(['r1'])
    expect([...new Uint8Array(await rows[0]!.audio.arrayBuffer())]).toEqual([1, 2, 3, 250])
  })
})

describe('saved questions in backups', () => {
  const good = { id: 'c1', workId: 'shakespeare/hamlet', from: 'w0000010', to: 'w0000020', sourceVersion: 'v', question: 'Who?', answer: 'Him.', model: 'm', created: '2026-11-28T00:00:00.000Z' }
  it('round-trips, drops malformed rows and rows about a text it does not hold', async () => {
    const a = new UtenatDB(`conf-${Math.random()}`)
    await a.confusions.add(good)
    const b = JSON.parse(JSON.stringify(await makeBackup(a)))
    expect(b.format).toBe(5)
    b.tables.confusions.push({ ...good, id: 'c2', from: '<b>' }, { ...good, id: 'c3', answer: 7 }, { ...good, id: 'c4', workId: 'mine/none' }, { ...good, id: 'c5', created: 'x' }, { ...good, id: 'c6', workId: '//evil.example' , from: 1 })
    const c = new UtenatDB(`conf2-${Math.random()}`)
    await restoreBackup(c, parseBackup(JSON.stringify(b)))
    expect(await c.confusions.toArray()).toEqual([good])
  })
  it('a format 4 backup, which has none, restores with none', async () => {
    const b = JSON.parse(JSON.stringify(await makeBackup(new UtenatDB(`conf3-${Math.random()}`))))
    b.format = 4
    delete b.tables.confusions
    expect(parseBackup(JSON.stringify(b)).tables.confusions).toEqual([])
  })
})

describe('adding from a backup', () => {
  const dump = async (d: UtenatDB) => Object.fromEntries(await Promise.all(d.tables.map(async t => [t.name, await t.toArray()] as const)))
  const copy = async (d: UtenatDB) => parseBackup(JSON.stringify(await makeBackup(d)))

  it('brings everything into an empty browser, and nothing the second time', async () => {
    await fill(db)
    const b = await copy(db)
    expect(await addBackup(other, b)).toMatchObject({ texts: 1, passages: 1, results: 1, skipped: 0 })
    for (const t of ['texts', 'passages', 'beats', 'reviews', 'results', 'settings'] as const) expect(await other.table(t).toArray(), t).toEqual(await db.table(t).toArray())
    const before = await dump(other)
    expect(await addBackup(other, b)).toEqual({ texts: 0, passages: 0, notes: 0, recordings: 0, questions: 0, results: 0, beats: 0, marks: 0, progress: 0, settings: 0, newer: { progress: 0, notes: 0, marks: 0, recordings: 0 }, differ: 0, skipped: 0 })
    expect(await dump(other)).toEqual(before)
  })

  it('leaves as it is whatever has no newer version in the file', async () => {
    await fill(db)
    const b = await copy(db)
    await addBackup(other, b)
    const p = (await other.passages.toArray())[0]!
    await other.passages.update(p.id, { title: 'Mine now' })
    await other.texts.update('abcdefgh', { title: 'Renamed' })
    await setSetting(other, 'textScale', 0.9)
    const r = (await other.reviews.toArray())[0]!
    await recordResult(other, { workId: r.workId, unitKey: r.unitKey, passageId: p.id, mode: 'recite', result: 'clean', sourceVersion: r.sourceVersion, day: '2026-11-03' })
    const before = await dump(other)
    await addBackup(other, b)
    expect(await dump(other)).toEqual(before)
  })

  it('leaves out what is about words an edited text no longer has, and what is damaged', async () => {
    const v1 = importText('One two three.', { id: 'mine/abcdefgh', title: 'T', author: '', version: 'v1' }, utenat.mine)
    await saveText(db, { id: 'abcdefgh', title: 'T', author: '', created: '2026', file: v1 })
    await db.notes.add({ id: 'n1', workId: 'mine/abcdefgh', from: 'w0000050', to: 'w0000050', sourceVersion: 'v1', text: 'Three', created: '2026', updated: '2026' })
    await db.notes.add({ id: 'n2', workId: 'mine/abcdefgh', from: 'w0000010', to: 'w0000010', sourceVersion: 'v1', text: 'One', created: '2026', updated: '2026' })
    await saveText(other, { id: 'abcdefgh', title: 'T', author: '', created: '2026', file: importText('One', { id: 'mine/abcdefgh', title: 'T', author: '', version: 'v2' }, utenat.mine) })
    const b = await copy(db)
    ;(b.tables.texts as unknown[]).push({ id: 'zzzzzzzz', title: 'Bad', author: '', created: '2026', file: { work: {} } })
    expect(await addBackup(other, b)).toMatchObject({ texts: 0, notes: 1, skipped: 2 })
    expect((await other.notes.toArray()).map(n => n.id)).toEqual(['n2'])
    expect(await other.texts.count()).toBe(1)
  })

  it('brings no consent, key, or passed-off text', async () => {
    const b = await copy(db)
    ;(b.tables.settings as unknown[]).push({ key: 'allowRemoteVoices', value: true }, { key: 'theme', value: 'light' })
    const file = importText('A line.', { id: 'shakespeare/hamlet', title: 'T', author: '', version: 'v' }, utenat.mine)
    Object.assign(file.work, { library: 'shakespeare', kind: 'play' })
    ;(b.tables.texts as unknown[]).push({ id: 'abcdefgh', title: 'T', author: '', created: '2026', file })
    await addBackup(other, b)
    expect(await other.settings.toArray()).toEqual([])
    expect((await other.texts.get('abcdefgh'))!.file.work).toMatchObject({ id: 'mine/abcdefgh', library: 'mine', kind: 'text' })
  })

  it('is all or nothing', async () => {
    await fill(db)
    const b = await copy(db)
    other.results.hook('creating', () => { throw new Error('full') })
    await expect(addBackup(other, b)).rejects.toThrow()
    expect([await other.texts.count(), await other.passages.count()]).toEqual([0, 0])
  })
})

describe('the theme in a backup', () => {
  it('is carried in the file, only if it is a theme, and never in the database', async () => {
    const b = await makeBackup(db, new Date(), { theme: 'contrast' })
    expect(themeOf(b)).toBe('contrast')
    expect(themeOf(await makeBackup(db, new Date(), { theme: 'x"onload' }))).toBeUndefined()
    await restoreBackup(other, b)
    expect(await other.settings.get('theme')).toBeUndefined()
  })
})

describe('a phone and a computer, back and forth', () => {
  const copy = async (d: UtenatDB) => parseBackup(JSON.stringify(await makeBackup(d)))
  const drill = async (d: UtenatDB, u: number, result: 'clean' | 'prompted' | 'missed', day: string) => {
    const p = (await d.passages.toArray())[0]!
    await recordResult(d, { workId: work.file.work.id, unitKey: units[u]!, passageId: p.id, mode: 'recite', result, sourceVersion: work.sourceVersion, day })
  }
  const state = async (d: UtenatDB) => (await d.reviews.toArray()).sort((x, y) => x.unitKey.localeCompare(y.unitKey))
  const facts = async (d: UtenatDB) => (await d.results.toArray()).map(({ id: _id, ...r }) => JSON.stringify(r)).sort()
  const pause = () => new Promise(r => setTimeout(r, 3))

  it('come to the same progress, with nothing drilled on either lost', async () => {
    await fill(db)
    await addBackup(other, await copy(db))
    await drill(db, 0, 'clean', '2026-11-05')
    await pause()
    await drill(other, 0, 'missed', '2026-11-06')
    await drill(other, 1, 'clean', '2026-11-06')
    await pause()
    await drill(db, 2, 'clean', '2026-11-07')
    const [a, b] = [await copy(db), await copy(other)]
    // The later miss is already here; the computer has yet to hear of it.
    expect((await addBackup(other, a)).newer.progress).toBe(0)
    expect((await addBackup(db, b)).newer.progress).toBe(1)
    expect(await state(db)).toEqual(await state(other))
    expect(await facts(db)).toEqual(await facts(other))
    // The miss is the last thing that happened to that line.
    expect((await db.reviews.get([work.file.work.id, units[0]!]))).toMatchObject({ box: 1, last: '2026-11-06' })
    // And once more each way changes nothing.
    const before = await state(db)
    await addBackup(db, await copy(other))
    expect(await state(db)).toEqual(before)
  })
  it('the newer note, stress marks, and recording are kept, whichever way', async () => {
    const note = { id: 'n1', workId: work.file.work.id, from: 'w0066730', to: 'w0066730', sourceVersion: 'v', text: 'old', created: '2026-11-01T00:00:00Z', updated: '2026-11-01T00:00:00Z' }
    const p = await savePassage(db, toStored(work, a[3], a[4]), 'x')
    const clip = { id: 'r1', passageId: p.id, from: 'w0066730', to: 'w0066920', audio: new Blob(['old']), mime: 'audio/webm', ms: 1, created: '2026-11-01T00:00:00Z' }
    const mark = { key: `${work.file.work.id}|w0066730`, workId: work.file.work.id, marks: 'w', updated: '2026-11-01T00:00:00Z' }
    await db.passages.toCollection().each(() => {})
    await other.passages.add(p)
    await db.notes.add(note)
    await db.recordings.add(clip)
    await db.scansion.add(mark)
    await other.notes.add({ ...note, text: 'new', updated: '2026-11-02T00:00:00Z' })
    await other.recordings.add({ ...clip, id: 'r2', audio: new Blob(['newer']), created: '2026-11-02T00:00:00Z' })
    await other.scansion.add({ ...mark, marks: 'S', updated: '2026-11-02T00:00:00Z' })
    const [x, y] = [await copy(db), await copy(other)]
    expect((await addBackup(other, x)).newer).toEqual({ progress: 0, notes: 0, marks: 0, recordings: 0 })
    expect((await addBackup(db, y)).newer).toEqual({ progress: 0, notes: 1, marks: 1, recordings: 1 })
    for (const d of [db, other]) {
      expect((await d.notes.toArray()).map(n => n.text)).toEqual(['new'])
      expect(await Promise.all((await d.recordings.toArray()).map(r => r.audio.text()))).toEqual(['newer'])
      expect((await d.scansion.toArray()).map(r => r.marks)).toEqual(['S'])
    }
  })
  it('a trial run says the same as the real one, and changes nothing', async () => {
    await fill(db)
    await fill(other)
    await drill(db, 1, 'clean', '2026-11-09')
    const b = await copy(db)
    const before = JSON.stringify([await state(other), await facts(other), await other.passages.toArray()])
    const dry = await addBackup(other, b, true)
    expect(JSON.stringify([await state(other), await facts(other), await other.passages.toArray()])).toBe(before)
    expect(await addBackup(other, b)).toEqual(dry)
    expect(dry.results).toBeGreaterThan(0)
  })
  it('a file cannot win by claiming the future, or with values that cannot be', async () => {
    await fill(db)
    await addBackup(other, await copy(db))
    const note = { id: 'n1', workId: work.file.work.id, from: 'w0066730', to: 'w0066730', sourceVersion: 'v', text: 'mine', created: '2026-11-01T00:00:00Z', updated: '2026-11-01T00:00:00Z' }
    await other.notes.add(note)
    const b = await copy(db)
    ;(b.tables.notes as unknown[]).push({ ...note, text: 'theirs', updated: '9999-01-01T00:00:00Z' }, { ...note, text: 'theirs', updated: 'zzzz' })
    const r = (b.tables.reviews as Record<string, unknown>[])[0]!
    ;(b.tables.reviews as unknown[]).push({ ...r, box: 99 }, { ...r, box: 1.5 }, { ...r, due: 'x' }, { ...r, last: 7 })
    const res = (b.tables.results as Record<string, unknown>[])[0]!
    ;(b.tables.results as unknown[]).push({ ...res, at: '9999-01-01T00:00:00Z' }, { ...res, result: 'won' }, { ...res, day: '<b>' })
    const before = await state(other)
    expect((await addBackup(other, b)).skipped).toBe(7)
    expect(await state(other)).toEqual(before)
    expect((await other.notes.get('n1'))!.text).toBe('mine')
  })
  it('for a text edited on one of them, progress on a line whose words differ is not mixed', async () => {
    const at = (raw: string) => importText(raw, { id: 'mine/abcdefgh', title: 'T', author: '', version: raw }, utenat.mine)
    const row = (raw: string) => ({ id: 'abcdefgh', title: 'T', author: '', created: '2026-01-01', file: at(raw) })
    await saveText(db, row('One two three.\nFour five.'))
    await saveText(other, row('One TWO three.\nFour five.'))
    for (const [d, n] of [[db, 2], [other, 1]] as const) {
      const w = loadWork((await d.texts.get('abcdefgh'))!.file)
      for (let u = 0; u < 2; u++) for (let i = 0; i < n; i++) await recordResult(d, { workId: 'mine/abcdefgh', unitKey: unitKey(w, u), passageId: `p${n}`, mode: 'recite', result: 'missed', sourceVersion: 'v', day: `2026-11-0${i + 1}` })
    }
    const got = await addBackup(other, await copy(db))
    expect(got.differ).toBe(1)
    const w = loadWork((await other.texts.get('abcdefgh'))!.file)
    expect(await other.results.where('[workId+unitKey]').equals(['mine/abcdefgh', unitKey(w, 0)]).count()).toBe(1)
    expect(await other.results.where('[workId+unitKey]').equals(['mine/abcdefgh', unitKey(w, 1)]).count()).toBe(3)
  })
})

describe('a tampered or damaged file (security review, 29 November 2026, B1 to B4)', () => {
  const copy = async (d: UtenatDB) => parseBackup(JSON.stringify(await makeBackup(d)))
  const W = work.file.work.id
  const note = { id: 'n1', workId: W, from: 'w0066730', to: 'w0066730', sourceVersion: 'v', text: 'mine', created: '2026-11-01T00:00:00Z', updated: '2026-11-01T00:00:00Z' }

  it('B1: progress nothing in its history explains does not replace what is here', async () => {
    await fill(db)
    await addBackup(other, await copy(db))
    const before = (await other.reviews.toArray())[0]!
    const b = await copy(db)
    const r = (b.tables.reviews as Record<string, unknown>[])[0]!
    const res = (b.tables.results as Record<string, unknown>[])[0]!
    ;(b.tables.results as unknown[]).push({ ...res, result: 'clean', day: '2026-11-01', at: new Date().toISOString() })
    Object.assign(r, { box: 5, due: '2026-11-22', last: '2026-11-01' })
    await addBackup(other, b)
    expect((await other.reviews.get([W, before.unitKey]))!.box).toBeLessThanOrEqual(before.box)
  })
  it('B1: days that are not days, or are far in the future, are refused', async () => {
    await fill(db)
    const base = await copy(db)
    for (const bad of [{ due: '9999-12-31' }, { last: '9999-12-31' }, { due: '2026-99-99' }, { last: '2026-02-30' }, { due: '2040-01-01' }]) {
      const target = new UtenatDB(`bad-${Math.random()}`)
      const b = JSON.parse(JSON.stringify(base))
      Object.assign(b.tables.reviews[0], bad)
      await addBackup(target, b)
      expect(await target.reviews.count(), JSON.stringify(bad)).toBe(0)
    }
    const b = JSON.parse(JSON.stringify(base))
    b.tables.results[0].day = '9999-12-31'
    const target = new UtenatDB(`bad-${Math.random()}`)
    await addBackup(target, b)
    expect(await target.results.count()).toBe(0)
  })
  it('B2: a recording never replaces another line’s by taking its id', async () => {
    const p = await savePassage(db, toStored(work, a[3], a[4]), 'x')
    const clip = { id: 'r1', passageId: p.id, from: 'w0066730', to: 'w0066920', audio: new Blob(['mine']), mime: 'audio/webm', ms: 1, created: '2026-11-01T00:00:00Z' }
    const second = { ...clip, id: 'r2', from: 'w0066750', audio: new Blob(['second']) }
    await db.recordings.bulkAdd([clip, second])
    const b = await copy(db)
    // A newer clip of the second line that carries the first line's id.
    b.tables.recordings = [{ ...(b.tables.recordings[1] as object), id: 'r1', created: '2026-11-02T00:00:00Z' }]
    await addBackup(db, b)
    const rows = await db.recordings.toArray()
    expect(rows.map(r => r.from).sort()).toEqual(['w0066730', 'w0066750'])
    expect(await rows.find(r => r.from === 'w0066730')!.audio.text()).toBe('mine')
  })
  it('B3: a note never replaces one on another text, or other words, by taking its id', async () => {
    await db.notes.add(note)
    for (const bad of [{ workId: 'shakespeare/hamlet' }, { from: 'w0066750', to: 'w0066750' }]) {
      const b = await copy(new UtenatDB(`n-${Math.random()}`))
      b.tables.notes = [{ ...note, ...bad, text: 'theirs', updated: '2026-11-05T00:00:00Z' }]
      await addBackup(db, b)
      expect(await db.notes.toArray()).toEqual([note])
    }
    const b = await copy(new UtenatDB(`n-${Math.random()}`))
    b.tables.notes = [{ ...note, text: 'newer', updated: '2026-11-05T00:00:00Z', created: '2030', sourceVersion: 'z', extra: 'x' }]
    await addBackup(db, b)
    expect(await db.notes.toArray()).toEqual([{ ...note, text: 'newer', updated: '2026-11-05T00:00:00Z' }])
  })
  it('B4: rows of the wrong shape are left out, restored or added, and no page can fail on them', async () => {
    await fill(db)
    const base = await copy(db)
    const count = async (d: UtenatDB) => [await d.texts.count(), await d.passages.count(), await d.beats.count(), await d.reviews.count(), await d.results.count()]
    for (const how of [restoreBackup, addBackup]) {
      const b = JSON.parse(JSON.stringify(base))
      for (const t of ['texts', 'passages', 'beats', 'reviews', 'results']) {
        const good = b.tables[t][0]
        b.tables[t].push(null, 7, 'x', [], {}, ...Object.keys(good).filter(k => !['speaker', 'file'].includes(k)).flatMap(k => [{ ...good, id: t === 'results' ? 99 : 'zzzzzzzz', [k]: null }, { ...good, id: t === 'results' ? 98 : 'yyyyyyyy', [k]: { a: 1 } }]).filter(r => !(t === 'results' && (r.id === null || typeof r.id === 'object')) && !(t === 'reviews' && r.last === null)))
      }
      const target = new UtenatDB(`shape-${Math.random()}`)
      await how(target, b)
      expect(await count(target)).toEqual([1, 1, 1, 1, 1])
      const { troubleSteps } = { troubleSteps: await import('../../app/storage/repo.ts') }
      await expect(troubleSteps.troubleFor(target, W, units[0]!)).resolves.toBeGreaterThanOrEqual(0)
    }
  })
  it('B4: a damaged row already stored does not stop trouble spots being counted', async () => {
    await fill(db)
    await db.results.add({ ...(await db.results.toArray())[0]!, id: undefined, at: undefined } as never)
    const repo = await import('../../app/storage/repo.ts')
    await expect(repo.troubleByUnit(db, W)).resolves.toBeInstanceOf(Map)
  })
})

describe('files damaged at random', () => {
  it('never change or remove what only this browser decides, never fail half-way, and leave every row readable', async () => {
    let x = 99
    const r = (n: number) => (x = (x * 48271) % 2147483647) % n
    const junk = () => ([null, 0, -1, 1e308, '', 'x', '9999-12-31', '2026-99-99', 'w0066730', '__proto__', [], {}, true, 'shakespeare/hamlet', 'mine/abcdefgh', 'n1', 'r1'] as unknown[])[r(17)]
    await fill(db)
    const p = (await db.passages.toArray())[0]!
    await db.notes.add({ id: 'n1', workId: work.file.work.id, from: 'w0066730', to: 'w0066730', sourceVersion: 'v', text: 'x', created: '2026-11-01T00:00:00Z', updated: '2026-11-01T00:00:00Z' })
    await db.recordings.add({ id: 'r1', passageId: p.id, from: 'w0066730', to: 'w0066920', audio: new Blob(['x']), mime: 'audio/webm', ms: 1, created: '2026-11-01T00:00:00Z' })
    const base = JSON.stringify(await makeBackup(db))
    await addBackup(other, parseBackup(base))
    const fixed = async (d: UtenatDB) => JSON.stringify(await Promise.all([d.texts, d.passages, d.beats, d.confusions].map(t => (t as { toArray: () => Promise<unknown[]> }).toArray())))
    const was = await fixed(other)
    const ids = async () => [(await other.notes.toArray()).map(n => `${n.id}|${n.workId}|${n.from}|${n.to}`), (await other.recordings.toArray()).map(c => `${c.passageId}|${c.from}|${c.to}`)]
    const before = await ids()
    const repo = await import('../../app/storage/repo.ts')
    for (let k = 0; k < 400; k++) {
      const b = JSON.parse(base) as { tables: Record<string, Record<string, unknown>[]> }
      for (let m = 0; m <= r(4); m++) {
        const t = Object.keys(b.tables)[r(10)]!
        const rows = b.tables[t]!
        const row = rows.find(v => !!v && typeof v === 'object' && Object.keys(v).length)
        if (!row) b.tables[t]!.push(junk() as never)
        else if (r(4) === 0) b.tables[t]!.push(junk() as never)
        else {
          // A field of the row, or, now and then, one inside it (a text's lines, its tokens).
          let at = row
          let key = Object.keys(at)[r(Object.keys(at).length)]!
          while (r(2) && at[key] && typeof at[key] === 'object' && Object.keys(at[key] as object).length) {
            at = at[key] as Record<string, unknown>
            key = Object.keys(at)[r(Object.keys(at).length)]!
          }
          if (r(6)) at[key] = junk()
          else if (!Array.isArray(at)) delete at[key]
        }
      }
      let parsed
      try {
        parsed = parseBackup(JSON.stringify(b))
      }
      catch (e) {
        expect(e).toBeInstanceOf(BackupError)
        continue
      }
      const dry = await addBackup(other, parsed, true)
      expect(await addBackup(other, parsed)).toEqual(dry)
      // What was here is all still here (rows may have been added beside it).
      const now = JSON.parse(await fixed(other)) as unknown[][]
      ;(JSON.parse(was) as unknown[][]).forEach((rows, t) => rows.forEach(row => expect(now[t]!.map(v => JSON.stringify(v))).toContain(JSON.stringify(row))))
      const after = await ids()
      before.forEach((list, t) => list.forEach(id => expect(after[t]).toContain(id)))
      const fresh = new UtenatDB(`fuzz-${k}-${n}`)
      await restoreBackup(fresh, parsed).catch(() => {})
      for (const d of [other, fresh]) {
        await repo.listTexts(d)
        await repo.troubleByUnit(d, work.file.work.id)
        await repo.notesFor(d, work.file.work.id)
        await repo.dueReviews(d, work.file.work.id)
      }
      await fresh.delete()
    }
  }, 120_000)
})

describe('a tampered or damaged file, the second review (B6 to B8)', () => {
  const copy = async (d: UtenatDB) => parseBackup(JSON.stringify(await makeBackup(d)))
  const W = work.file.work.id
  it('B6: an unexplained lower box cannot carry a far day with it, or undo what is explained here', async () => {
    const { mergeProgress, replay } = await import('../../core/merge.ts')
    const at = (d: string) => ({ result: 'clean' as const, day: d, at: `${d}T10:00:00Z`, passageId: 'p', mode: 'recite' })
    const done = [at('2026-11-01'), at('2026-11-02'), at('2026-11-06')]
    const ours = replay(done, utenat.drills)!
    expect(mergeProgress(ours, done, { box: 1, due: '2026-12-19', last: '2026-11-28' }, [], utenat.drills)).toEqual(ours)
    // Neither explained: the smaller box, the earlier day, and no later than that box allows.
    const m = mergeProgress({ box: 4, due: '2026-11-20', last: '2026-11-13' }, [], { box: 2, due: '2026-12-19', last: '2026-11-28' }, [], utenat.drills)
    expect(m).toEqual({ box: 2, due: '2026-11-20', last: '2026-11-28' })
    expect(mergeProgress({ box: 2, due: '2026-12-19', last: '2026-11-28' }, [], { box: 4, due: '2026-12-19', last: '2026-11-13' }, [], utenat.drills).due).toBe('2026-11-29')
  })
  it('B7: a text that cannot be read is left out, restored or added, and one stored already stops nothing', async () => {
    await fill(db)
    const base = await copy(db)
    const file = (base.tables.texts[0] as { file: Record<string, unknown> }).file
    const bad: unknown[] = [{ work: {} }, { ...file, lines: [] }, { ...file, lines: [null] }, { ...file, lines: [['1', 1, 'v', 0, 99_999, 0, 0, 0]] }, { ...file, units: [[5, 1]] }, { ...file, units: [[0, 'x']] },
      { ...file, speeches: [[9, 0, 1]] }, { ...file, speakers: [null] }, { ...file, tok: { ...(file.tok as object), t: [] } }, { ...file, tok: { ...(file.tok as object), k: 'zzz', id: [1, 2, 3] } }, { ...file, sections: [] }, { ...file, marks: [7] },
      { ...file, stage: [['a', 'b', -1, 2, 0]] }, { ...file, work: { ...(file.work as object), source: null } }, { ...file, lines: Array.from({ length: 5000 }, (_, i) => [String(i), i, 'v', 0, 5, 0, 0, 0]) }]
    for (const f of bad) {
      for (const how of [restoreBackup, addBackup]) {
        const b = JSON.parse(JSON.stringify(base))
        b.tables.texts[0].file = f
        const target = new UtenatDB(`unread-${Math.random()}`)
        await how(target, b)
        expect(await target.texts.count(), JSON.stringify(f).slice(0, 120)).toBe(0)
      }
    }
    await other.texts.add({ id: 'abcdefgh', title: 'x', author: '', created: '2026', file: { work: {} } } as never)
    await expect(addBackup(other, base)).resolves.toMatchObject({ passages: 1 })
  })
  it('B8: restoring too keeps days and boxes within what they can be', async () => {
    await fill(db)
    const base = await copy(db)
    for (const bad of [{ due: '9999-12-31' }, { last: '9999-12-31', due: '9999-12-31' }, { box: 90 }]) {
      const b = JSON.parse(JSON.stringify(base))
      Object.assign(b.tables.reviews[0], bad)
      const target = new UtenatDB(`clamp-${Math.random()}`)
      await restoreBackup(target, b)
      const r = (await target.reviews.toArray())[0]!
      expect(r.due <= '2030-01-01' && r.last! <= '2030-01-01', JSON.stringify(r)).toBe(true)
      expect(r.box).toBeLessThanOrEqual(utenat.drills.reviewIntervalsDays.length)
    }
    const b = JSON.parse(JSON.stringify(base))
    Object.assign(b.tables.results[0], { day: '9999-12-31' })
    const target = new UtenatDB(`clamp-${Math.random()}`)
    await restoreBackup(target, b)
    expect(await target.results.count()).toBe(0)
    expect(W).toBeTruthy()
  })
})

describe('what the link review found', () => {
  const rows = async (d: UtenatDB) => Object.fromEntries(await Promise.all(d.tables.map(async t => [t.name, await t.toArray()])))

  it('counts everything it would add: whatever is added alone, it says so', async () => {
    await fill(db)
    const p = (await db.passages.toArray())[0]!
    await db.scansion.add({ key: `${work.file.work.id}|${p.from}`, workId: work.file.work.id, marks: 'w', updated: '2026-11-01T00:00:00Z' } as never)
    const all = await makeBackup(db)
    for (const t of ['beats', 'scansion', 'reviews', 'settings', 'results'] as const) {
      for (const x of other.tables) await x.clear()
      await other.passages.bulkAdd(all.tables.passages as never)
      await other.texts.bulkAdd(all.tables.texts as never)
      const empty = Object.fromEntries(Object.keys(all.tables).map(k => [k, [] as unknown[]]))
      const b = { ...all, tables: { ...empty, [t]: all.tables[t] } } as typeof all
      const before = JSON.stringify(await rows(other))
      const a = await addBackup(other, b)
      expect(JSON.stringify(await rows(other)), t).not.toBe(before)
      expect(a.texts + a.passages + a.notes + a.recordings + a.questions + a.results + a.beats + a.marks + a.progress + a.settings, t).toBeGreaterThan(0)
    }
  })

  it('never lets an empty note take the place of one with words in it', async () => {
    const note = { id: 'n1', workId: work.file.work.id, from: 'w0066730', to: 'w0066730', sourceVersion: 'v', text: 'Mine', created: '2026-11-01T00:00:00Z', updated: '2026-11-01T00:00:00Z' }
    await other.notes.add(note as never)
    const b = await makeBackup(db)
    b.tables.notes = [{ ...note, text: ' ', updated: new Date().toISOString() }]
    const a = await addBackup(other, b)
    expect((await other.notes.get('n1'))?.text).toBe('Mine')
    expect(a.newer.notes).toBe(0)
  })

  it('takes a line with very many results, and a review given twice only once, without stalling', async () => {
    const b = await makeBackup(db)
    const id = work.file.work.id
    const at = Date.parse('2026-11-01T00:00:00Z')
    b.tables.results = Array.from({ length: 20_000 }, (_, k) => ({ workId: id, unitKey: units[0]!, passageId: 'p', mode: 'recite', result: 'clean', day: '2026-11-01', at: new Date(at + k).toISOString() }))
    b.tables.reviews = Array.from({ length: 2000 }, (_, k) => ({ workId: id, unitKey: units[0]!, box: 1 + (k % 3), due: '2026-11-01', last: '2026-11-01', sourceVersion: 'v' }))
    const from = performance.now()
    const a = await addBackup(other, b, true)
    expect(a.progress + a.newer.progress).toBe(1)
    expect(performance.now() - from).toBeLessThan(8000)
  }, 60_000)

  it('refuses settings named after what every object has, without refusing the backup', async () => {
    const b = await makeBackup(db)
    b.tables.settings = [{ key: 'meaningProvider', value: 'toString' }, { key: 'meaningModels', value: { constructor: 'x' } }, { key: 'textScale', value: 1.1 }]
    expect((await addBackup(other, b)).settings).toBe(1)
    expect((await other.settings.toArray()).map(r => r.key)).toEqual(['textScale'])
  })
})
