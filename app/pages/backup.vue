<script setup lang="ts">
import utenat from '~~/utenat.config'
import { addBackup, backupFileName, BackupError, makeBackup, markBackedUp, parseBackup, restoreBackup, summarize, themeOf } from '~/storage/backup'
import type { Backup } from '~/storage/backup'

useHead({ title: `Backup · ${utenat.site.name}` })

const textFiles = useTextExport()
const done = ref('')
const problem = ref('')
// Not reactive: a backup's rows must reach IndexedDB as plain objects.
const pending = shallowRef<Backup>()
const colorMode = useColorMode()
/** The warning before everything is replaced, with what would be lost. */
const warning = ref(false)
const here = shallowRef<ReturnType<typeof summarize>>()

/** Saves everything in this browser to a file on this device. Nothing is uploaded. */
async function download() {
  problem.value = ''
  const db = useDb()
  const b = await makeBackup(db, new Date(), { theme: colorMode.preference })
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
  warning.value = false
  savedFirst.value = ''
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

const count = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`
const holds = (s: ReturnType<typeof summarize>) => `${count(s.texts, 'text')}, ${count(s.passages, 'passage')}, ${count(s.notes, 'note')}, ${count(s.recordings, 'recording')}, ${count(s.questions, 'saved question')}, and ${count(s.results, 'drill result')}`

/** Adds what the file has and this browser does not; changes nothing that is here. */
async function add() {
  if (!pending.value) return
  problem.value = ''
  try {
    const a = await addBackup(useDb(), pending.value)
    const n = a.texts + a.passages + a.notes + a.recordings + a.questions + a.results
    const what = n ? `Added ${holds({ ...a, exported: '' })}. Nothing you had was changed.` : 'Everything in that file is here already. Nothing was changed.'
    finish(a.skipped ? `${what} ${count(a.skipped, 'item')} could not be added: damaged, or about words that are not in your copy of the text.` : what)
  }
  catch (err) {
    console.error('Adding a backup failed:', (err as Error)?.name)
    problem.value = 'The file could not be added. Nothing in this browser was changed.'
    debugLog('backup', 'Adding a backup failed', { error: String(err) })
  }
}

const savedFirst = ref('')
const warnBox = ref<HTMLElement>()
async function warn() {
  here.value = summarize(await makeBackup(useDb()))
  warning.value = true
  await nextTick()
  warnBox.value?.focus()
}
async function saveFirst() {
  await download()
  savedFirst.value = done.value
  done.value = ''
}

/** Reloads, so nothing already loaded in this tab is stale, and says what was done. */
function finish(message: string) {
  sessionStorage.setItem(RESTORED, message)
  location.reload()
}

async function restore() {
  if (!pending.value || !warning.value) return
  try {
    await restoreBackup(useDb(), pending.value)
    const s = summarize(pending.value)
    const theme = themeOf(pending.value)
    if (theme) colorMode.preference = theme
    await nextTick()
    finish(`Restored: ${s.texts} ${s.texts === 1 ? 'text' : 'texts'}, ${s.passages} ${s.passages === 1 ? 'passage' : 'passages'}, ${s.results} drill results.`)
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
      <PageHead label="Utenat · Backup" title="Backup">Everything you make in Utenat is kept in this browser only: your texts, passages, beats, and progress. A browser can lose it, and a phone's Home Screen app keeps its own copy, separate from the browser. A backup is one file you keep, its name ending in .utenat, that brings it all back on any device.</PageHead>

      <Shelf id="save" n="01" title="Save a backup" byline="Downloaded to this device; nothing uploaded">
        <p>Downloads one .utenat file to this device: your texts, passages, beats, progress, notes, recordings, saved questions, stress marks, and settings. Nothing is uploaded.</p>
        <p>API keys are never in it, nor permission to use online voices or to send your own texts to an AI.</p>
        <button type="button" class="primary" @click="download">Download a backup</button>
      </Shelf>

      <Shelf id="texts" n="02" title="Your texts" byline="As plain files anyone can open">
        <p>Saves the texts you added, each as a plain text file, together in one .zip. Open them in any program, print them, or add one again with Add a text, which replaces nothing.</p>
        <p>They hold the words only. Your passages, notes, recordings, and progress are in a backup, above.</p>
        <button type="button" class="primary" @click="textFiles.all()">Save my texts as files</button>
        <p :role="textFiles.failed.value ? 'alert' : 'status'" class="done">{{ textFiles.said.value }}</p>
      </Shelf>

      <Shelf id="restore" n="03" title="Open a backup" byline="Add to what is here, or start fresh">
        <label class="field">
          <span class="label">A backup file (.utenat, or an older .json)</span>
          <!-- No "accept": phones gray out file types they do not know. The contents are checked instead. -->
          <input type="file" @change="choose">
        </label>
        <div v-if="summary" class="pending">
          <p>This backup, from {{ when(summary.exported) }}, holds {{ holds(summary) }}.</p>
          <button type="button" class="primary" @click="add">Add from this file</button>
          <p>Brings in whatever is missing here. Nothing you have is changed: where both have something, yours stays.</p>
          <button v-if="!warning" type="button" class="plain" @click="warn">Replace everything instead…</button>
          <div v-else ref="warnBox" class="warn" role="group" aria-labelledby="warn-h" tabindex="-1">
            <h3 id="warn-h">Replace everything in this browser?</h3>
            <p v-if="here">This starts fresh from the file. It <strong>permanently deletes</strong> what is here now: {{ holds(here) }}, and your settings. It cannot be undone. Your API keys stay.</p>
            <button type="button" class="plain" @click="saveFirst">First, save what is here now</button>
            <p v-if="savedFirst" role="status">{{ savedFirst }}</p>
            <button type="button" class="plain" @click="warning = false">Cancel</button>
            <button type="button" class="plain danger" @click="restore">Delete what is here and replace it</button>
          </div>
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
.warn { display: flex; flex-direction: column; gap: var(--s3); align-items: flex-start; width: 100%; border: 2px solid var(--fg); padding: var(--s4); }
.warn h3 { margin: 0; font-size: 20px; font-weight: 800; }
.plain { min-height: var(--target); padding: 0 var(--s4); background: transparent; color: var(--fg); border: var(--rule-w) solid var(--fg); font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.plain.danger { border-width: 2px; }
.done { margin: 0; font-weight: 600; }
.problem { margin: 0; font-weight: 600; }
.back { color: var(--fg); min-height: var(--target); display: inline-flex; align-items: center; }
@media (max-width: 600px) { .page { padding: var(--s6) var(--s4); } }
</style>
