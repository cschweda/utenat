// Whether a stored or restored text is one the app can read: every part of it, not only
// its outline. A file can have been made by anyone. Framework-free.

import type { WorkFile } from './schema.ts'

const int = (v: unknown): v is number => Number.isSafeInteger(v)
const str = (v: unknown, most = 400): v is string => typeof v === 'string' && v.length <= most
const list = (v: unknown, most: number): v is unknown[][] => Array.isArray(v) && v.length <= most && v.every(x => Array.isArray(x))

/** Whether this is one of a person's own texts, whole and sound. Takes time in proportion to its size. */
export function isReadableText(file: unknown): file is WorkFile {
  const f = file as Partial<WorkFile> | null
  if (!f || typeof f !== 'object' || f.schema !== 1) return false
  const w = f.work as unknown as Record<string, unknown> | null
  const source = w && typeof w === 'object' ? w.source as Record<string, unknown> | null : null
  if (!w || !str(w.title, 10_000) || !str(w.author, 10_000) || !source || typeof source !== 'object' || !str(source.sha256)) return false
  const tok = f.tok
  if (!tok || typeof tok !== 'object' || typeof tok.k !== 'string' || !tok.k.length || !/^[wps]+$/.test(tok.k)) return false
  const n = tok.k.length
  if (n > 2_000_000 || !Array.isArray(tok.id) || tok.id.length !== n || !tok.id.every(int)) return false
  let words = 0
  for (const c of tok.k) if (c !== 's') words++
  if (!Array.isArray(tok.t) || tok.t.length !== words || !tok.t.every(x => typeof x === 'string' && x.length > 0)) return false
  // Every id is a whole number above zero, used once.
  const ids = new Set<number>()
  let id = 0
  for (const d of tok.id) {
    id += d
    if (id <= 0 || id > 1e12 || ids.has(id)) return false
    ids.add(id)
  }
  // (`empty`: until 29 November 2026 a Fountain line of nothing but "*" was stored as a line with no words.)
  /** Ranges in order, none over another: each token is then looked at once, however many there are. */
  const apart = (rows: unknown[][], a: number, b: number, empty = false) => {
    let last = -1
    return rows.every((r) => {
      const [x, y] = [r[a], r[b]]
      if (!int(x) || !int(y) || x <= last || y < x - (empty ? 1 : 0) || y >= n) return false
      last = Math.max(last, y)
      return true
    })
  }
  if (!list(f.lines, n) || !f.lines.length || !apart(f.lines, 3, 4, true) || !f.lines.every(l => str(l[0]) && int(l[1]) && ['v', 's', 'p'].includes(l[2] as string) && int(l[5]) && int(l[6]) && int(l[7]))) return false
  if (!list(f.units, n) || !apart(f.units, 0, 1)) return false
  if (!list(f.speakers, n) || !f.speakers.every(s => str(s[0], 10_000) && str(s[1], 10_000))) return false
  const speakers = f.speakers.length
  if (!list(f.speeches, n) || !apart(f.speeches, 1, 2, true) || !f.speeches.every(s => int(s[0]) && s[0] >= 0 && s[0] < speakers)) return false
  if (!list(f.sections, n) || !f.sections.length || !apart(f.sections, 3, 4) || !f.sections.every(s => str(s[0]) && int(s[1]) && int(s[2]))) return false
  if (f.sectionTitles !== undefined && !(Array.isArray(f.sectionTitles) && f.sectionTitles.length === f.sections.length && f.sectionTitles.every(t => str(t, 250_000)))) return false
  if (f.partTitles !== undefined && !(Array.isArray(f.partTitles) && f.partTitles.length <= n && f.partTitles.every(t => str(t, 250_000)))) return false
  if (!list(f.stage, n) || !apart(f.stage, 2, 3) || !f.stage.every(s => str(s[0]) && str(s[1]) && (s[4] === 0 || s[4] === 1))) return false
  if (!list(f.marks, 2 * n) || !f.marks.every(m => str(m[0]) && int(m[1]) && int(m[2]) && m[1] >= 0 && m[2] < n && m[1] <= m[2] && (m[0] !== 'added' && m[0] !== 'gap'))) return false
  return !!f.markLabels && typeof f.markLabels === 'object' && !Array.isArray(f.markLabels)
}
