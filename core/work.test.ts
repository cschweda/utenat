import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contains, overlaps, resolve, snapToUnits, toStored, unitKey } from './ranges.ts'
import { loadWork, unitsWithin, WorkFormatError } from './work.ts'

const raw = JSON.parse(readFileSync('libraries/shakespeare/macbeth.json', 'utf8'))
const work = loadWork(raw)
const line = (n: string) => work.line(n)!

describe('loadWork', () => {
  it('rejects a file with another schema version, or not a work at all', () => {
    expect(() => loadWork({ ...raw, schema: 99 })).toThrow(WorkFormatError)
    expect(() => loadWork(null)).toThrow(WorkFormatError)
    expect(() => loadWork({ schema: 1 })).toThrow(WorkFormatError)
  })

  it('finds lines, sections, and token ids', () => {
    expect(work.text(line('1.7.1')[3], line('1.7.1')[4])).toBe('If it were done when ’tis done, then ’twere well')
    expect(work.section('1.7')![0]).toBe('1.7')
    expect(work.indexOf('w0066730')).toBe(line('1.7.1')[3])
    expect(work.indexOf('w9999999')).toBeUndefined()
  })

  it('knows which line, speech, and drill unit hold a token', () => {
    const i = line('1.7.1')[3]
    expect(work.file.lines[work.lineAt(i)]![0]).toBe('1.7.1')
    expect(work.file.speakers[work.file.speeches[work.speechAt(i)]![0]]![1]).toBe('MACBETH')
    expect(work.file.units[work.unitAt(i)]).toEqual([line('1.7.1')[3], line('1.7.1')[4]])
  })

  it('reports the stage direction around a token, and none for spoken text', () => {
    const sd = work.file.stage.find(s => s[0] === 'SD 1.2.48.1')!
    expect(work.stageAt(sd[2])).toBe(sd)
    expect(work.stageAt(line('1.7.1')[3])).toBeUndefined()
  })

  it('records the source version saved records are checked against', () => {
    expect(work.sourceVersion).toBe(raw.work.source.sha256)
  })
})

describe('stored ranges', () => {
  const a = line('1.7.1')
  const b = line('1.7.7')

  it('saves by word id and finds the same tokens again', () => {
    const stored = toStored(work, a[3], b[4])
    expect(stored).toMatchObject({ workId: 'shakespeare/macbeth', from: 'w0066730', sourceVersion: work.sourceVersion })
    expect(resolve(work, stored)).toEqual({ ok: true, range: [a[3], b[4]], sameSource: true })
  })

  it('trims spaces off the ends, and puts the ends in order', () => {
    // a[3] + 1 is the space after "If"; the range starts at the next word, "it".
    expect(work.tokens.kind[a[3] + 1]).toBe('s')
    const stored = toStored(work, b[4], a[3] + 1)
    expect(stored.from).toBe('w0066750')
    expect(stored.to).toBe(work.tokens.id[b[4]])
  })

  it('still resolves against a rebuilt source, and says the source changed', () => {
    const stored = { ...toStored(work, a[3], b[4]), sourceVersion: 'older' }
    expect(resolve(work, stored)).toMatchObject({ ok: true, sameSource: false })
  })

  it('fails clearly for another work or a word that no longer exists', () => {
    const stored = toStored(work, a[3], b[4])
    expect(resolve(work, { ...stored, workId: 'shakespeare/hamlet' })).toEqual({ ok: false, reason: 'other-work' })
    expect(resolve(work, { ...stored, to: 'w9999999' })).toEqual({ ok: false, reason: 'missing-word' })
  })

  it('widens a selection inside a line to the whole line', () => {
    expect(snapToUnits(work, [a[3] + 4, a[3] + 6])).toEqual([a[3], a[4]])
  })

  it('lists the drill units inside a passage, and keys them by word id', () => {
    const units = unitsWithin(work, a[3], b[4])
    expect(units.length).toBe(7)
    expect(unitKey(work, units[0]!)).toBe(`w0066730-${work.tokens.id[a[4]]}`)
  })

  it('compares index ranges', () => {
    expect(overlaps([1, 5], [5, 9])).toBe(true)
    expect(overlaps([1, 4], [5, 9])).toBe(false)
    expect(contains([1, 9], [2, 3])).toBe(true)
    expect(contains([2, 9], [1, 3])).toBe(false)
  })
})

describe('core/', () => {
  it('imports no framework, browser API, or app code', () => {
    for (const f of readdirSync('core').filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'))) {
      const src = readFileSync(join('core', f), 'utf8')
      expect(src, f).not.toMatch(/from ['"](vue|nuxt|#|~|@nuxt|dexie)/)
      expect(src, f).not.toMatch(/\b(window|document|indexedDB|localStorage)\./)
      expect(src, f).not.toMatch(/from ['"][^'"]*utenat\.config/)
    }
  })
})
