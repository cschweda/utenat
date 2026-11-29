import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import utenat from '../utenat.config.ts'
import { keepIds } from './edit.ts'
import { importText } from './import.ts'
import { findSpeakers } from './script.ts'
import { isReadableText } from './valid.ts'
import { loadWork } from './work.ts'

const S = utenat.mine
const o = { id: 'mine/a', title: 'T'.repeat(1000), author: '', version: 'v' }
const make = (raw: string, more = {}) => importText(raw, { ...o, ...more }, S)

describe('nothing the app can make is refused', () => {
  const all = ['One.', 'a\n\n  b\n\tc', '’Tis th’ end—well-a-day... “Yes!?”', 'Née 日本語 👩‍🚀 \uD800 x', 'ANNA: (low) Yes [beat] no.\n(She goes.)\nBEN: ((odd) brackets] (x\nACT ONE\nSCENE 2\nANNA\nMore.', `${'long prose here. '.repeat(400)}\n\nnext`, 'x '.repeat(90_000), '(a)(b)(c) d (e)', 'INT. A\n\nANNA (V.O.)\n(low)\n*One* _two_.\n\nEXT. B\n\nBEN\nTwo.']
  it('a text, a script, and a screenplay', () => {
    for (const raw of all) {
      expect(isReadableText(make(raw)), raw.slice(0, 40)).toBe(true)
      for (const script of [{ names: findSpeakers(raw).names.map(n => n.name), stage: true }, { names: [], stage: true, fountain: true as const }]) {
        let f
        try {
          f = make(raw, { script })
        }
        catch {
          continue
        }
        expect(isReadableText(JSON.parse(JSON.stringify(f))), `script ${raw.slice(0, 40)}`).toBe(true)
      }
    }
  })
  it('random texts and scripts, and what editing makes of them, again and again', () => {
    let x = 17
    const r = (n: number) => (x = (x * 48271) % 2147483647) % n
    const bits = ['a', 'Word', '’tis', ' ', ' ', '\n', '\n\n', '  ', '(low)', '[x]', '(', ']', '.', '…', 'ANNA: ', '\nBEN\n', '\nACT ONE\n', 'INT. X\n', '\t', '—', '日', ' ', '*', '_', '/*', '~', '@Q\n', '!']
    for (let k = 0; k < 1500; k++) {
      const raw = () => Array.from({ length: 1 + r(40) }, () => bits[r(bits.length)]!).join('')
      const script = [undefined, { names: ['ANNA', 'BEN'], stage: true }, { names: ['ANNA', 'BEN'], stage: false }, { names: [], stage: true, fountain: true as const }][r(4)]
      let f
      let next: number | undefined
      for (let e = 0; e < 4; e++) {
        try {
          const keep: ReturnType<typeof keepIds> | undefined = f && keepIds(loadWork(f), next)
          f = make(raw(), { ...(script ? { script } : {}), ...(keep ? { ids: keep.ids } : {}) })
          next = keep?.next()
        }
        catch (err) {
          if ((err as Error).constructor.name !== 'ImportError') throw err
          continue
        }
        expect(isReadableText(f)).toBe(true)
      }
    }
  })
  it('a text saved by the first version of the importer', () => {
    const f = JSON.parse(JSON.stringify(make('One.\nTwo.')))
    f.speakers = [['', '']]
    expect(isReadableText(f)).toBe(true)
  })
})

describe('a file built to be slow', () => {
  it('is refused, or read, in good time', () => {
    const f = make('x '.repeat(90_000))
    const n = f.tok.k.length
    const t = performance.now()
    isReadableText({ ...f, lines: Array.from({ length: n }, (_, i) => [String(i), i, 'v', 0, n - 1, 0, 0, 0]) })
    isReadableText({ ...f, stage: Array.from({ length: n }, () => ['a', 'b', 0, n - 1, 0]) })
    isReadableText(f)
    expect(performance.now() - t).toBeLessThan(1500)
  })
})

it('no bundled work is needed to pass it, and it never throws', () => {
  for (const x of [null, undefined, 0, '', [], {}, { schema: 1 }, { schema: 1, work: null }, { schema: 1, work: { source: 1 } }]) expect(isReadableText(x)).toBe(false)
  for (const f of readdirSync('libraries/milton').filter(n => n.endsWith('.json')).slice(0, 2)) expect(() => isReadableText(JSON.parse(readFileSync(`libraries/milton/${f}`, 'utf8')))).not.toThrow()
})
