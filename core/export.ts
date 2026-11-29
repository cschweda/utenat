// Your own texts as files anyone can open: a plain text file each, or all of them in a .zip.
// Framework-free. A text saved and added again has the same words, marks, and lines.

import { decodeTokens } from './text.ts'
import type { WorkFile } from './schema.ts'

/** A text as it is kept: every line on its own, every word and mark. Ends with a line break. */
export function plainText(file: WorkFile): string {
  const { text } = decodeTokens(file)
  return file.lines.map(([, , , from, to]) => `${text.slice(from, to + 1).join('')}\n`).join('')
}

const LONGEST = 80
/** A part of a file name no system refuses. */
const safe = (s: string) => [...s.normalize('NFC').replace(/[\\/:*?"<>|\p{Cc}\p{Cf}\p{Cs}]+/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, LONGEST).join('').replace(/^[. ]+|[. ]+$/g, '')

/** "Title (Author).txt", which the Add a text page reads back (fromFileName). */
export function textFileName(title: string, author: string, ext = 'txt'): string {
  const t = safe(title) || 'Untitled'
  const a = safe(author).replace(/[()]/g, '')
  const name = a ? `${t} (${a})` : t
  // Names Windows keeps for itself.
  return `${/^(con|prn|aux|nul|com\d|lpt\d)(\.|$| )/i.test(name) ? `_${name}` : name}.${ext}`
}

/** The title and author a file name suggests; only suggestions, shown to be checked. */
export function fromFileName(name: string): { title: string, author: string } {
  const bare = name.replace(/\.[^.]+$/, '')
  const m = /^(.+) \(([^()]+)\)$/.exec(bare)
  // "(2)" is what a browser or unique() adds to a name already taken.
  if (m && !/^\d+$/.test(m[2]!)) return { title: m[1]!, author: m[2]! }
  // A name with no spaces is one written with hyphens or underscores in their place.
  return { title: /\s/.test(bare) ? bare : bare.replace(/[-_]+/g, ' '), author: '' }
}

/** Names told apart, whatever their case: "A.txt", "A (2).txt". */
export function unique(names: readonly string[]): string[] {
  const taken = new Set<string>()
  return names.map((n) => {
    const at = n.lastIndexOf('.')
    let out = n
    for (let k = 2; taken.has(out.toLowerCase()); k++) out = `${n.slice(0, at)} (${k})${n.slice(at)}`
    taken.add(out.toLowerCase())
    return out
  })
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
export function crc32(b: Uint8Array): number {
  let c = 0xFFFFFFFF
  for (const x of b) c = CRC[(c ^ x) & 255]! ^ (c >>> 8)
  return (c ^ 0xFFFFFFFF) >>> 0
}

/** A .zip of text files, uncompressed, names in UTF-8. */
export function zip(files: readonly { name: string, text: string }[], now: Date): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder()
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  const local: Uint8Array[] = []
  const central: Uint8Array[] = []
  let at = 0
  for (const f of files) {
    const name = enc.encode(f.name)
    const body = enc.encode(f.text)
    // The fields the local and the central header share.
    const shared = new DataView(new ArrayBuffer(26))
    ;[20, 0x0800, 0, time, date].forEach((v, i) => shared.setUint16(i * 2, v, true))
    ;[crc32(body), body.length, body.length].forEach((v, i) => shared.setUint32(10 + i * 4, v, true))
    shared.setUint16(22, name.length, true)
    const s = new Uint8Array(shared.buffer)
    const head = new Uint8Array(30 + name.length)
    head.set([0x50, 0x4B, 3, 4])
    head.set(s, 4)
    head.set(name, 30)
    const entry = new Uint8Array(46 + name.length)
    entry.set([0x50, 0x4B, 1, 2, 20, 0])
    entry.set(s, 6)
    new DataView(entry.buffer).setUint32(42, at, true)
    entry.set(name, 46)
    local.push(head, body)
    central.push(entry)
    at += head.length + body.length
  }
  const size = central.reduce((n, c) => n + c.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054B50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, size, true)
  end.setUint32(16, at, true)
  const out = new Uint8Array(at + size + 22)
  let p = 0
  for (const part of [...local, ...central, new Uint8Array(end.buffer)]) {
    out.set(part, p)
    p += part.length
  }
  return out
}
