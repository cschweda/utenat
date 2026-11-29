import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { keepIds } from '../../core/edit.ts'
import { importText } from '../../core/import.ts'
import { toStored, unitKey } from '../../core/ranges.ts'
import { loadWork } from '../../core/work.ts'
import { addBackup, makeBackup, parseBackup, restoreBackup } from '../../app/storage/backup.ts'
import { UtenatDB } from '../../app/storage/db.ts'
import type { TextRow } from '../../app/storage/db.ts'
import { editText, recordResult, savePassage, saveText, TextChangedError } from '../../app/storage/repo.ts'
import utenat from '../../utenat.config.ts'

const RAW = 'The first line.\nThe second line here.\nA third, and last.'
const row = (raw: string, old?: TextRow): TextRow => {
  const k = old ? keepIds(loadWork(old.file), old.nextId) : undefined
  const file = importText(raw, { id: 'mine/abcdefgh', title: 'T', author: '', version: raw, ids: k?.ids }, utenat.mine)
  return { id: 'abcdefgh', title: 'T', author: '', created: '2026', file, raw, ...(k ? { nextId: k.next() } : {}) }
}
let db: UtenatDB
let n = 0
beforeEach(async () => {
  db = new UtenatDB(`edit-${n++}`)
  await db.open()
})
afterEach(() => db.delete())

async function learned() {
  const r = row(RAW)
  await saveText(db, r)
  const w = loadWork(r.file)
  const all = await savePassage(db, toStored(w, 0, w.tokens.id.length - 1), 'All')
  const last = await savePassage(db, toStored(w, w.file.lines[2]![3], w.file.lines[2]![4]), 'Last')
  for (let u = 0; u < 3; u++) await recordResult(db, { workId: 'mine/abcdefgh', unitKey: unitKey(w, u), passageId: all.id, mode: 'recite', result: 'clean', sourceVersion: RAW, day: '2026-12-01' })
  const id = (u: number, end: 0 | 1) => w.tokens.id[w.file.units[u]![end]]!
  for (const u of [0, 1, 2]) await db.recordings.add({ id: `r${u}`, passageId: u === 2 ? last.id : all.id, from: id(u, 0), to: id(u, 1), audio: new Blob(['x']), mime: 'audio/webm', ms: 1, created: '2026' })
  await db.notes.add({ id: 'n', workId: 'mine/abcdefgh', from: id(1, 0), to: id(1, 1), sourceVersion: RAW, text: 'x', created: '2026', updated: '2026' })
  return { r, w, all, last }
}

describe('saving an edited text', () => {
  it('moves everything made from it along, and removes only what has no words left', async () => {
    const { r, all, last } = await learned()
    const now = row('Before.\nThe first line!\nThe second line here.', r)
    await editText(db, RAW, now)
    expect((await db.texts.get('abcdefgh'))!.raw).toBe(now.raw)
    expect(await db.passages.get(last.id)).toBeUndefined()
    const p = (await db.passages.get(all.id))!
    const nw = loadWork(now.file)
    expect(nw.text(nw.indexOf(p.from)!, nw.indexOf(p.to)!)).toBe('The first line! The second line here.')
    // Shortened, so its page says to check it.
    expect(p.sourceVersion).toBe(RAW)
    expect((await db.notes.get('n'))!.sourceVersion).toBe(now.file.work.source.sha256)
    expect((await db.recordings.toArray()).map(x => x.id).sort()).toEqual(['r0', 'r1'])
    expect((await db.reviews.toArray()).map(x => x.unitKey).sort()).toEqual([unitKey(nw, 1), unitKey(nw, 2)].sort())
  })
  it('a line’s progress and history follow a change of its punctuation', async () => {
    const { r, w } = await learned()
    const before = (await db.reviews.get(['mine/abcdefgh', unitKey(w, 0)]))!
    const now = row(RAW.replace('line.', 'line'), r)
    await editText(db, RAW, now)
    const key = unitKey(loadWork(now.file), 0)
    expect(key).not.toBe(unitKey(w, 0))
    expect(await db.reviews.get(['mine/abcdefgh', key])).toEqual({ ...before, unitKey: key })
    expect(await db.results.where('[workId+unitKey]').equals(['mine/abcdefgh', key]).count()).toBe(1)
  })
  it('is refused, changing nothing, if the text changed meanwhile', async () => {
    const { r } = await learned()
    await editText(db, RAW, row(`${RAW}\nMore.`, r))
    const kept = await db.texts.get('abcdefgh')
    await expect(editText(db, RAW, row('Other.', r))).rejects.toThrow(TextChangedError)
    expect(await db.texts.get('abcdefgh')).toEqual(kept)
    expect(await db.passages.count()).toBe(2)
  })
  it('is all or nothing', async () => {
    const { r } = await learned()
    db.texts.hook('updating', () => { throw new Error('full') })
    await expect(editText(db, RAW, row('The first line.', r))).rejects.toThrow()
    expect([await db.passages.count(), await db.recordings.count(), (await db.texts.get('abcdefgh'))!.raw]).toEqual([2, 3, RAW])
  })
})

describe('an edited text in backups', () => {
  it('keeps what was typed, how it is read, and its next id; drops what is malformed', async () => {
    const r = { ...row(RAW), script: { names: ['ANNA'], stage: true }, nextId: 900 }
    await saveText(db, r)
    const b = parseBackup(JSON.stringify(await makeBackup(db)))
    const other = new UtenatDB(`edit-b-${n}`)
    await restoreBackup(other, b)
    expect(await other.texts.toArray()).toEqual([r])
    Object.assign(b.tables.texts[0] as object, { raw: 7, script: { names: [1], stage: 'x' }, nextId: -4 })
    await restoreBackup(other, b)
    expect(Object.keys((await other.texts.toArray())[0]!).sort()).toEqual(['author', 'created', 'file', 'id', 'title'])
  })
  it('two copies edited apart: nothing is tied to another word that has the same id', async () => {
    const r = row('One.')
    const mine = row('One.\nmine', r)
    const theirs = row('One.\ntheirs', r)
    await saveText(db, theirs)
    const tw = loadWork(theirs.file)
    const id = tw.tokens.id.at(-1)!
    for (const [k, w] of [['bad', id], ['good', tw.tokens.id[0]!]] as const) await db.notes.add({ id: k, workId: 'mine/abcdefgh', from: w, to: w, sourceVersion: 'x', text: 'x', created: '2026', updated: '2026' })
    const other = new UtenatDB(`edit-c-${n}`)
    await saveText(other, mine)
    expect(loadWork(mine.file).tokens.id.at(-1)).toBe(id)
    expect(await addBackup(other, parseBackup(JSON.stringify(await makeBackup(db))))).toMatchObject({ notes: 1, skipped: 1 })
    expect((await other.notes.toArray()).map(x => x.id)).toEqual(['good'])
  })
})
