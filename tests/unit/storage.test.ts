import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { addDays } from '../../core/scheduler.ts'
import { toStored, unitKey } from '../../core/ranges.ts'
import { loadWork, unitsWithin } from '../../core/work.ts'
import { UtenatDB } from '../../app/storage/db.ts'
import {
  dueReviews, getSetting, passageMemorized, passagesFor, progressFor, recordResult,
  reviewStates, savePassage, setSetting, troubleFor,
} from '../../app/storage/repo.ts'
import utenat from '../../utenat.config.ts'

const work = loadWork(JSON.parse(readFileSync('libraries/shakespeare/macbeth.json', 'utf8')))
const a = work.line('1.7.1')!
const b = work.line('1.7.7')!
const units = unitsWithin(work, a[3], b[4]).map(u => unitKey(work, u))
const workId = work.file.work.id
const D = '2026-12-01'

let db: UtenatDB
let n = 0
beforeEach(async () => {
  db = new UtenatDB(`utenat-test-${n++}`)
  await db.open()
})
afterEach(async () => {
  db.close()
  await db.delete()
})

describe('storage', () => {
  it('opens with schema version 1 and the six approved tables', () => {
    expect(db.verno).toBe(1)
    expect(db.tables.map(t => t.name).sort()).toEqual(['beats', 'passages', 'results', 'reviews', 'settings', 'texts'])
  })

  it('saves a passage by word id with its source version, and lists it for the work', async () => {
    const p = await savePassage(db, toStored(work, a[3], b[4]), 'If it were done')
    expect(p).toMatchObject({ workId, from: 'w0066730', sourceVersion: work.sourceVersion })
    expect((await passagesFor(db, workId)).map(x => x.id)).toEqual([p.id])
    expect(await progressFor(db, workId)).toEqual({ passages: 1 })
  })

  it('treats a unit never drilled as fresh and due', async () => {
    expect(await reviewStates(db, workId, units.slice(0, 1), D)).toEqual([{ box: 1, due: D, last: null }])
  })

  it('records a result and moves the review box in one step', async () => {
    const p = await savePassage(db, toStored(work, a[3], b[4]), 'p')
    const row = await recordResult(db, { workId, unitKey: units[0]!, passageId: p.id, mode: 'recite', result: 'clean', sourceVersion: work.sourceVersion, day: D })
    expect(row).toMatchObject({ box: 2, due: addDays(D, utenat.drills.reviewIntervalsDays[1]!), last: D })
    expect(await db.results.count()).toBe(1)
    expect((await reviewStates(db, workId, units.slice(0, 1), D))[0]!.box).toBe(2)
  })

  it('keeps one review state per unit across passages', async () => {
    const p1 = await savePassage(db, toStored(work, a[3], b[4]), 'whole')
    const p2 = await savePassage(db, toStored(work, a[3], a[4]), 'first line')
    await recordResult(db, { workId, unitKey: units[0]!, passageId: p1.id, mode: 'recite', result: 'clean', sourceVersion: work.sourceVersion, day: D })
    await recordResult(db, { workId, unitKey: units[0]!, passageId: p2.id, mode: 'recite', result: 'missed', sourceVersion: work.sourceVersion, day: D })
    expect(await db.reviews.count()).toBe(1)
    expect((await reviewStates(db, workId, units.slice(0, 1), D))[0]!.box).toBe(1)
  })

  it('lights the trouble-spot bar from recorded prompts and misses', async () => {
    const p = await savePassage(db, toStored(work, a[3], b[4]), 'p')
    for (const result of ['prompted', 'missed', 'clean'] as const) {
      await recordResult(db, { workId, unitKey: units[1]!, passageId: p.id, mode: 'recite', result, sourceVersion: work.sourceVersion, day: D })
    }
    expect(await troubleFor(db, workId, units[1]!)).toBe(2)
    expect(await troubleFor(db, workId, units[2]!)).toBe(0)
  })

  it('says when a passage is memorized, and lists what is due', async () => {
    const p = await savePassage(db, toStored(work, a[3], a[4]), 'one line')
    const key = units[0]!
    let day = D
    for (let k = 0; k < utenat.drills.memorizedBox - 1; k++) {
      const row = await recordResult(db, { workId, unitKey: key, passageId: p.id, mode: 'recite', result: 'clean', sourceVersion: work.sourceVersion, day })
      day = row.due
    }
    expect(await passageMemorized(db, workId, [key])).toBe(true)
    expect(await passageMemorized(db, workId, units.slice(0, 2))).toBe(false)
    expect(await dueReviews(db, workId, D)).toEqual([])
    expect((await dueReviews(db, workId, day)).map(r => r.unitKey)).toEqual([key])
  })

  it('stores a reactive object (a Proxy) as plain data', async () => {
    const reactiveLike = new Proxy({ shakespeare: 'us-local' }, {})
    await setSetting(db, 'voiceByLibrary', reactiveLike)
    expect(await getSetting(db, 'voiceByLibrary', {})).toEqual({ shakespeare: 'us-local' })
  })

  it('stores and reads settings, with a fallback', async () => {
    expect(await getSetting(db, 'textScale', 1)).toBe(1)
    await setSetting(db, 'textScale', 1.2)
    expect(await getSetting(db, 'textScale', 1)).toBe(1.2)
  })
})
