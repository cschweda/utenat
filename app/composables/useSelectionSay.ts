import type { Chunk } from '../../core/speech.ts'
import type { Work } from '../../core/work.ts'

/**
 * Select-and-listen: the exact words of a selection in the scene text, as Say it chunks
 * (one per printed line it touches). Stage directions, speaker names, and line numbers
 * inside the selection are skipped, as Say it always skips them.
 */
export function selectionChunks(root: HTMLElement, work: Work, respell: (t: string) => string): Chunk[] {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || !sel.rangeCount) return []
  const range = sel.getRangeAt(0)
  if (!root.contains(range.commonAncestorContainer)) return []

  const byLine = new Map<number, string>()
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!range.intersectsNode(n)) continue
    const el = n.parentElement!
    if (el.closest('.sd, .sd-row, .speaker-row, button, .gap, rt, rp')) continue
    const host = el.closest<HTMLElement>('[data-line]')
    if (!host) continue
    let text = n.textContent ?? ''
    if (n === range.endContainer) text = text.slice(0, range.endOffset)
    if (n === range.startContainer) text = text.slice(range.startOffset)
    const line = Number(host.dataset.line)
    byLine.set(line, (byLine.get(line) ?? '') + text)
  }
  const out: Chunk[] = []
  for (const [line, raw] of byLine) {
    const text = raw.replace(/\s+/g, ' ').trim()
    if (!text) continue
    const l = work.file.lines[line]!
    const sp = work.speechAt(l[3])
    out.push({ text, say: respell(text), lines: [line], speaker: sp >= 0 ? work.file.speeches[sp]![0] : -1, from: l[3], to: l[4] })
  }
  return out
}
