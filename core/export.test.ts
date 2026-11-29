import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { crc32, fromFileName, plainText, textFileName, unique, zip } from './export.ts'
import { importText } from './import.ts'

const S = { proseLineLength: 100, maxLength: 200_000 }
const make = (raw: string) => importText(raw, { id: 'mine/abc12345', title: 'A', author: 'B', version: 'v' }, S)

describe('a text of yours as a plain text file', () => {
  const raw = '’Tis th’ end—well-a-day... “Yes!?”\nНет, 日本語, café ☕ 👩‍🚀.\nA long line, ' + 'and on it goes. '.repeat(20).trim() + '\n'
  it('is exactly what is kept', () => expect(plainText(make(raw))).toBe(raw))
  it('comes back the same when added again', () => expect(make(plainText(make(raw)))).toEqual(make(raw)))
})

describe('the file name', () => {
  it('holds the title and author, and gives them back', () => {
    expect(textFileName('The Toast', 'A. Writer')).toBe('The Toast (A. Writer).txt')
    for (const [t, a] of [['The Toast', 'A. Writer'], ['Well-a-day, my love', ''], ['Song (reprise)', 'Me']] as const) expect(fromFileName(textFileName(t, a))).toEqual({ title: t, author: a })
    expect(fromFileName('speech-for-the-wedding.txt')).toEqual({ title: 'speech for the wedding', author: '' })
    expect(fromFileName('Toast (2).txt').author).toBe('')
  })
  it('has nothing a system refuses', () => {
    expect(textFileName('../a/b: "c"?\u0000', '')).toBe('a b c.txt')
    expect(textFileName('CON', '')).toBe('_CON.txt')
    expect(textFileName(' … ', '')).toBe('….txt')
    expect(textFileName('///', '')).toBe('Untitled.txt')
    expect(textFileName('é'.repeat(300), '').length).toBeLessThan(90)
  })
  it('is never used twice', () => expect(unique(['A.txt', 'a.txt', 'A (2).txt'])).toEqual(['A.txt', 'a (2).txt', 'A (2) (2).txt']))
})

describe('the zip', () => {
  it('has the standard checksum', () => expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xCBF43926))
  it('is read by another program, every file as it was', () => {
    const dir = mkdtempSync(join(tmpdir(), 'utenat-zip-'))
    const files = [{ name: 'Café (Me).txt', text: 'Née ’tis\n' }, { name: 'empty.txt', text: '' }]
    writeFileSync(join(dir, 'a.zip'), zip(files, new Date(2026, 10, 29, 12, 30, 10)))
    const py = 'import zipfile,sys,json\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps([{"name":i.filename,"text":z.read(i).decode(),"d":list(i.date_time)} for i in z.infolist()]))'
    const got = JSON.parse(execFileSync('python3', ['-I', '-c', py, join(dir, 'a.zip')], { encoding: 'utf8' }))
    expect(got).toEqual(files.map(f => ({ ...f, d: [2026, 11, 29, 12, 30, 10] })))
    expect(readdirSync(dir)).toEqual(['a.zip'])
    expect(readFileSync(join(dir, 'a.zip')).subarray(0, 2).toString()).toBe('PK')
  })
})
