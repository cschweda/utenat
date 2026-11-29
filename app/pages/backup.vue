<script setup lang="ts">
import utenat from '~~/utenat.config'
import { backupFileName, BackupError, makeBackup, markBackedUp, parseBackup, restoreBackup, summarize } from '~/storage/backup'
import type { Backup } from '~/storage/backup'

useHead({ title: `Backup · ${utenat.site.name}` })

const textFiles = useTextExport()
const done = ref('')
const problem = ref('')
// Not reactive: a backup's rows must reach IndexedDB as plain objects.
const pending = shallowRef<Backup>()
const confirm = ref(false)

/** Saves everything in this browser to a file on this device. Nothing is uploaded. */
async function download() {
  problem.value = ''
  const db = useDb()
  const b = await makeBackup(db)
  const name = backupFileName()
  downloadFile(name, JSON.stringify(b), 'application/json')
  await markBackedUp(db)
  const s = summarize(b)
  debugLog('backup', 'Backup downloaded', { texts: s.texts, passages: s.passages, results: s.results })
  done.value = `Saved ${name}: ${s.texts} ${s.texts === 1 ? 'text' : 'texts'}, ${s.passages} ${s.passages === 1 ? 'passage' : 'passages'}, ${s.results} drill results.`
}

async function choose(e: Event) {
  problem.value = ''
  done.value = ''
  confirm.value = false
  pending.value = undefined
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    pending.value = parseBackup(await file.text())
  }
  catch (err) {
    problem.value = err instanceof BackupError ? err.message : 'That file could not be read.'
    debugLog('backup', `Backup file refused: ${problem.value}`)
  }
}

async function restore() {
  if (!pending.value) return
  if (!confirm.value) {
    confirm.value = true
    return
  }
  try {
    await restoreBackup(useDb(), pending.value)
    const s = summarize(pending.value)
    // Reload so nothing already loaded in this tab (texts, settings, voices) is stale;
    // the message survives the reload in this tab's session storage.
    sessionStorage.setItem(RESTORED, `Restored: ${s.texts} ${s.texts === 1 ? 'text' : 'texts'}, ${s.passages} ${s.passages === 1 ? 'passage' : 'passages'}, ${s.results} drill results.`)
    location.reload()
  }
  catch (err) {
    console.error('Restore failed:', (err as Error)?.name, (err as Error)?.message)
    problem.value = 'The backup could not be restored. Nothing in this browser was changed.'
    debugLog('backup', 'Restore failed', { error: String(err) })
  }
}

const RESTORED = 'utenat-restored'
onMounted(() => {
  const msg = sessionStorage.getItem(RESTORED)
  if (msg) {
    done.value = msg
    debugLog('backup', 'Restored a backup')
    sessionStorage.removeItem(RESTORED)
  }
})

const summary = computed(() => (pending.value ? summarize(pending.value) : undefined))
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' })
</script>

<template>
  <div class="app">
    <TopBar location="Backup" />
    <main class="page">
      <PageHead label="Utenat · Backup" title="Backup">Everything you make in Utenat is kept in this browser only: your texts, passages, beats, and progress. A browser can lose it, and a phone's Home Screen app keeps its own copy, separate from the browser. A backup is one file you keep, and restore on any device.</PageHead>

      <Shelf id="save" n="01" title="Save a backup" byline="Downloaded to this device; nothing uploaded">
        <p>Downloads one file to this device. Nothing is uploaded.</p>
        <button type="button" class="primary" @click="download">Download a backup</button>
      </Shelf>

      <Shelf id="texts" n="02" title="Your texts" byline="As plain files anyone can open">
        <p>Saves the texts you added, each as a plain text file, together in one .zip. Open them in any program, print them, or add one again with Add a text, which replaces nothing.</p>
        <p>They hold the words only. Your passages, notes, recordings, and progress are in a backup, above.</p>
        <button type="button" class="primary" @click="textFiles.all()">Save my texts as files</button>
        <p :role="textFiles.failed.value ? 'alert' : 'status'" class="done">{{ textFiles.said.value }}</p>
      </Shelf>

      <Shelf id="restore" n="03" title="Restore" byline="Replaces everything in this browser">
        <p>Replaces everything in this browser with what the backup holds.</p>
        <label class="field">
          <span class="label">A backup file</span>
          <input type="file" accept=".json,application/json" @change="choose">
        </label>
        <div v-if="summary" class="pending">
          <p>This backup, from {{ when(summary.exported) }}, holds {{ summary.texts }} {{ summary.texts === 1 ? 'text' : 'texts' }}, {{ summary.passages }} {{ summary.passages === 1 ? 'passage' : 'passages' }}, {{ summary.notes }} {{ summary.notes === 1 ? 'note' : 'notes' }}, {{ summary.recordings }} {{ summary.recordings === 1 ? 'recording' : 'recordings' }}, {{ summary.questions }} saved {{ summary.questions === 1 ? 'question' : 'questions' }}, and {{ summary.results }} drill results.</p>
          <button type="button" class="primary" @click="restore">{{ confirm ? 'Press again to replace everything in this browser' : 'Restore this backup' }}</button>
        </div>
      </Shelf>

      <p v-if="done" class="done" role="status">{{ done }}</p>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <NuxtLink to="/" class="back">← Back to the library</NuxtLink>
    </main>
  </div>
</template>

<style scoped>
.app { flex: 1 0 auto; display: flex; flex-direction: column; }
.page { padding: var(--s10); max-width: 80rem; display: flex; flex-direction: column; gap: var(--s10); }
.page p { margin: 0; }
.label { margin: 0; font-family: var(--mono); font-size: var(--fs-label); font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.field { display: flex; flex-direction: column; gap: 6px; }
input[type="file"] { min-height: var(--target); color: var(--fg); font: inherit; font-size: 14px; }
.primary { min-height: 56px; padding: 0 24px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-size: 17px; font-weight: 800; cursor: pointer; }
.pending { display: flex; flex-direction: column; gap: var(--s3); align-items: flex-start; border: var(--rule-w) solid var(--ol); padding: var(--s4); }
.done { margin: 0; font-weight: 600; }
.problem { margin: 0; font-weight: 600; }
.back { color: var(--fg); min-height: var(--target); display: inline-flex; align-items: center; }
@media (max-width: 600px) { .page { padding: var(--s6) var(--s4); } }
</style>
