// Converts a Folger Shakespeare XML file into one JSON file per play, in the schema
// in core/schema.ts. Run with no arguments to convert every play in utenat.config.ts:
//
//   node scripts/convert-folger.ts
//   node scripts/convert-folger.ts sources/folger/folger-xml/Mac.xml
//
// What the Folger files encode, and why this reads them the way it does, is in
// docs/SOURCES.md. Two rules matter most:
//   - Folger records a few passages with two lineations. A line marker counts only
//     when it has no edRef or its edRef includes #lemma (the current text).
//   - Word ids are Folger's own and are kept exactly; nothing is renumbered.

import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { SCHEMA_VERSION } from '../core/schema.ts'
import type { DrillUnit, Line, LineKind, Mark, Section, Speaker, Speech, StageDirection, TokenKind, WorkFile } from '../core/schema.ts'
import utenat from '../utenat.config.ts'
import { splitSentences } from '../core/sentences.ts'
import { descendants, find, parseXml, textOf } from './xml.ts'
import type { XmlElement } from './xml.ts'

// What to convert, and where, comes from utenat.config.ts (libraries.shakespeare).
const LIBRARY = 'shakespeare'
const lib = utenat.libraries[LIBRARY]

/** Source file name → output name, in the order the config lists them. */
export const plays: Record<string, string> = Object.fromEntries(lib.works.filter(w => !('kind' in w)).map(w => [w.source, w.slug]))

const SOURCE_DIR = lib.sourceDir
const OUT_DIR = lib.outDir
const LICENSE = lib.license

const tokenElements: Record<string, TokenKind> = { w: 'w', pc: 'p', c: 's' }
const idPrefix: Record<TokenKind, string> = { w: 'w', p: 'p', s: 'c' }
/** Tokens inside these are labels, not text: speaker names, headings, running heads. */
const notText = new Set(['speaker', 'head', 'fw'])
/** An <app> holds readings; only one marked #lemma is the current text (Richard III 4.4.27). */
const isCurrentReading = (el: XmlElement) => el.name === 'rdg' && (el.attrs.wit ?? '').split(/\s+/).includes('#lemma')
const lineKinds: Record<string, LineKind> = { '#verse': 'v', '#short': 's', '#prose': 'p' }
/** The Two Noble Kinsmen: a comma Folger tags as a space. Read as the comma it is. */
const isTaggedComma = (file: string, id: string | undefined) => basename(file) === 'TNK.xml' && id === 'c0441040'
const markKinds = new Set(['emend', 'texta', 'textb'])

export interface ConvertOptions {
  file: string
  sha256: string
  slug: string
}

