import type { TokenKind, WorkFile } from './schema.ts'

/** The tokens of a work, decoded once: kinds, full source ids, and text. */
export interface Tokens {
  kind: TokenKind[]
  id: string[]
  text: string[]
}

const prefix: Record<TokenKind, string> = { w: 'w', p: 'p', s: 'c' }

/** Decodes the compact token arrays. Ids come back exactly as the source wrote them, e.g. "w0066730". */
export function decodeTokens(file: WorkFile): Tokens {
  const kind = [...file.tok.k] as TokenKind[]
  const id: string[] = []
  const text: string[] = []
  let n = 0
  let t = 0
  for (let i = 0; i < kind.length; i++) {
    n += file.tok.id[i]!
    id.push(prefix[kind[i]!] + String(n).padStart(7, '0'))
    text.push(kind[i] === 's' ? ' ' : file.tok.t[t++]!)
  }
  return { kind, id, text }
}

export interface RangeTextOptions {
  /** Leave out tokens for which this is true, such as stage directions. */
  skip?: (i: number) => boolean
  /**
   * True for a token that starts a printed line. The sources store no space at a line
   * break (the break itself separates the words), so when a range runs across one, as
   * a prose sentence does, a single space stands in for it.
   */
  lineStart?: (i: number) => boolean
}

/**
 * True when tokens a and b (b after a, nothing between) need a space the source does
 * not store. Two words never touch in the Folger text except across a printed line
 * break, such as inside a stage direction set on two lines ("Servants / with").
 * Punctuation does touch words ("—Go"), so only word-to-word counts.
 */
export function missingSpace(tokens: Tokens, a: number, b: number): boolean {
  return tokens.kind[a] === 'w' && tokens.kind[b] === 'w'
}

/** The exact text of tokens from..to, inclusive. */
export function rangeText(tokens: Tokens, from: number, to: number, opts: RangeTextOptions = {}): string {
  let s = ''
  let prev = -1
  for (let i = from; i <= to; i++) {
    if (opts.skip?.(i)) continue
    const needsSpace = prev >= 0 && !s.endsWith(' ') && tokens.kind[i] !== 's'
      && ((opts.lineStart?.(i) ?? false) || missingSpace(tokens, prev, i))
    if (needsSpace) s += ' '
    s += tokens.text[i]
    prev = i
  }
  return s
}

/** A lookup that is true for the first token of every line. */
export function lineStartMask(file: WorkFile): (i: number) => boolean {
  const mask = new Uint8Array(file.tok.k.length)
  for (const line of file.lines) mask[line[3]] = 1
  return i => mask[i] === 1
}

/** A lookup that is true for every token inside a stage direction. */
export function stageMask(file: WorkFile): (i: number) => boolean {
  const mask = new Uint8Array(file.tok.k.length)
  for (const [, , from, to] of file.stage) mask.fill(1, from, to + 1)
  return i => mask[i] === 1
}
