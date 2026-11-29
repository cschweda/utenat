import { describe, expect, it } from 'vitest'
import { importText, ImportError, tokenizeLine } from './import.ts'
import { chunks, respeller } from './speech.ts'
import { decodeTokens } from './text.ts'
import { loadWork } from './work.ts'

const S = { proseLineLength: 100, maxLength: 200_000 }
const opts = { id: 'mine/abc12345', title: 'A test', author: 'Someone', version: 'v1' }
const make = (raw: string) => loadWork(importText(raw, opts, S))

describe('importing your own text', () => {
  it('keeps every word and mark exactly, and each line break as a line', () => {
    const raw = 'Now is the winter of our discontent\nMade glorious summer by this son of York;\n“Don’t—” she said… ’Tis well-a-day!'
    const w = make(raw)
    expect(w.file.lines.map(l => w.text(l[3], l[4]))).toEqual(raw.split('\n'))
  })

  it('treats short lines as verse, one drill unit each', () => {
    const w = make('Shall I compare thee to a summer’s day?\nThou art more lovely and more temperate.')
    expect(w.file.lines.map(l => l[2])).toEqual(['v', 'v'])
    expect(w.file.units.map(([a, b]) => w.text(a, b))).toEqual(['Shall I compare thee to a summer’s day?', 'Thou art more lovely and more temperate.'])
  })

  it('treats a long unbroken paragraph as prose, drilled a sentence at a time', () => {
    const para = 'I knew these people. These two people. They lived in a house. I don’t know what happened to them, but I remember the light in the kitchen and the sound of the radio late at night.'
    const w = make(para)
    expect(w.file.lines[0]![2]).toBe('p')
    expect(w.file.units.map(([a, b]) => w.text(a, b))).toEqual([
      'I knew these people.',
      'These two people.',
      'They lived in a house.',
      'I don’t know what happened to them, but I remember the light in the kitchen and the sound of the radio late at night.',
    ])
  })

  it('tokenizes apostrophes, hyphens, and runs of punctuation as written', () => {
    const w = make('’Tis th’ end—well-a-day... “Yes!?”')
    const t = decodeTokens(w.file)
    const visible = t.text.filter((_, i) => t.kind[i] !== 's')
    expect(visible).toEqual(['’Tis', 'th’', 'end', '—', 'well-a-day', '...', '“', 'Yes', '!', '?', '”'])
  })

  it('drops blank lines and extra spaces, and accepts Windows line endings', () => {
    const w = make('  First   line  \r\n\r\n\r\nSecond line\r\n')
    expect(w.file.lines.map(l => w.text(l[3], l[4]))).toEqual(['First line', 'Second line'])
  })

  it('gives every token a unique id, in steps of 10, assigned once', () => {
    const file = importText('One two, three.\nFour.', opts, S)
    const t = decodeTokens(file)
    expect(t.id.slice(0, 4)).toEqual(['w0000010', 'c0000020', 'w0000030', 'p0000040'])
    expect(new Set(t.id).size).toBe(t.id.length)
    expect(JSON.stringify(importText('One two, three.\nFour.', opts, S))).toBe(JSON.stringify(file))
  })

  it('works with Say it and the drill units like a play', () => {
    const w = make('If it were done when ’tis done, then ’twere well\nIt were done quickly.')
    const cs = chunks(w, 0, w.tokens.kind.length - 1, respeller({ pronunciation: [['’tis', 'tiz']], sayAccentedEd: true }))
    expect(cs.map(c => c.say)).toEqual(['If it were done when tiz done, then ’twere well', 'It were done quickly.'])
  })

  it('refuses an empty or oversized text with a plain message', () => {
    expect(() => importText(' \n \n', opts, S)).toThrow(ImportError)
    expect(() => importText('x'.repeat(11), opts, { ...S, maxLength: 10 })).toThrow(/too long/)
  })
})

describe('blank lines and indentation', () => {
  it('are kept as marks, and the words are the same', () => {
    const w = make('One\n\n\n  Two\n      Three\n\nFour')
    expect(w.file.marks.map(([k, a]) => [k, w.text(a, a)])).toEqual([['stanza', 'Two'], ['indent1', 'Two'], ['indent3', 'Three'], ['stanza', 'Four']])
    expect(w.file.lines.map(l => w.text(l[3], l[4]))).toEqual(['One', 'Two', 'Three', 'Four'])
  })
  it('a text indented all over is at the margin', () => expect(make('    One\n    Two').file.marks).toEqual([]))
  it('a sentence does not run over a paragraph break', () => {
    const long = `${'and so on '.repeat(12)}without an end`
    const w = make(`${long}\n\n${long}.`)
    expect(w.file.units.length).toBe(2)
  })
})

