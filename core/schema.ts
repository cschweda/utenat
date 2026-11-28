// The shape of one converted work: libraries/<library>/<work>.json.
// Approved in docs/SOURCES.md, section 3. Tokens are stored once, as parallel arrays;
// everything else is a range [from, to] of token indices, inclusive. Saved user data
// never stores indices: it stores word ids (see tokenId in ./text.ts), which survive
// a rebuild.

export const SCHEMA_VERSION = 1

/** Token kinds: w word, p punctuation, s space (always one " "). */
export type TokenKind = 'w' | 'p' | 's'

/** v verse, s short line (verse that cannot join a full metrical line), p prose. */
export type LineKind = 'v' | 's' | 'p'

export interface WorkSource {
  name: string
  /**
   * folger-xml: converted at build time; gutenberg-text: a Project Gutenberg plain-text
   * edition, and wikisource: a Wikisource transcription, both converted at build time;
   * text: your own text, built in the browser at import.
   */
  format: 'folger-xml' | 'gutenberg-text' | 'usfm' | 'wikisource' | 'text'
  file: string
  /** The edition number the source declares, e.g. "0.9.2.1". */
  edition: string
  /** The date the source declares. Not reliable on its own; the hash is. */
  date: string
  sha256: string
}

export interface WorkMeta {
  id: string
  title: string
  author: string
  library: string
  /** play: acts and scenes, speakers. poem: books or poems, no speakers. text: your own. */
  kind: 'play' | 'poem' | 'text'
  source: WorkSource
  license: string
}

/** [speaker key, label as printed]. The key is Folger's `who`, or "" when a speech has none. */
export type Speaker = [key: string, label: string]

/** [label "1.7", act, scene, from, to]. A prologue or epilogue: label "Epilogue", scene 0. */
export type Section = [label: string, act: number, scene: number, from: number, to: number]

/**
 * [n "1.7.1", ftln, kind, from, to, prev ftln, next ftln, continues ftln]
 * - prev / next: each speaker's share of a split verse line is its own line, as Folger
 *   numbers it; prev and next link the shares (0 when there is none).
 * - continues: a turned-under row, the end of a verse line too long for the printed
 *   page ("Come, let me clutch / thee."). Folger numbers the row; this names the line
 *   it finishes, and the two are drilled as one unit. 0 for an ordinary line.
 * A line's range can contain an inline stage direction: skip tokens that fall inside a
 * stage range when reading it. A line can also lie wholly inside a stage direction
 * (Hamlet's dumb show); it is shown and numbered but never drilled.
 */
export type Line = [n: string, ftln: number, kind: LineKind, from: number, to: number, prev: number, next: number, continues: number]

/** [speaker index, from, to] */
export type Speech = [speaker: number, from: number, to: number]

/**
 * [n "SD 1.7.0", type, from, to, inline 0|1]. Never hidden, prompted, or counted.
 * Also holds headings printed in the text but never spoken ("Song."), with type "label".
 */
export type StageDirection = [n: string, type: string, from: number, to: number, inline: 0 | 1]

/** [from, to]: what one prompt covers. A verse line or share, or one prose sentence. */
export type DrillUnit = [from: number, to: number]

/**
 * [kind, from, to]: emend (editorial emendation), texta / textb (text in one early
 * printing only), gap (an empty word the editors left blank; nothing to recite), added
 * (words the King James translators supplied, printed in italics).
 */
export type Mark = [kind: string, from: number, to: number]

export interface WorkFile {
  schema: typeof SCHEMA_VERSION
  work: WorkMeta
  speakers: Speaker[]
  tok: {
    /** One character per token: w, p, or s. */
    k: string
    /** Numeric part of each token's source id, delta-encoded: id[0], then differences. */
    id: number[]
    /** Text of each w and p token, in order. Spaces are not stored. */
    t: string[]
  }
  sections: Section[]
  /**
   * Optional, added after schema 1 shipped (readers without it still work): the name
   * shown for each section, parallel to sections ("Book IV", "The Flea"). Plays leave
   * it out and are named "Act 1, Scene 7".
   */
  sectionTitles?: string[]
  /** Optional: names of the parts that group sections, by Section's second field ("Songs and Sonets"). */
  partTitles?: string[]
  lines: Line[]
  speeches: Speech[]
  stage: StageDirection[]
  units: DrillUnit[]
  marks: Mark[]
  /** What each mark kind means in this work, from the source. Differs between plays. */
  markLabels: Record<string, string>
}
