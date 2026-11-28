import { toStored } from '../../core/ranges.ts'
import type { Work } from '../../core/work.ts'
import type { NoteRow } from '~/storage/db'
import { deleteNote, notesFor, saveNote, updateNote } from '~/storage/repo'

/**
 * Your notes on a work (utenat.config.ts, notes): kept in this browser and in backups,
 * tied to their words by word ids. `byLine` maps each printed line (index into
 * file.lines) to the notes that start on it.
 */
export function useNotes(work: Ref<Work | undefined>) {
  const notes = shallowRef<NoteRow[]>([])
  const reload = async () => {
    notes.value = work.value && import.meta.client ? await notesFor(useDb(), work.value.file.work.id) : []
  }
  watch(work, reload, { immediate: true })

  /** Where a note starts: its first word's line, or -1 if its words are gone from the text. */
  const lineOf = (n: NoteRow) => {
    const w = work.value
    const i = w?.indexOf(n.from)
    return w && i !== undefined ? w.lineAt(i) : -1
  }
  const byLine = computed(() => {
    const m = new Map<number, NoteRow[]>()
    for (const n of notes.value) {
      const l = lineOf(n)
      if (l < 0) continue
      m.set(l, [...(m.get(l) ?? []), n])
    }
    return m
  })

  return {
    notes,
    byLine,
    lineOf,
    async add(from: number, to: number, text: string) {
      const w = work.value
      if (!w || !text.trim()) return
      await saveNote(useDb(), toStored(w, from, to), text.trim())
      await reload()
    },
    async save(id: string, text: string) {
      if (!text.trim()) await deleteNote(useDb(), id)
      else await updateNote(useDb(), id, text.trim())
      await reload()
    },
    async remove(id: string) {
      await deleteNote(useDb(), id)
      await reload()
    },
  }
}
