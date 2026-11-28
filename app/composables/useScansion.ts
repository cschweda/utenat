import { lineWords, packMarks, showMarks, unpackMarks } from '../../core/scansion.ts'
import type { Work } from '../../core/work.ts'
import { deleteScansionEdit, saveScansionEdit, scansionEdits } from '~/storage/repo'

/**
 * Stress marks for a work's verse: the suggestion made at build time (approximate), with
 * your own edits over it (kept in this browser and in backups).
 */
export function useScansion(work: Ref<Work | undefined>) {
  const suggested = shallowRef<Record<string, string>>({})
  const edits = shallowRef<Map<string, string>>(new Map())
  watch(work, async (w) => {
    suggested.value = {}
    edits.value = new Map()
    if (!w || !import.meta.client) return
    const id = w.file.work.id
    const [s, e] = await Promise.all([id.startsWith('mine/') ? undefined : fetchScansion(id), scansionEdits(useDb(), id)])
    suggested.value = s ?? {}
    edits.value = e
  }, { immediate: true })

  /** Each spoken word of a line, with its marks (your edit, else the suggestion). */
  function lineMarks(line: number): { token: number, marks: string }[] | undefined {
    const w = work.value
    if (!w) return undefined
    const words = lineWords(w, line)
    if (!words.length) return undefined
    const first = w.tokens.id[words[0]!]!
    const packed = edits.value.get(first) ?? suggested.value[first]
    if (!packed) return undefined
    const marks = unpackMarks(packed)
    if (marks.length !== words.length) return undefined
    return words.map((token, k) => ({ token, marks: marks[k]! }))
  }
  /** Token index → its marks as drawn, for every word of the work that has them. */
  const byToken = computed(() => {
    const w = work.value
    const m = new Map<number, string>()
    if (!w || (!Object.keys(suggested.value).length && !edits.value.size)) return m
    w.file.lines.forEach((l, k) => {
      if (l[2] === 'p') return
      for (const x of lineMarks(k) ?? []) if (x.marks) m.set(x.token, showMarks(x.marks))
    })
    return m
  })
  const isEdited = (line: number) => {
    const w = work.value
    const words = w ? lineWords(w, line) : []
    return !!w && !!words.length && edits.value.has(w.tokens.id[words[0]!]!)
  }

  return {
    byToken,
    lineMarks,
    isEdited,
    hasMarks: (line: number) => !!lineMarks(line),
    /** A line's syllables, weak and strong, run together. */
    syllables: (line: number) => lineMarks(line)?.map(x => x.marks).join(''),
    async save(line: number, marks: string[]) {
      const w = work.value!
      const first = w.tokens.id[lineWords(w, line)[0]!]!
      const packed = packMarks(marks)
      if (packed === suggested.value[first]) await deleteScansionEdit(useDb(), w.file.work.id, first)
      else await saveScansionEdit(useDb(), w.file.work.id, first, packed)
      edits.value = await scansionEdits(useDb(), w.file.work.id)
    },
    async reset(line: number) {
      const w = work.value!
      await deleteScansionEdit(useDb(), w.file.work.id, w.tokens.id[lineWords(w, line)[0]!]!)
      edits.value = await scansionEdits(useDb(), w.file.work.id)
    },
    suggestedFor(line: number): string[] | undefined {
      const w = work.value
      if (!w) return undefined
      const words = lineWords(w, line)
      const s = words.length ? suggested.value[w.tokens.id[words[0]!]!] : undefined
      return s ? unpackMarks(s) : undefined
    },
  }
}
