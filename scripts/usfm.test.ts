import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { segments } from '../core/layout.ts'
import { loadWork } from '../core/work.ts'
import utenat from '../utenat.config.ts'
import { extractUsfm, inline } from './usfm.ts'

const lib = utenat.libraries['king-james']
const load = (slug: string) => loadWork(JSON.parse(readFileSync(`libraries/king-james/${slug}.json`, 'utf8')))
const verse = (slug: string, n: string) => {
  const w = load(slug)
  const l = w.file.lines.find(x => x[0] === n)!
  return { w, l, text: w.text(l[3], l[4]) }
}

describe('reading USFM', () => {
  it('keeps the words, drops Strong’s numbers and notes, and marks the added words', () => {
    const t = inline('The \\nd \\+w LORD|strong="H3068"\\+w*\\nd* \\add is\\add* my \\w shepherd|strong="H7462"\\w*; ¶ I\\f + \\fr 1.1 \\ft x: Heb. y\\f* want.  ')
    expect(t.text).toBe('The LORD is my shepherd; I want.')
    expect(t.added.map(([a, b]) => t.text.slice(a, b))).toEqual(['is'])
    expect(t.para).toBe(true)
  })
  it('fails on a marker it does not know, a missing verse, and text outside a verse', () => {
    expect(() => inline('a \\zz b')).toThrow(/Unknown marker/)
    expect(() => extractUsfm('\\id X\n\\c 1\n\\v 1 a\n\\v 3 b', 'X')).toThrow(/out of order/)
    expect(() => extractUsfm('\\id X\n\\c 1\n\\p loose words\n\\v 1 a', 'X')).toThrow(/directly under/)
  })
})

describe('the King James Bible', () => {
  it('has 66 books, 1,189 chapters, and 31,102 verses', () => {
    let chapters = 0
    let verses = 0
    for (const w of lib.works) {
      const f = load(w.slug).file
      chapters += f.sections.length
      verses += f.lines.length
      // Every word is in one verse, or in a heading that is never drilled.
      const n = new Uint8Array(f.tok.k.length)
      for (const r of [...f.lines.map(l => [l[3], l[4]]), ...f.stage.map(s => [s[2], s[3]])]) for (let i = r[0]!; i <= r[1]!; i++) n[i]!++
      expect([...n].every(x => x === 1), w.slug).toBe(true)
      expect(f.units, w.slug).toEqual(f.lines.map(l => [l[3], l[4]]))
    }
    expect([lib.works.length, chapters, verses]).toEqual([66, 1189, 31102])
  })
  it.each([
    ['genesis', '1.1', 'In the beginning God created the heaven and the earth.'],
    ['psalms', '23.1', 'The LORD is my shepherd; I shall not want.'],
    ['john', '11.35', 'Jesus wept.'],
    ['revelation', '22.21', 'The grace of our Lord Jesus Christ be with you all. Amen.'],
  ])('%s %s', (slug, n, text) => expect(verse(slug, n).text).toBe(text))

  it('draws the translators’ added words apart, and loses no text doing it', () => {
    const { w, l, text } = verse('psalms', '23.1')
    const s = segments(w, l[3], l[4])
    expect(s.filter(x => x.added).map(x => x.text)).toEqual(['is'])
    expect(s.map(x => x.text).join('')).toBe(text)
  })
  it('shows a psalm’s title, Psalm 119’s letters, and an epistle’s closing note, and drills none of them', () => {
    const p = load('psalms')
    const heads = (w: ReturnType<typeof load>, sec: string) => {
      const s = w.file.sections.find(x => x[0] === sec)!
      return w.file.stage.filter(x => x[2] >= s[3] && x[3] <= s[4]).map(x => w.tokens.text.slice(x[2], x[3] + 1).join(''))
    }
    expect(heads(p, '23')).toEqual(['A Psalm of David.'])
    expect(heads(p, '119').length).toBe(22)
    expect(heads(load('romans'), '16')[0]).toContain('Written to the Romans from Corinthus')
  })
  it('names its source’s license, with the United Kingdom notice, on the page', () => {
    expect(lib.credit).toContain('United Kingdom')
  })
})
