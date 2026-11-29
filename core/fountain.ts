// Reads Fountain (fountain.io), the plain text form of a screenplay, as a script's lines.
// Dialogue is spoken; action, scene headings, and parentheticals are stage directions.
// Framework-free.

import type { SourceLine } from './script.ts'

const SCENE = /^(?:INT|EXT|EST|INT\.?\/EXT|I\/E)[. ]/i
/** Emphasis is a mark on the page, not a word; "\*" is an asterisk. */
const plain = (s: string) => s.replace(/\\[*_]|\*{1,3}|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, m => (m.startsWith('\\') ? m[1]! : ''))
/** Takes out everything from `open` to `close`, scanning once; what is not closed stays. */
function without(s: string, open: string, close: string, keep: (x: string) => string): string {
  let out = ''
  let at = 0
  for (;;) {
    const a = s.indexOf(open, at)
    const b = a < 0 ? -1 : s.indexOf(close, a + open.length)
    if (b < 0) return out + s.slice(at)
    out += s.slice(at, a) + keep(s.slice(a, b))
    at = b + close.length
  }
}
/** Notes and cut material, with the breaks inside cut material kept so that blank lines still count. */
const cut = (s: string) => without(without(s, '/*', '*/', x => x.replace(/[^\n]/g, '')), '[[', ']]', () => '')
/** A scene heading without its number, "#12A#". */
function unnumbered(s: string): string {
  const t = s.trimEnd()
  const a = t.endsWith('#') ? t.lastIndexOf('#', t.length - 2) : -1
  return a > 0 ? t.slice(0, a).trimEnd() : t
}
/** A name and what is in round brackets after it. */
function nameOf(s: string): { name: string, ext: string } {
  const t = s.trim()
  const a = t.endsWith(')') ? t.lastIndexOf('(') : -1
  return a > 0 ? { name: t.slice(0, a).trim(), ext: t.slice(a) } : { name: t, ext: '' }
}

/** The title page: "Key: value", from the first line to the first blank one. */
function titlePage(lines: readonly string[]): { end: number, title: string, author: string } {
  const none = { end: 0, title: '', author: '' }
  if (!/^(?:title|credit|author|authors|source|draft date|date|contact|copyright|notes|revision):/i.test(lines[0] ?? '')) return none
  let end = lines.findIndex(l => !l.trim())
  if (end < 0) end = lines.length
  const value = (key: RegExp) => {
    const i = lines.slice(0, end).findIndex(l => key.test(l))
    if (i < 0) return ''
    const out = [lines[i]!.replace(key, '').trim()]
    for (let k = i + 1; k < end && /^\s/.test(lines[k]!); k++) out.push(lines[k]!.trim())
    return plain(out.filter(Boolean).join(' '))
  }
  return { end, title: value(/^title:/i), author: value(/^authors?:/i) }
}

const split = (raw: string) => cut(raw.replace(/\r\n?/g, '\n').replace(/^﻿/, '')).split('\n')
export function fountainTitle(raw: string): { title: string, author: string } {
  const { title, author } = titlePage(split(raw))
  return { title, author }
}

export function readFountain(raw: string): SourceLine[] {
  const all = split(raw)
  const out: SourceLine[] = []
  const stage = (text: string, label = false, scene = false) => {
    const t = plain(text.trim())
    if (t) out.push({ type: 'stage', text: t, label, ...(scene ? { scene: true as const } : {}) })
  }
  let speaker: string | undefined
  let opens = false
  /** A parenthetical waiting for the line it goes with. */
  let before = ''
  const flush = () => {
    if (before) stage(before)
    before = ''
  }
  for (let i = titlePage(all).end; i < all.length; i++) {
    const line = all[i]!
    const t = line.trim()
    if (!t) {
      // Two spaces on a line of dialogue keep it going (a pause); an empty line ends it.
      if (!(speaker !== undefined && /^ {2}/.test(line))) {
        flush()
        speaker = undefined
      }
      continue
    }
    if (speaker !== undefined) {
      if (t.startsWith('(') && t.endsWith(')')) {
        before = [before, plain(t)].filter(Boolean).join(' ')
        continue
      }
      const said = plain(t.startsWith('~') ? t.slice(1).trimStart() : t)
      // Nothing but emphasis marks: no words, and no line.
      if (!said.trim()) continue
      const text = before ? `${before} ${said}` : said
      out.push({ type: 'line', text, lead: 0, gap: false, stage: before ? [[0, before.length]] : [], speaker, ...(opens ? { opens } : {}) })
      before = ''
      opens = false
      continue
    }
    if (t.startsWith('!')) stage(t.slice(1))
    else if (/^={3,}$/.test(t) || t.startsWith('#') || /^=(?!=)/.test(t)) continue
    else if (/^\.(?![.\s])/.test(t)) stage(unnumbered(t.slice(1)), true, true)
    else if (SCENE.test(t)) stage(unnumbered(t), true, true)
    else if (t.startsWith('>')) stage(t.endsWith('<') ? t.slice(1, -1) : t.slice(1), !t.endsWith('<'))
    else if (t.endsWith('TO:') && !/\p{Ll}/u.test(t)) stage(t, true)
    else {
      const forced = t.startsWith('@')
      const { name, ext } = nameOf((t.endsWith('^') ? t.slice(0, -1) : t).slice(forced ? 1 : 0))
      const follows = !!(all[i + 1] ?? '').trim()
      const alone = i === 0 || !all[i - 1]!.trim()
      if (follows && alone && name && (forced || (/\p{Lu}/u.test(name) && !/\p{Ll}/u.test(name)))) {
        speaker = plain(name)
        opens = true
        before = /CONT/i.test(ext) ? '' : ext
      }
      else if (t.startsWith('~')) stage(t.slice(1))
      else stage(t)
    }
  }
  flush()
  return out
}
