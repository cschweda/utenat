<script setup lang="ts">
import utenat from '~~/utenat.config'
import type { Work } from '../../core/work.ts'
import type { NoteRow } from '~/storage/db'

/**
 * Notes on some words (utenat.config.ts, notes): the notes already on them, each editable,
 * and a new one when `adding` is given. Kept in this browser and in backups, never sent
 * anywhere. A modal on desktop, a sheet on the phone.
 */
const props = defineProps<{ work: Work, notes: NoteRow[], adding?: { from: number, to: number } }>()
const emit = defineEmits<{ add: [from: number, to: number, text: string], save: [id: string, text: string], remove: [id: string] }>()
const open = defineModel<boolean>('open', { required: true })

const phone = useIsPhone()
const UModal = resolveComponent('UModal')
const UDrawer = resolveComponent('UDrawer')
const draft = ref('')
const edits = ref<Record<string, string>>({})
const confirmDelete = ref('')
watch(open, (v) => {
  if (!v) return
  draft.value = ''
  confirmDelete.value = ''
  edits.value = Object.fromEntries(props.notes.map(n => [n.id, n.text]))
}, { immediate: true })

/** The words a note is on, as printed (shortened). */
function words(from: number, to: number) {
  const t = props.work.text(from, to)
  return t.length > 300 ? `${t.slice(0, 300)}…` : t
}
const range = (n: NoteRow) => {
  const a = props.work.indexOf(n.from)
  const b = props.work.indexOf(n.to)
  return a !== undefined && b !== undefined ? words(a, b) : ''
}
function addNow() {
  if (!props.adding || !draft.value.trim()) return
  emit('add', props.adding.from, props.adding.to, draft.value)
  open.value = false
}
/** Notes whose latest save has landed: their stored text matches the box. */
const saving = ref<Record<string, string>>({})
function saveOne(n: NoteRow) {
  saving.value = { ...saving.value, [n.id]: edits.value[n.id] ?? '' }
  emit('save', n.id, edits.value[n.id] ?? '')
}
const isSaved = (n: NoteRow) => saving.value[n.id] !== undefined && saving.value[n.id]!.trim() === n.text && (edits.value[n.id] ?? '') === saving.value[n.id]
function removeOne(n: NoteRow) {
  if (confirmDelete.value !== n.id) {
    confirmDelete.value = n.id
    return
  }
  emit('remove', n.id)
  confirmDelete.value = ''
  if (props.notes.length <= 1 && !props.adding) open.value = false
}
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <component :is="phone ? UDrawer : UModal" v-model:open="open" title="Notes" description="Your notes on these words. Kept in this browser and in your backups.">
    <template #body>
      <div class="notes">
        <article v-for="n in notes" :key="n.id" class="note">
          <blockquote class="words">{{ range(n) }}</blockquote>
          <label class="sr-only" :for="`note-${n.id}`">Note</label>
          <textarea :id="`note-${n.id}`" v-model="edits[n.id]" rows="4" :maxlength="utenat.notes.maxChars" />
          <div class="row">
            <button type="button" class="primary" :disabled="(edits[n.id] ?? '') === n.text" @click="saveOne(n)">Save</button>
            <button type="button" class="link" @click="removeOne(n)">{{ confirmDelete === n.id ? 'Press again to delete this note' : 'Delete' }}</button>
            <span v-if="isSaved(n)" class="saved" role="status">Saved.</span>
            <span class="mono">Changed {{ when(n.updated) }}</span>
          </div>
        </article>

        <section v-if="adding" class="note new" aria-label="New note">
          <blockquote class="words">{{ words(adding.from, adding.to) }}</blockquote>
          <label class="label" for="note-new">New note</label>
          <textarea id="note-new" v-model="draft" rows="5" :maxlength="utenat.notes.maxChars" placeholder="What you want to remember about these words" />
          <div class="row">
            <button type="button" class="primary" :disabled="!draft.trim()" @click="addNow">Save note</button>
          </div>
        </section>
        <p class="mono">Notes stay in this browser and in your backups; they are never sent anywhere, and are hidden while you drill.</p>
      </div>
    </template>
  </component>
</template>

<style scoped>
.notes { display: flex; flex-direction: column; gap: var(--s4); padding-bottom: var(--s2); }
.note { display: flex; flex-direction: column; gap: 8px; border-top: var(--rule-w) solid var(--ru); padding-top: var(--s3); }
.note:first-child { border-top: 0; padding-top: 0; }
.words { margin: 0; padding-left: var(--s3); border-left: 3px solid var(--ol); color: var(--mu); font-size: 15px; white-space: pre-line; }
textarea { width: 100%; padding: var(--s3); background: var(--bg); color: var(--fg); border: var(--rule-w) solid var(--ol); font: inherit; font-size: 16px; line-height: 1.5; resize: vertical; }
.row { display: flex; flex-wrap: wrap; gap: var(--s3); align-items: center; }
.primary { min-height: var(--target); padding: 0 18px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-weight: 800; cursor: pointer; }
.primary:disabled { opacity: .45; cursor: default; }
.link { background: none; border: 0; padding: 0; color: var(--fg); text-decoration: underline; font: inherit; cursor: pointer; min-height: var(--target); }
.label { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.saved { font-weight: 700; }
.mono { margin: 0; font-family: var(--mono); font-size: 12px; color: var(--mu); }
</style>