export function convertFolger(xml: string, opts: ConvertOptions): WorkFile {
  const root = parseXml(xml)
  const body = find(root, 'body')
  if (!body) throw new Error(`${opts.file}: no <body>`)

  // ---- Tokens, in document order --------------------------------------------------
  const kind: TokenKind[] = []
  const num: number[] = []
  const text: string[] = []
  const index = new Map<string, number>()
  const gaps: number[] = []

  const collect = (el: XmlElement, skipping: boolean) => {
    for (const c of el.children) {
      if (typeof c === 'string') continue
      const k = isTaggedComma(opts.file, c.attrs['xml:id']) ? 'p' : tokenElements[c.name]
      if (c.name === 'app') {
        for (const r of c.children) if (typeof r !== 'string' && isCurrentReading(r)) collect(r, skipping)
        continue
      }
      if (!k) {
        // Troilus's preface is the 1609 publisher's, not the play's.
        collect(c, skipping || notText.has(c.name) || (c.name === 'div1' && c.attrs.type === 'preface'))
        continue
      }
      if (skipping) continue
      const t = textOf(c)
      // A word the early printings lack, left blank by the editors ("And either ⟨ ⟩ the
      // devil"): keep it as an empty word with its id, and mark it, so the gap shows.
      const gap = k === 'w' && t === '' && c.children.some(x => typeof x !== 'string' && x.name === 'gap')
      if (t === '' && !gap) continue // a token removed in a revision keeps its id with no text
      if (gap) gaps.push(kind.length)
      if (k === 's' && t !== ' ') throw new Error(`${opts.file}: space token ${c.attrs['xml:id']} holds ${JSON.stringify(t)}`)
      const id = c.attrs['xml:id']
      if (!id || (id[0] !== idPrefix[k] && !isTaggedComma(opts.file, id))) throw new Error(`${opts.file}: unexpected id ${id} on <${c.name}>`)
      index.set(id, kind.length)
      kind.push(k)
      num.push(Number(id.slice(1)))
      text.push(t)
    }
  }
  collect(body, false)

  const rangeOf = (el: XmlElement): [number, number] | null => {
    let from = Infinity
    let to = -1
    for (const d of descendants(el)) {
      const i = d.attrs['xml:id'] ? index.get(d.attrs['xml:id']) : undefined
      if (i === undefined) continue
      if (i < from) from = i
      if (i > to) to = i
    }
    return to < 0 ? null : [from, to]
  }

  // ---- Sections: every div2 inside an act is a scene, whatever its type says --------
  // (King Lear 4.4 is encoded as <div2 type="act">.)
  const sections: Section[] = []
  // Outside the acts: a prologue, epilogue, or induction of its own (Henry V's Prologue,
  // Henry IV Part 2's Induction), or an induction in scenes (The Taming of the Shrew).
  // The front of a play is act 0; what follows the last act is listed with it.
  let lastAct = 0
  const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1)
  for (const part of descendants(body)) {
    if (part.name !== 'div1' || part.attrs.type === 'preface') continue
    const isAct = part.attrs.type === 'act'
    const type = part.attrs.type ?? ''
    const a = isAct ? Number(part.attrs.n) : lastAct
    if (isAct) lastAct = a
    else if (!['prologue', 'epilogue', 'induction'].includes(type)) throw new Error(`${opts.file}: unknown part type ${type}`)
    const scenes = part.children.filter((c): c is XmlElement => typeof c !== 'string' && c.name === 'div2')
    if (!isAct && !scenes.length) {
      const r = rangeOf(part)
      if (r) sections.push([cap(type), a, 0, r[0], r[1]])
      continue
    }
    for (const scene of scenes) {
      const r = rangeOf(scene)
      if (!r) continue
      const s = Number(scene.attrs.n)
      const t = scene.attrs.type ?? 'scene'
      // A prologue or epilogue inside an act is labeled by its type, scene 0; a chorus by
      // its act too, since a play can have one in every act ("2.Chorus").
      const label = !isAct ? `${cap(type)}.${s}` : Number.isInteger(s) ? `${a}.${s}` : t === 'chorus' ? `${a}.Chorus` : cap(t)
      sections.push([label, a, Number.isInteger(s) ? s : 0, r[0], r[1]])
    }
  }
  if (new Set(sections.map(x => x[0])).size !== sections.length) throw new Error(`${opts.file}: two sections share an address`)

  // ---- Lines -----------------------------------------------------------------------
  const ftlnOf = (ref: string | undefined) => (ref ? Number(/ftln-(\d+)/.exec(ref)?.[1] ?? 0) : 0)
  const raw: Line[] = []
  for (const m of descendants(body)) {
    if (m.name !== 'milestone' || m.attrs.unit !== 'ftln') continue
    const edRef = m.attrs.edRef
    if (edRef && !edRef.split(/\s+/).includes('#lemma')) continue // an older edition's lineation
    const lk = lineKinds[m.attrs.ana ?? '']
    if (!lk) throw new Error(`${opts.file}: line ${m.attrs.n} has no verse/short/prose type (${m.attrs.ana})`)
    const idx = (m.attrs.corresp ?? '').split(/\s+/).map(r => index.get(r.replace(/^#/, ''))).filter((i): i is number => i !== undefined)
    if (!idx.length) continue
    // A turned-under row links back with `prev` too; it finishes that line rather than sharing it.
    const turned = (m.attrs.rend ?? '').split(/\s+/).includes('turnunder')
    const prev = ftlnOf(m.attrs.prev)
    raw.push([m.attrs.n!, ftlnOf(m.attrs['xml:id']), lk, Math.min(...idx), Math.max(...idx), turned ? 0 : prev, ftlnOf(m.attrs.next), turned ? prev : 0])
  }
  const kept = new Set(raw.map(l => l[1]))
  // A shared-line link is kept only where both ends agree. Folger links four lines one
  // way only (Macbeth 4.1.163, Hamlet 1.5.175 and 2.1.27, King Lear 1.4.240; see
  // docs/SOURCES.md). A link affects only the stepped layout: every share is its own
  // numbered line and drill unit either way. This also drops the `next` that sometimes
  // points at a turned-under row, whose own `prev` became `continues` above.
  const prevOf = new Map(raw.map(l => [l[1], l[5]]))
  const nextOf = new Map(raw.map(l => [l[1], l[6]]))
  const lines: Line[] = raw
    .map(([n, f, k, from, to, prev, next, cont]): Line => [
      n, f, k, from, to,
      prev && nextOf.get(prev) === f ? prev : 0,
      next && prevOf.get(next) === f ? next : 0,
      kept.has(cont) ? cont : 0,
    ])
    .sort((x, y) => x[3] - y[3])

  // ---- Speakers and speeches ----------------------------------------------------------
  const speakers: Speaker[] = []
  const speakerIndex = new Map<string, number>()
  const speeches: Speech[] = []
  for (const sp of descendants(body)) {
    if (sp.name !== 'sp') continue
    const r = rangeOf(sp)
    if (!r) continue
    const key = (sp.attrs.who ?? '').trim()
    if (!speakerIndex.has(key)) {
      const label = find(sp, 'speaker')
      const name = label
        ? [...descendants(label)].filter(d => d.name in tokenElements).map(textOf).join('')
        : ''
      speakerIndex.set(key, speakers.length)
      speakers.push([key, name])
    }
    speeches.push([speakerIndex.get(key)!, r[0], r[1]])
  }

  // ---- Stage directions ---------------------------------------------------------------
  // Headings printed in the text but never spoken ("Song.", "His oration to his soldiers.")
  // are <label>s. They are shown and never drilled, like a stage direction, so they are
  // kept in the same list with type "label".
  const stage: StageDirection[] = []
  for (const st of descendants(body)) {
    if (st.name !== 'stage' && st.name !== 'label') continue
    const r = rangeOf(st)
    if (!r) continue
    const insideLine = lines.some(l => l[3] < r[0] && r[1] < l[4])
    const inline = insideLine || (st.attrs.rend ?? '').split(/\s+/).includes('inline') ? 1 : 0
    stage.push([st.attrs.n ?? '', st.name === 'label' ? 'label' : st.attrs.type ?? '', r[0], r[1], inline])
  }
  const isStage = new Uint8Array(kind.length)
  for (const [, , from, to] of stage) isStage.fill(1, from, to + 1)

  // ---- Drill units: a verse line or share, or a prose sentence within one speech -------
  const units: DrillUnit[] = []
  const speechOf = (i: number) => speeches.findIndex(([, from, to]) => from <= i && i <= to)
  /** Trims spaces and stage-direction tokens off both ends; null if nothing is left. */
  const trim = (from: number, to: number): DrillUnit | null => {
    while (from <= to && (kind[from] === 's' || isStage[from])) from++
    while (to >= from && (kind[to] === 's' || isStage[to])) to--
    return from <= to ? [from, to] : null
  }
  const sentences = (idx: number[]) => splitSentences(idx, kind, text, trim)
  const unitOfLine = new Map<number, number>() // ftln → index in units, for turned-under rows
  let run: number[] = []
  let runSpeech = -2
  const flush = () => {
    units.push(...sentences(run))
    run = []
  }
  for (const [, ftln, k, from, to, , , continues] of lines) {
    if (k !== 'p') {
      flush()
      const u = trim(from, to)
      if (!u) continue // wholly a stage direction
      const host = continues ? unitOfLine.get(continues) : undefined
      if (host !== undefined) {
        units[host]![1] = u[1] // "Come, let me clutch" + "thee." is one line to drill
        unitOfLine.set(ftln, host)
        continue
      }
      unitOfLine.set(ftln, units.length)
      units.push(u)
      continue
    }
    const s = speechOf(from)
    if (s !== runSpeech) flush()
    runSpeech = s
    for (let i = from; i <= to; i++) if (!isStage[i]) run.push(i)
  }
  flush()


  // ---- Marks: emendations and text found in one early printing only --------------------
  const marks: Mark[] = []
  const used = new Set<string>()
  for (const p of descendants(root)) {
    if (p.name !== 'ptr') continue
    for (const a of (p.attrs.ana ?? '').split(/\s+/)) {
      const k = a.replace(/^#/, '')
      if (!markKinds.has(k)) continue
      const idx = (p.attrs.target ?? '').split(/\s+/).map(r => index.get(r.replace(/^#/, ''))).filter((i): i is number => i !== undefined)
      if (!idx.length) continue // points only at headings or speaker names
      marks.push([k, Math.min(...idx), Math.max(...idx)])
      used.add(k)
    }
  }
  for (const i of gaps) marks.push(['gap', i, i])
  marks.sort((x, y) => x[1] - y[1] || x[2] - y[2] || x[0].localeCompare(y[0]))
  const markLabels: Record<string, string> = {}
  // The source has no label for a gap; this one is ours.
  if (gaps.length) markLabels.gap = 'a word missing from the early printings, left blank by the editors'
  for (const i of descendants(root)) {
    const id = i.attrs['xml:id']
    if (i.name === 'interp' && id && used.has(id)) markLabels[id] = textOf(i).trim()
  }

  // ---- Metadata ---------------------------------------------------------------------------
  const titleStmt = find(root, 'titleStmt')
  const publication = find(root, 'publicationStmt')
  const work: WorkFile['work'] = {
    id: `${LIBRARY}/${opts.slug}`,
    title: titleStmt ? textOf(find(titleStmt, 'title')!).trim() : opts.slug,
    author: titleStmt ? textOf(find(titleStmt, 'author')!).trim() : 'William Shakespeare',
    library: LIBRARY,
    kind: 'play',
    source: {
      name: 'Folger Digital Texts',
      format: 'folger-xml',
      file: basename(opts.file),
      edition: find(root, 'edition')?.attrs.n ?? '',
      date: publication ? textOf(find(publication, 'date')!).trim() : '',
      sha256: opts.sha256,
    },
    license: LICENSE,
  }

  return {
    schema: SCHEMA_VERSION,
    work,
    speakers,
    tok: {
      k: kind.join(''),
      id: num.map((n, i) => (i === 0 ? n : n - num[i - 1]!)),
      t: text.filter((_, i) => kind[i] !== 's'),
    },
    sections,
    lines,
    speeches,
    stage,
    units,
    marks,
    markLabels,
  }
}

/** Reads, converts, and writes one source file. Returns the output path. */
export function convertFile(path: string, outDir = OUT_DIR): { out: string, data: WorkFile } {
  const name = basename(path)
  const slug = plays[name]
  if (!slug) throw new Error(`No output name for ${name}; add it to libraries.shakespeare.works in utenat.config.ts`)
  const buf = readFileSync(path)
  const data = convertFolger(buf.toString('utf8'), { file: path, sha256: createHash('sha256').update(buf).digest('hex'), slug })
  const out = join(outDir, `${slug}.json`)
  writeFileSync(out, JSON.stringify(data) + '\n')
  return { out, data }
}

if (import.meta.main) {
  const files = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(plays).map(f => join(SOURCE_DIR, f))
  for (const f of files) {
    const { out, data } = convertFile(f)
    const words = [...data.tok.k].filter(k => k === 'w').length
    console.log(`${out}: ${data.sections.length} scenes, ${data.speeches.length} speeches, ${data.lines.length} lines, ${words} words, ${data.units.length} drill units, ${data.stage.length} stage directions, ${data.marks.length} marks`)
  }
}
