import type { Work } from '../../core/work.ts'
import type { NotesFile } from '../../scripts/yale.ts'

export interface Gloss { from: number, to: number, text: string, note?: string }

const cache = new Map<string, Promise<NotesFile | undefined>>()
function fetchNotes(workId: string): Promise<NotesFile | undefined> {
  let p = cache.get(workId)
  if (!p) {
    const url = (useRuntimeConfig().public.notesUrls as Record<string, string> | undefined)?.[workId]
    p = url ? fetch(url).then(r => (r.ok ? r.json() : undefined)) : Promise.resolve(undefined)
    p.catch(() => cache.delete(workId))
    cache.set(workId, p)
  }
  return p
}

/** The Yale Shakespeare's notes on a work, when they are turned on: downloaded only then. */
export function useGlosses(work: Ref<Work | undefined>) {
  const { scholarlyNotes } = useReaderSettings()
  const file = shallowRef<NotesFile>()
  watch([work, scholarlyNotes], async ([w, on]) => {
    file.value = undefined
    if (!w || !on || !import.meta.client) return
    const f = await fetchNotes(w.file.work.id).catch(() => undefined)
    if (work.value === w && scholarlyNotes.value) file.value = f
  }, { immediate: true })
  const glosses = computed<Gloss[]>(() => {
    const w = work.value
    const f = file.value
    if (!w || !f) return []
    return f.glosses.flatMap(([a, b, text, n]) => {
      const from = w.indexOf(a)
      const to = w.indexOf(b)
      return from === undefined || to === undefined || to < from ? [] : [{ from, to, text, ...(n >= 0 ? { note: f.notes[n] } : {}) }]
    })
  })
  /** Token index → the gloss it is part of. Where two overlap, the shorter: the more exact. */
  const byToken = computed(() => {
    const m = new Map<number, Gloss>()
    for (const g of [...glosses.value].sort((x, y) => (y.to - y.from) - (x.to - x.from))) for (let i = g.from; i <= g.to; i++) m.set(i, g)
    return m
  })
  return { byToken, glosses, source: computed(() => file.value?.source) }
}
