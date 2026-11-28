import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { WorkFile } from '../core/schema.ts'
import { decodeTokens, lineStartMask, rangeText, stageMask } from '../core/text.ts'
import { convertFolger, plays } from './convert-folger.ts'

const SOURCE_DIR = 'sources/folger/folger-xml'

interface Play {
  xml: string
  body: string
  data: WorkFile
}

const cache = new Map<string, Play>()
function play(file: string): Play {
  let p = cache.get(file)
  if (!p) {
    const buf = readFileSync(join(SOURCE_DIR, file))
    const xml = buf.toString('utf8')
    const body = xml.slice(xml.indexOf('<body'), xml.indexOf('</body>'))
    const data = convertFolger(xml, { file, sha256: createHash('sha256').update(buf).digest('hex'), slug: plays[file]! })
    p = { xml, body, data }
    cache.set(file, p)
  }
  return p
}

// ---- Counts taken from the XML by pattern matching, independent of the converter's parser.
const count = (s: string, re: RegExp) => s.match(re)?.length ?? 0
function sourceCounts(body: string) {
  const lineMarkers = body.match(/<milestone\b[^>]*unit="ftln"[^>]*>/g) ?? []
  return {
    acts: count(body, /<div1 type="act"/g),
    // Scenes, and each prologue, epilogue, or induction that is a part of its own.
    scenes: count(body, /<div2 /g) + [...body.matchAll(/<div1 type="(prologue|epilogue|induction)"[\s\S]*?<\/div1>/g)].filter(m => !m[0].includes('<div2 ')).length,
    speeches: count(body, /<sp[ >]/g),
    // A line counts unless it is an older edition's lineation (edRef without #lemma).
    lines: lineMarkers.filter(m => !/edRef="/.test(m) || /edRef="[^"]*#lemma/.test(m)).length,
    // Every word in the body, less speaker names, headings, running heads, and readings
    // that are not the current text (an <app>'s <rdg> without #lemma). A word removed in
    // a revision is left empty and does not count; an editorial blank (<gap/>) does.
    words: count(
      body
        .replace(/<div1 type="preface"[\s\S]*?<\/div1>/, '')
        .replace(/<(speaker|head|fw)\b[^>]*>[\s\S]*?<\/\1>/g, '')
        .replace(/<rdg wit="([^"]*)">[\s\S]*?<\/rdg>/g, (m, wit: string) => (wit.split(' ').includes('#lemma') ? m : '')),
      /<w xml:id="[^"]+"[^>]*>(?!<\/w>)/g,
    ),
  }
}
/** Text of every token, by id, from the XML. A few words hold markup inside them ("heaven-kissing"). */
function sourceTokenText(xml: string): Map<string, string> {
  const m = new Map<string, string>()
  for (const [, , id, inner] of xml.matchAll(/<(w|pc|c) xml:id="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g)) {
    m.set(id!, inner!.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'))
  }
  return m
}

describe.each(Object.keys(plays))('%s', (file) => {
  it('matches the source counts: acts, scenes, speeches, lines, words', () => {
    const { body, data } = play(file)
    const src = sourceCounts(body)
    const acts = new Set(data.sections.filter(s => /^\d/.test(s[0])).map(s => s[1]))
    expect({
      acts: acts.size,
      scenes: data.sections.length,
      speeches: data.speeches.length,
      lines: data.lines.length,
      words: [...data.tok.k].filter(k => k === 'w').length,
    }).toEqual(src)
  })

  it('keeps every token id and its text exactly as the source has them', () => {
    const { xml, data } = play(file)
    const src = sourceTokenText(xml)
    const tokens = decodeTokens(data)
    for (let i = 0; i < tokens.id.length; i++) {
      // One comma Folger tags as a space (The Two Noble Kinsmen) is kept as punctuation.
      const id = file === 'TNK.xml' && tokens.id[i] === 'p0441040' ? 'c0441040' : tokens.id[i]!
      expect(src.get(id), id).toBe(tokens.text[i])
    }
    expect(new Set(tokens.id).size).toBe(tokens.id.length)
  })

  it('rebuilds every line from exactly the tokens the source lists for it', () => {
    const { body, data } = play(file)
    const tokens = decodeTokens(data)
    const inStage = stageMask(data)
    const at = new Map(tokens.id.map((id, i) => [file === 'TNK.xml' && id === 'p0441040' ? 'c0441040' : id, i]))
    const tokenLine = new Map<string, string>()
    for (const [, id, ln] of body.matchAll(/<(?:w|pc|c) xml:id="([^"]+)" n="([^"]+)"/g)) tokenLine.set(id!, ln!)
    const markers = new Map<number, string[]>()
    for (const m of body.match(/<milestone\b[^>]*unit="ftln"[^>]*>/g) ?? []) {
      if (/edRef="/.test(m) && !/edRef="[^"]*#lemma/.test(m)) continue
      const ftln = Number(/xml:id="ftln-(\d+)/.exec(m)![1])
      markers.set(ftln, /corresp="([^"]*)"/.exec(m)![1]!.split(' ').map(r => r.slice(1)).filter(id => at.has(id)))
    }
    for (const [n, ftln, , from, to] of data.lines) {
      // A line wholly inside a stage direction (Hamlet's dumb show) is all stage tokens.
      let wholeStage = true
      for (let i = from; i <= to; i++) if (!inStage(i)) wholeStage = false
      const ours = new Set<string>()
      for (let i = from; i <= to; i++) if (wholeStage || !inStage(i)) ours.add(file === 'TNK.xml' && tokens.id[i] === 'p0441040' ? 'c0441040' : tokens.id[i]!)
      const theirs = markers.get(ftln)!
      for (const id of theirs) expect(ours.has(id), `${n}: ${id}`).toBe(true)
      // Folger's list misses a few tokens it added in revisions (Macbeth 2.1.69 leaves out
      // "and"). Each such token still names its own line in its n attribute.
      const extra = [...ours].filter(id => !theirs.includes(id))
      for (const id of extra) expect(tokenLine.get(id), `${n}: ${id}`).toBe(n)
    }
  })

  it('has no overlapping lines, so no line appears twice', () => {
    const { data } = play(file)
    for (let i = 1; i < data.lines.length; i++) expect(data.lines[i]![3]).toBeGreaterThan(data.lines[i - 1]![4])
  })

  it('places every word in a line or a stage direction', () => {
    const { data } = play(file)
    const covered = new Uint8Array(data.tok.k.length)
    for (const [, , , from, to] of data.lines) covered.fill(1, from, to + 1)
    for (const [, , from, to] of data.stage) covered.fill(1, from, to + 1)
    const loose = [...data.tok.k].flatMap((k, i) => (k !== 's' && !covered[i] ? [i] : []))
    expect(loose).toEqual([])
  })

  it('gives every drill unit real text and keeps stage directions out of its ends', () => {
    const { data } = play(file)
    const tokens = decodeTokens(data)
    const inStage = stageMask(data)
    for (const [from, to] of data.units) {
      expect(from).toBeLessThanOrEqual(to)
      expect(inStage(from) || inStage(to)).toBe(false)
      expect(tokens.kind[from]).not.toBe('s')
      expect(tokens.kind[to]).not.toBe('s')
    }
  })

  it('links the shares of a split verse line in both directions', () => {
    const { data } = play(file)
    const byFtln = new Map(data.lines.map(l => [l[1], l]))
    for (const [n, ftln, , , , prev, next] of data.lines) {
      if (next) expect(byFtln.get(next)![5], n).toBe(ftln)
      if (prev) expect(byFtln.get(prev)![6], n).toBe(ftln)
    }
  })

  it('attaches each turned-under row to the line just before it, and drills the two as one', () => {
    const { data } = play(file)
    const turned = data.lines.flatMap((l, i) => (l[7] ? [i] : []))
    expect(turned.length).toBeGreaterThan(0)
    for (const i of turned) {
      const row = data.lines[i]!
      const before = data.lines[i - 1]!
      expect(row[7], row[0]).toBe(before[1])
      expect(data.units.some(([from, to]) => from <= before[3] && row[4] <= to), row[0]).toBe(true)
    }
  })

  it('records the source edition and hash', () => {
    const { xml, data } = play(file)
    expect(data.work.source.edition).toBe(/<edition n="([^"]+)"/.exec(xml)![1])
    expect(data.work.source.sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('converts the same source to the same output every time', () => {
    const { xml, data } = play(file)
    const again = convertFolger(xml, { file, sha256: data.work.source.sha256, slug: plays[file]! })
    expect(JSON.stringify(again)).toBe(JSON.stringify(data))
  })

  it('matches the committed file in libraries/shakespeare (run `pnpm convert` if not)', () => {
    const { data } = play(file)
    const committed = readFileSync(join('libraries/shakespeare', `${plays[file]}.json`), 'utf8')
    expect(committed).toBe(JSON.stringify(data) + '\n')
  })
})

describe('Macbeth', () => {
  const { data } = play('Mac.xml')
  const tokens = decodeTokens(data)
  const inStage = stageMask(data)
  const lineStart = lineStartMask(data)
  const line = (n: string) => data.lines.find(l => l[0] === n)!
  const lineText = (n: string) => rangeText(tokens, line(n)[3], line(n)[4], { skip: inStage })
  const speechAt = (i: number) => data.speeches.find(([, from, to]) => from <= i && i <= to)!
  const speakerOf = (n: string) => data.speakers[speechAt(line(n)[3])[0]]![1]
  const unitTexts = data.units.map(([from, to]) => rangeText(tokens, from, to, { skip: inStage, lineStart }))

  it('rebuilds 1.7.1 exactly, curly apostrophes included', () => {
    expect(lineText('1.7.1')).toBe('If it were done when ’tis done, then ’twere well')
  })

  it('keeps word ids exactly as Folger assigns them', () => {
    expect(tokens.id[line('1.7.1')[3]]).toBe('w0066730')
  })

  it('keeps a shared verse line as two numbered shares, linked, with two speakers', () => {
    const a = line('1.1.6')
    const b = line('1.1.7')
    expect(lineText('1.1.6')).toBe('Where the place?')
    expect(lineText('1.1.7')).toBe('Upon the heath.')
    expect([a[6], b[5]]).toEqual([b[1], a[1]])
    expect([speakerOf('1.1.6'), speakerOf('1.1.7')]).toEqual(['FIRST WITCH', 'SECOND WITCH'])
    expect(unitTexts).toContain('Where the place?')
    expect(unitTexts).toContain('Upon the heath.')
  })

  it('drills a prose speech by sentence, with a space where a printed line breaks', () => {
    expect(line('1.1.9')[2]).toBe('p')
    expect(unitTexts).toContain('I come, Graymalkin.')
    expect(line('2.3.1')[2]).toBe('p')
    expect(unitTexts).toContain('If a man were porter of hell gate, he should have old turning the key.')
    expect(unitTexts).toContain('Knock, knock, knock!')
  })

  it('keeps a stage direction inside a speech, never inside a drill unit', () => {
    const sd = data.stage.find(s => s[0] === 'SD 1.2.48.1')!
    expect(rangeText(tokens, sd[2], sd[3])).toBe('The Captain is led off by Attendants.')
    const sp = speechAt(sd[2])
    expect(sp[1] < sd[2] && sd[3] < sp[2]).toBe(true)
    expect(data.units.some(([from, to]) => from <= sd[2] && sd[3] <= to)).toBe(false)
  })

  it('drills a turned-under row together with the line it finishes', () => {
    expect(line('2.1.46')[7]).toBe(line('2.1.45')[1])
    expect(unitTexts).toContain('The handle toward my hand? Come, let me clutch thee.')
    expect(unitTexts).not.toContain('thee.')
  })

  it('stores ids that do not always increase (Folger numbered some spaces out of order)', () => {
    expect(data.tok.id.slice(1).some(d => d < 0)).toBe(true)
    const porter = tokens.id.indexOf('w0106560')
    expect(tokens.id[porter + 1]).toBe('c0106550')
  })
})

describe('Hamlet', () => {
  const { data } = play('Ham.xml')

  it('shows the dumb show as numbered lines inside a stage direction, never drilled', () => {
    const l = data.lines.find(x => x[0] === '3.2.145')!
    const sd = data.stage.find(s => s[2] <= l[3] && l[4] <= s[3])!
    expect(sd[1]).toBe('dumbshow')
    expect(data.units.some(([from, to]) => from <= l[4] && l[3] <= to)).toBe(false)
  })

  it('keeps the blank the editors left at 3.4.190 as an empty, marked word', () => {
    const tokens = decodeTokens(data)
    const i = tokens.id.indexOf('w0407440')
    expect(tokens.text.slice(i - 2, i + 3)).toEqual(['either', ' ', '', ' ', 'the'])
    expect(data.marks).toContainEqual(['gap', i, i])
    expect(data.markLabels.gap).toBeTruthy()
  })

  it('keeps the speech with no named speaker (4.5.176) as unattributed', () => {
    expect(data.speakers.some(([key, label]) => key === '' && label === '')).toBe(true)
  })

  it('keeps the marks for text found in only one early printing, with Hamlet\'s own labels', () => {
    expect(data.marks.filter(m => m[0] === 'texta').length).toBeGreaterThan(300)
    expect(data.markLabels.texta).toBe('text from the Folio not found in the Second Quarto')
    expect(data.markLabels.textb).toBe('lines from the Second Quarto not found in the Folio')
  })
})

describe('King Lear', () => {
  const { data } = play('Lr.xml')

  it('treats 4.4 as a scene though the source types it as an act', () => {
    expect(data.sections.map(s => s[0])).toContain('4.4')
    expect(data.sections.filter(s => s[1] === 4).map(s => s[2])).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('keeps only the current lineation where Folger records two', () => {
    expect(new Set(data.lines.map(l => l[1])).size).toBe(data.lines.length)
    expect(data.lines.length).toBe(3645)
  })

  it('reads its own labels for one-printing text, which mean the opposite of Hamlet\'s', () => {
    expect(data.markLabels.texta).toBe('text from the First Quarto not found in the Folio')
    expect(data.markLabels.textb).toBe('full lines from the Folio not found in the First Quarto')
  })
})
