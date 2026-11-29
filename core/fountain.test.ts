import { describe, expect, it } from 'vitest'
import { fountainTitle, readFountain } from './fountain.ts'

const brief = (s: string) => readFountain(s).map(l => (l.type === 'line' ? `${l.speaker}: ${l.text}` : `${l.label ? '#' : ''}${l.text}`))
describe('Fountain', () => {
  it('knows dialogue, action, scene headings, and transitions', () => {
    expect(brief('INT. KITCHEN - DAY #1#\n\nAnna waits. BEN enters.\n\nBEN\nI came.\nAt last.\n\nANNA (V.O.)\n(low)\nYes.\n\nCUT TO:\n\n.THE YARD\n\n> FADE OUT.\n\n> THE END <')).toEqual([
      '#INT. KITCHEN - DAY', 'Anna waits. BEN enters.', 'BEN: I came.', 'BEN: At last.', 'ANNA: (V.O.) (low) Yes.', '#CUT TO:', '#THE YARD', '#FADE OUT.', 'THE END',
    ])
  })
  it('a name needs a line under it and an empty line over it', () => {
    expect(brief('BOOM\n\nShe said\nSTOP\nand went.')).toEqual(['BOOM', 'She said', 'STOP', 'and went.'])
  })
  it('takes forced names and action, dual dialogue, and lyrics', () => {
    expect(brief('@McAvoy\nHey.\n\nANNA ^\n~La la\n\n!NOT A NAME\nno')).toEqual(['McAvoy: Hey.', 'ANNA: La la', 'NOT A NAME', 'no'])
  })
  it('CONT’D is not shown, and the name is the same person', () => {
    expect(brief('ANNA (CONT\'D)\nMore.\n\nANNA (cont’d)\nAgain.')).toEqual(['ANNA: More.', 'ANNA: Again.'])
  })
  it('leaves out notes, cut material, sections, synopses, and page breaks', () => {
    expect(brief('# Act\n\n= Synopsis\n\n===\n\n/* ANNA\nCut. */\n\nBEN\nI [[check]]came.')).toEqual(['BEN: I came.'])
  })
  it('reads emphasis as emphasis, not words, and leaves other marks alone', () => {
    expect(brief('ANNA\n*One* **two** _three_ snake_case \\*star\\*')).toEqual(['ANNA: One two three snake_case *star*'])
  })
  it('a parenthetical in the middle of a speech goes with the next line', () => {
    const l = readFountain('ANNA\nOne.\n(beat)\nTwo.')[1]!
    expect(l).toMatchObject({ text: '(beat) Two.', stage: [[0, 6]] })
  })
  it('a pause of two spaces keeps a speech going; a parenthetical with nothing after it is kept', () => {
    expect(brief('ANNA\nOne.\n  \nTwo.\n\nBEN\n(nods)\n\nOut.')).toEqual(['ANNA: One.', 'ANNA: Two.', '(nods)', 'Out.'])
  })
  it('a line of nothing but emphasis marks is no line', () => expect(brief('ANNA\n*\nOne.\n_')).toEqual(['ANNA: One.']))
  it('reads the title page', () => {
    const s = 'Title:\n    _**The Play**_\nCredit: by\nAuthor: A. Writer\n\nANNA\nHi.'
    expect(fountainTitle(s)).toEqual({ title: 'The Play', author: 'A. Writer' })
    expect(brief(s)).toEqual(['ANNA: Hi.'])
    expect(fountainTitle('ANNA\nHi.')).toEqual({ title: '', author: '' })
  })
  it('does not stall on long odd input', () => {
    const t = performance.now()
    for (const s of ['/*'.repeat(50_000), '[['.repeat(50_000), '('.repeat(200_000), 'A (' .repeat(50_000), '*'.repeat(200_000), '_'.repeat(200_000), ' '.repeat(200_000), `>${' '.repeat(200_000)}x`, `A${' '.repeat(200_000)}x`, `INT. a${' #'.repeat(80_000)}`]) readFountain(s)
    expect(performance.now() - t).toBeLessThan(1500)
  }, 60_000)
})