describe('a script', () => {
  const raw = 'ANNA\nYou came.\n(She waits.)\nWell?\n\nBEN (low): I came. [beat] Yes.\n\nANNA. No.'
  const w = loadWork(importText(raw, { ...opts, script: { names: ['ANNA', 'BEN'], stage: true } }, S))
  it('has speeches by speaker, whose names are not words', () => {
    expect(w.file.speeches.map(([s, a, b]) => [w.file.speakers[s]![1], w.text(a, b)])).toEqual([['ANNA', 'You came. Well?'], ['BEN', 'I came. Yes.'], ['ANNA', 'No.']])
    expect(w.tokens.text).not.toContain('ANNA')
  })
  it('never drills a stage direction', () => {
    const said = w.file.units.map(([a, b]) => w.text(a, b).replace(/\s+/g, ' ').trim())
    expect(said).toEqual(['You came.', 'Well?', 'I came. Yes.', 'No.'])
    expect(w.file.stage.map(([, , a, b, inl]) => [w.text(a, b, { keepStage: true }).trim(), inl])).toEqual([['(She waits.)', 0], ['(low)', 1], ['[beat]', 1]])
  })
  it('gives a new speech to a name that speaks twice running', () => {
    const t = importText('ANNA: One.\nANNA: Two.', { ...opts, script: { names: ['ANNA'], stage: true } }, S)
    expect([t.speakers.length, t.speeches.length]).toEqual([1, 2])
  })
  it('refuses one with nothing to say', () => {
    expect(() => importText('ANNA\n(She goes.)', { ...opts, script: { names: ['ANNA'], stage: true } }, S)).toThrow(/Nothing in the text is spoken/)
  })
})

describe('any character at all (security review, 29 November 2026)', () => {
  it('is read, alone and between words, and nothing but the kind of space changes', () => {
    for (let c = 1; c <= 0x10FFFF; c++) {
      const ch = String.fromCodePoint(c)
      const src = `a${ch}b`
      const got = tokenizeLine(src).map(t => t.text).join('')
      if (got !== (/\s/u.test(ch) ? 'a b' : src)) expect.fail(`U+${c.toString(16)}: ${JSON.stringify(got)}`)
    }
  }, 60_000)
  it('a lone half of a surrogate pair is kept, and does not stop it', () => {
    expect(tokenizeLine('a\uD800b\uDC00').map(t => t.text).join('')).toBe('a\uD800b\uDC00')
  })
  it('spaces from word processors become one space', () => {
    expect(make('One\u2003\u3000two\u00A0three\u000Bfour').file.lines.length).toBe(1)
    expect(tokenizeLine('One\u2003\u3000two').map(t => t.text)).toEqual(['One', ' ', 'two'])
  })
})

describe('scenes in a script', () => {
  const script = { names: ['ANNA', 'BEN'], stage: true }
  const at = (raw: string, o = {}) => loadWork(importText(raw, { ...opts, script, ...o }, S))
  const raw = 'ANNA: Before.\nACT ONE\nSCENE 1\nANNA: One.\n(She waits.)\nSCENE 2\nBEN: Two.\nCURTAIN\nACT TWO'
  const w = at(raw)
  it('begin at their headings; headings with nothing said between are one', () => {
    expect(w.file.sectionTitles).toEqual(['Opening', 'ACT ONE · SCENE 1', 'SCENE 2'])
    expect(w.file.sections.map(s => [s[0], w.text(s[3], s[4])])).toEqual([['1', 'Before.'], ['2', 'One.'], ['3', 'Two.']])
  })
  it('cover every word once, in order', () => {
    expect(w.file.sections.map(s => s[3])).toEqual([0, ...w.file.sections.slice(0, -1).map(s => s[4] + 1)])
    expect(w.file.sections.at(-1)![4]).toBe(w.tokens.id.length - 1)
  })
  it('no speech, unit, or line crosses from one into the next', () => {
    for (const [a, b] of [...w.file.speeches.map(s => [s[1], s[2]]), ...w.file.units, ...w.file.lines.map(l => [l[3], l[4]])]) expect(w.file.sections.some(s => s[3] <= a! && b! <= s[4])).toBe(true)
  })
  it('a script with none is one whole, as before, and so is a text that is not a script', () => {
    for (const x of [at('ANNA: One.'), make('ACT ONE\nSCENE 1\nwords'), at('ACT ONE\nANNA: One.')]) expect([x.file.sections.map(s => s[0]), x.file.sectionTitles]).toEqual([['1'], undefined])
  })
  it('the ids of a script saved before are the same', () => {
    const old = at(raw)
    expect(at(raw, { ids: () => old.tokens.id.map(i => Number(i.slice(1))) }).tokens.id).toEqual(old.tokens.id)
    expect(old.tokens.id.map(i => Number(i.slice(1)))).toEqual(old.tokens.id.map((_, i) => (i + 1) * 10))
  })
  it('a Fountain screenplay has the scenes its headings begin; a transition begins none', () => {
    const f = loadWork(importText('INT. KITCHEN - DAY\n\nANNA\nOne.\n\nCUT TO:\n\nEXT. YARD\n\nBEN\nTwo.', { ...opts, script: { names: [], stage: true, fountain: true } }, S))
    expect(f.file.sectionTitles).toEqual(['INT. KITCHEN - DAY', 'EXT. YARD'])
  })
})
