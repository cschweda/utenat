import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { lineAnchor, sectionIndex, sectionRows, sectionSlug } from './layout.ts'
import type { Row, Segment } from './layout.ts'
import { loadWork } from './work.ts'

const works = [...['macbeth', 'hamlet', 'king-lear', 'as-you-like-it', 'richard-ii', 'richard-iii'].map(s => `shakespeare/${s}`), 'donne/poems', 'milton/paradise-lost', 'blake/songs', 'blake/poems']
  .map(key => loadWork(JSON.parse(readFileSync(`libraries/${key}.json`, 'utf8'))))
const macbeth = works[0]!
const hamlet = works[1]!

function segmentsOf(row: Row): Segment[] {
  if (row.type === 'stage') return row.segments
  if (row.type === 'verse') return row.printed.segments
  if (row.type === 'prose') return row.lines.flatMap(l => l.segments)
  return []
}

describe.each(works.map(w => [w.file.work.title, w] as const))('%s', (_title, work) => {
  it('draws every word and punctuation mark of every scene exactly once, in order', () => {
    work.file.sections.forEach(([label, , , from, to], s) => {
      const seen: number[] = []
      for (const row of sectionRows(work, s)) {
        for (const seg of segmentsOf(row)) for (let i = seg.from; i <= seg.to; i++) seen.push(i)
      }
      const words = seen.filter(i => work.tokens.kind[i] !== 's')
      const expected: number[] = []
      for (let i = from; i <= to; i++) if (work.tokens.kind[i] !== 's') expected.push(i)
      expect(words, label).toEqual(expected)
    })
  })

  it('finds every section by its URL segment', () => {
    work.file.sections.forEach(([label], s) => expect(sectionIndex(work, sectionSlug(label))).toBe(s))
  })
})

describe('Macbeth 1.7', () => {
  const rows = sectionRows(macbeth, sectionIndex(macbeth, '1.7'))

  it('opens with the stage direction, then Macbeth, then his first line', () => {
    expect(rows[0]!.type).toBe('stage')
    expect(rows.find(r => r.type === 'speaker')).toMatchObject({ label: 'MACBETH' })
    const first = rows.find(r => r.type === 'verse')!
    expect(first.type === 'verse' && first.printed.segments.map(s => s.text).join('')).toBe('If it were done when ’tis done, then ’twere well')
  })

  it('anchors a line by the last part of its number', () => {
    expect(lineAnchor('1.7.64')).toBe('64')
    expect(lineAnchor('EPI.3')).toBe('3')
  })
})

describe('layout features', () => {
  it('puts a space where a stage direction breaks across printed lines', () => {
    const rows = sectionRows(macbeth, sectionIndex(macbeth, '1.7'))
    const sd = rows[0]!
    expect(sd.type === 'stage' && sd.segments.map(s => s.text).join('')).toBe('Hautboys. Torches. Enter a Sewer and divers Servants with dishes and service over the stage. Then enter Macbeth.')
  })

  it('links the second share of a split line to the first', () => {
    const rows = sectionRows(macbeth, sectionIndex(macbeth, '1.1'))
    const second = rows.find(r => r.type === 'verse' && r.printed.n === '1.1.7')!
    expect(second.type === 'verse' && macbeth.file.lines[second.printed.sharePrev]![0]).toBe('1.1.6')
  })

  it('marks a turned-under row', () => {
    const rows = sectionRows(macbeth, sectionIndex(macbeth, '2.1'))
    const row = rows.find(r => r.type === 'verse' && r.printed.n === '2.1.46')!
    expect(row.type === 'verse' && row.printed.turned).toBe(true)
  })

  it('draws prose as paragraphs, one per run of a speech', () => {
    const rows = sectionRows(macbeth, sectionIndex(macbeth, '2.3'))
    const porter = rows.find(r => r.type === 'prose')!
    expect(porter.type === 'prose' && porter.lines.length).toBeGreaterThan(5)
  })

  it('draws the dumb show as numbered lines in stage style, not as one stage row', () => {
    const rows = sectionRows(hamlet, sectionIndex(hamlet, '3.2'))
    const line = rows.find(r => r.type === 'verse' && r.printed.n === '3.2.145')!
    expect(line.type === 'verse' && line.printed.inStage).toBe(true)
  })

  it('shows an editorial blank as a gap segment', () => {
    const rows = sectionRows(hamlet, sectionIndex(hamlet, '3.4'))
    const row = rows.find(r => r.type === 'verse' && r.printed.n === '3.4.190')!
    expect(row.type === 'verse' && row.printed.segments.some(s => s.gap)).toBe(true)
  })

  it('finds the Epilogue by name', () => {
    const ayl = works[3]!
    expect(ayl.file.sections[sectionIndex(ayl, 'epilogue')]![0]).toBe('Epilogue')
  })
})
