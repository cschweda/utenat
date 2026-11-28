import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FOLLOWUP_SYSTEM, MEANING_SYSTEM, asScript, cheapestModel, followUpPrompt, meaningPrompt, wholeLines } from './meaning.ts'
import { loadWork } from './work.ts'
import utenat from '../utenat.config.ts'

const hamlet = loadWork(JSON.parse(readFileSync('libraries/shakespeare/hamlet.json', 'utf8')))
const line = (n: string) => hamlet.file.lines.findIndex(l => l[0] === n)

describe('Modern meaning: the request', () => {
  const first = line('3.1.64')
  const selected = wholeLines(hamlet, first, first + 4)

  it('sends the selection as a script, the speaker named once', () => {
    expect(asScript(hamlet, selected)).toBe([
      'HAMLET: To be or not to be—that is the question:',
      'Whether ’tis nobler in the mind to suffer',
      'The slings and arrows of outrageous fortune,',
      'Or to take arms against a sea of troubles',
      'And, by opposing, end them. To die, to sleep—', // one printed line in the Folger text
    ].join('\n'))
  })

  it('says where it is from, with context before and after, inside the scene only', () => {
    const p = meaningPrompt({ work: hamlet, selected, sectionName: 'Act 3, Scene 1', contextBefore: 3, contextAfter: 2, contextChars: 2000 })
    expect(p.startsWith('From Hamlet by William Shakespeare, Act 3, Scene 1.')).toBe(true)
    expect(p).toContain('Context before (for understanding only):\nKING: Than is my deed to my most painted word.\nO heavy burden!\nPOLONIUS: I hear him coming. Let’s withdraw, my lord.')
    expect(p).toContain('Selected words to put into modern English:\nHAMLET: To be or not to be')
    expect(p).toContain('Context after (for understanding only):\nHAMLET: No more—and by a sleep to say we end')
    const atStart = meaningPrompt({ work: hamlet, selected: wholeLines(hamlet, line('3.1.1'), line('3.1.1')), sectionName: '', contextBefore: 5, contextAfter: 0, contextChars: 2000 })
    expect(atStart).not.toContain('Context before') // nothing from the previous scene
  })

  it('sends only the selected words of a partly selected line', () => {
    const p = meaningPrompt({ work: hamlet, selected: [{ line: first, text: 'To be or not to be' }], sectionName: 'Act 3, Scene 1', contextBefore: 0, contextAfter: 0, contextChars: 2000 })
    expect(p.endsWith('Selected words to put into modern English:\nHAMLET: To be or not to be')).toBe(true)
  })
})

describe('Modern meaning: the context budget', () => {
  it('keeps the context within its character budget, the lines nearest the selection first', () => {
    const first = line('3.1.64')
    const p = meaningPrompt({ work: hamlet, selected: wholeLines(hamlet, first, first), sectionName: '', contextBefore: 20, contextAfter: 20, contextChars: 60 })
    const before = p.split('Context before (for understanding only):\n')[1]!.split('\n\n')[0]!
    expect(before.length).toBeLessThanOrEqual(60)
    expect(before.endsWith('POLONIUS: I hear him coming. Let’s withdraw, my lord.')).toBe(true)
    const after = p.split('Context after (for understanding only):\n')[1]!
    expect(after.length).toBeLessThanOrEqual(60)
  })
})

describe('Modern meaning: the default model', () => {
  it('is each provider’s cheapest, whatever the order in the config', () => {
    expect(cheapestModel(utenat.meaning.providers.anthropic!.models).id).toBe('claude-haiku-5-5')
    expect(cheapestModel(utenat.meaning.providers.openai!.models).id).toBe('gpt-5-nano')
    expect(cheapestModel([{ id: 'b', price: [5, 5] as const }, { id: 'a', price: [1, 1] as const }]).id).toBe('a')
  })

  it('every provider’s API host is allowed by the content security policy, and no other host is', () => {
    const csp = String(utenat.headers.contentSecurityPolicy).split(';').map(d => d.trim()).find(d => d.startsWith('connect-src'))!
    const hosts = csp.split(' ').slice(1).filter(h => h !== "'self'")
    expect(hosts.sort()).toEqual(Object.values(utenat.meaning.providers).map(p => p.api).sort())
  })
})

describe('Follow-up questions', () => {
  it('resend the passage, the newest of what was said, and the question last', () => {
    const p = followUpPrompt('PASSAGE', [{ question: '', answer: 'x'.repeat(200) }, { question: 'Who?', answer: 'Him.' }], 'Why?', 100)
    expect(p).toBe('PASSAGE\n\nSaid so far:\nReader: Who?\nAnswer: Him.\n\nThe reader\'s question:\nWhy?')
  })
  it('both prompts ask for nothing from later in the work', () => {
    expect(MEANING_SYSTEM).toContain('later in the work than the place given')
    expect(FOLLOWUP_SYSTEM).toContain('anything that happens later in the work')
  })
})
