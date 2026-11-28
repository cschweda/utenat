import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadWork } from '../core/work.ts'
import { decodeTokens } from '../core/text.ts'
import { convertPoemFile, poems } from './convert-folger-poems.ts'

/** The body as the source has it, less what is not the poem's text. Read by pattern matching, not by the converter's parser. */
const source = (file: string) => {
  const s = readFileSync(`sources/folger/folger-xml/${file}`, 'utf8')
  return s.slice(s.indexOf('<body'), s.indexOf('</body>'))
    .replace(/<(head|note|trailer|label)\b[^>]*>[\s\S]*?<\/\1>/g, '')
    .replace(/<rdg wit="(?![^"]*#lemma)[^"]*">[\s\S]*?<\/rdg>/g, '')
}

describe.each(Object.keys(poems))('%s', (file) => {
  const data = convertPoemFile(file)
  const tokens = decodeTokens(data)
  const body = source(file)

  it('keeps every token, its id, and its text, in order', () => {
    const want = [...body.matchAll(/<(w|pc|c) xml:id="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g)].map(m => `${m[2]} ${m[3]!.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')}`).filter(x => !/^\S+ $/.test(x) || x.startsWith('c'))
    expect(tokens.id.map((id, i) => `${id} ${tokens.text[i]}`)).toEqual(want)
    expect(new Set(tokens.id).size).toBe(tokens.id.length)
  })

  it('has every verse line the source marks, made of exactly the tokens it lists', () => {
    const want = [...body.matchAll(/<milestone unit="line"[^>]*corresp="([^"]*)"/g)].map(m => m[1]!.split(' ').map(r => r.slice(1)).filter(id => tokens.id.includes(id)))
    const verse = data.lines.filter(l => l[2] === 'v')
    expect(verse.length).toBe(want.length)
    verse.forEach((l, i) => {
      const ours = tokens.id.slice(l[3], l[4] + 1)
      expect(ours.filter(id => id[0] !== 'c'), l[0]).toEqual(want[i]!.filter(id => id[0] !== 'c'))
    })
  })

  it('starts a stanza where the source marks one', () => {
    const n = [...body.matchAll(/<milestone unit="stanza"/g)].length
    // Not marked on a section's first line, which needs no space above it.
    const verseSections = data.sections.filter(s => data.lines.some(l => l[2] === 'v' && l[3] >= s[3] && l[4] <= s[4])).length
    expect(data.marks.filter(m => m[0] === 'stanza').length).toBe(n ? n - verseSections : 0)
  })

  it('places every word in one line and one section, and drills all of it', () => {
    const cover = new Uint8Array(tokens.id.length)
    for (const l of data.lines) for (let i = l[3]; i <= l[4]; i++) cover[i]!++
    const drilled = new Uint8Array(tokens.id.length)
    for (const [a, b] of data.units) drilled.fill(1, a, b + 1)
    const bad = tokens.id.filter((_, i) => tokens.kind[i] !== 's' && (cover[i] !== 1 || !drilled[i]))
    expect(bad).toEqual([])
    expect(new Set(data.sections.map(s => s[0])).size).toBe(data.sections.length)
  })

  it('matches the committed file (run `pnpm convert` if not)', () => {
    expect(readFileSync(`libraries/shakespeare/${poems[file]!.slug}.json`, 'utf8')).toBe(`${JSON.stringify(data)}\n`)
    expect(() => loadWork(data)).not.toThrow()
  })
})

describe('Shakespeare’s poems', () => {
  it('has 154 sonnets, two of them not of fourteen lines, and the two from The Passionate Pilgrim', () => {
    const d = convertPoemFile('Son.xml')
    expect(d.sections.length).toBe(156)
    const n = (s: string) => d.lines.filter(l => l[0].startsWith(`${s}.`)).length
    expect(d.sections.map(s => s[0]).filter(s => n(s) !== 14)).toEqual(['99', '126'])
    expect(d.sections.slice(-2).map(s => s[0])).toEqual(['138-pilgrim', '144-pilgrim'])
    const w = loadWork(d)
    const l = d.lines.find(x => x[0] === '18.1')!
    expect(w.text(l[3], l[4])).toBe('Shall I compare thee to a summer’s day?')
  })
  it('keeps the dedications, Lucrece’s Argument, and the Threnos', () => {
    expect(convertPoemFile('Ven.xml').sections.map(s => s[0])).toEqual(['dedication', 'venus-and-adonis'])
    expect(convertPoemFile('Luc.xml').sections.map(s => s[0])).toEqual(['dedication', 'argument', 'lucrece'])
    expect(convertPoemFile('PhT.xml').sections.map(s => s[0])).toEqual(['the-phoenix-and-turtle', 'threnos'])
  })
})
