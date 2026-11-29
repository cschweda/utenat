<script setup lang="ts">
import utenat from '~~/utenat.config'
import { addBackup, backupFileName, BackupError, makeBackup, markBackedUp, parseBackup, restoreBackup, summarize, themeOf } from '~/storage/backup'
import type { Added, Backup } from '~/storage/backup'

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

// ---- Share: the phone's own sheet (AirDrop, Files, Mail) ---------------------------------
/** Whether this device can share a file of this kind; Android's Chrome cannot, and downloads. */
const canShare = ref(false)
onMounted(() => {
  try {
    canShare.value = matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [new File(['{}'], 'a.utenat', { type: 'application/json' })] })
  }
  catch {
    canShare.value = false
  }
})
/** Made already: a browser may want a second press if making it took too long after the first. */
let ready: { file: File, said: string } | undefined
async function share() {
  problem.value = ''
  const db = useDb()
  if (!ready) {
    const b = await makeBackup(db, new Date(), { theme: colorMode.preference })
    ready = { file: new File([JSON.stringify(b)], backupFileName(), { type: 'application/json' }), said: holds(summarize(b)) }
  }
  try {
    await navigator.share({ files: [ready.file] })
    await markBackedUp(db)
    done.value = `Shared ${ready.file.name}: ${ready.said}.`
    ready = undefined
  }
  catch (e) {
    const name = (e as Error).name
    if (name === 'NotAllowedError') {
      done.value = 'The backup is ready. Press Share once more.'
      return
    }
    ready = undefined
    // Closed without sharing: nothing was saved, so nothing is said to have been.
    done.value = ''
    if (name === 'AbortError') return
    problem.value = 'It could not be shared. Use Download a backup instead.'
    debugLog('backup', `Share failed (${name})`)
  }
}

async function choose(e: Event) {
  problem.value = ''
  done.value = ''
  warning.value = false
  savedFirst.value = ''
  pending.value = undefined
  trial.value = undefined
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    const b = parseBackup(await file.text())
    trial.value = await addBackup(useDb(), b, true)
    pending.value = b
  }
  catch (err) {
    problem.value = err instanceof BackupError ? err.message : 'That file could not be read.'
    debugLog('backup', `Backup file refused: ${problem.value}`)
  }
}

const count = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`
const holds = (s: ReturnType<typeof summarize>) => `${count(s.texts, 'text')}, ${count(s.passages, 'passage')}, ${count(s.notes, 'note')}, ${count(s.recordings, 'recording')}, ${count(s.questions, 'saved question')}, and ${count(s.results, 'drill result')}`

/** What adding the file would do, worked out before it is done. */
const trial = shallowRef<Added>()
function effects(a: Added): string[] {
  const out: string[] = []
  const say = (n: number, text: string) => n && out.push(text)
  say(a.texts, count(a.texts, 'new text'))
  say(a.passages, count(a.passages, 'new passage'))
  say(a.notes, count(a.notes, 'new note'))
  say(a.recordings, count(a.recordings, 'new recording'))
  say(a.questions, count(a.questions, 'new saved question'))
  say(a.results, count(a.results, 'drill result'))
  say(a.newer.progress, `progress brought up to date on ${count(a.newer.progress, 'line')}`)
  say(a.newer.notes, `newer text for ${count(a.newer.notes, 'note')}`)
  say(a.newer.marks, `newer stress marks for ${count(a.newer.marks, 'line')}`)
  say(a.newer.recordings, `newer recordings of ${count(a.newer.recordings, 'line')}`)
  return out
}
const left = (a: Added) => `${a.differ ? ` ${count(a.differ, 'text')} of yours ${a.differ === 1 ? 'is' : 'are'} different here and in the file: the one here stays.` : ''}${a.skipped ? ` ${count(a.skipped, 'item')} left out: damaged, or about words that are not in your copy of the text.` : ''}`
/** Adds what the file has and this browser does not, and what is newer in it; removes nothing. */
async function add() {
  if (!pending.value) return
  problem.value = ''
  try {
    const a = await addBackup(useDb(), pending.value)
    const what = effects(a)
    finish(`${what.length ? `Added: ${what.join('; ')}. Nothing was removed.` : 'Everything in that file is here already. Nothing was changed.'}${left(a)}`)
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
        <div class="saves">
          <button v-if="canShare" type="button" class="primary" @click="share">Share a backup</button>
          <button type="button" :class="canShare ? 'plain' : 'primary'" @click="download">Download a backup</button>
        </div>
        <p v-if="canShare">Share sends it with your phone’s own menu: AirDrop, Files, Mail, or Messages. It goes only where you send it.</p>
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
          <template v-if="trial">
            <p v-if="effects(trial).length">This will add:</p>
            <ul v-if="effects(trial).length" class="effects"><li v-for="x in effects(trial)" :key="x">{{ x }}</li></ul>
            <p v-else>Everything in it is here already.</p>
            <p v-if="left(trial)">{{ left(trial) }}</p>
          </template>
          <p>Nothing is removed. A line drilled on both devices keeps what happened on both.</p>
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
.saves { display: flex; flex-wrap: wrap; gap: var(--s3); align-items: center; }
.effects { margin: 0; padding-left: 1.2em; }
.plain { min-height: var(--target); padding: 0 var(--s4); background: transparent; color: var(--fg); border: var(--rule-w) solid var(--fg); font: inherit; font-weight: 700; text-align: left; cursor: pointer; }
.plain.danger { border-width: 2px; }
.done { margin: 0; font-weight: 600; }
.problem { margin: 0; font-weight: 600; }
.back { color: var(--fg); min-height: var(--target); display: inline-flex; align-items: center; }
@media (max-width: 600px) { .page { padding: var(--s6) var(--s4); } }
</style>
