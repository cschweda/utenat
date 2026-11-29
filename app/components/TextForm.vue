<script setup lang="ts">
import utenat from '~~/utenat.config'
import { fromFileName, plainText, textFileName } from '../../core/export.ts'
import { importText, ImportError } from '../../core/import.ts'
import { keepIds, planEdit } from '../../core/edit.ts'
import type { EditPlan } from '../../core/edit.ts'
import { rangeRows } from '../../core/layout.ts'
import { fountainTitle } from '../../core/fountain.ts'
import { findSpeakers } from '../../core/script.ts'
import type { ScriptOptions } from '../../core/script.ts'
import { loadWork } from '../../core/work.ts'
import type { Work } from '../../core/work.ts'
import type { TextRow } from '~/storage/db'
import { editText, savedAbout, saveText, shortId, TextChangedError } from '~/storage/repo'

/** Adds one of your own texts, or edits one (`row`). Nothing leaves the browser. */
const props = defineProps<{ row?: TextRow }>()
const was = props.row
const title = ref(was?.title ?? '')
const author = ref(was?.author ?? '')
// A text added before the original was kept is edited from its lines.
const body = ref(was ? was.raw ?? plainText(was.file) : '')
const problem = ref('')
const saving = ref(false)
const fileNote = ref('')

// ---- A script: who speaks ------------------------------------------------------------------
/** Read as a script: what you chose, or, until you choose, whether it looks like one. */
const chosen = ref<boolean | undefined>(was ? !!was.script : undefined)
/** Read as Fountain, the plain text form of a screenplay. */
const fountain = ref(!!was?.script?.fountain)
const stage = ref(was?.script?.stage ?? true)
const added = ref<string[]>(was?.script?.names.slice() ?? [])
const dropped = ref<string[]>([])
/** The text as it was a moment ago: reading it again on every key would be slow in a long one. */
const settled = ref(body.value)
let timer: ReturnType<typeof setTimeout> | undefined
watch(body, () => {
  clearTimeout(timer)
  timer = setTimeout(() => (settled.value = body.value), 250)
})
onBeforeUnmount(() => clearTimeout(timer))
const found = computed(() => findSpeakers(settled.value))
// A name found in a text saved as a script, and not among its names, was taken out of them.
if (was?.script && !was.script.fountain) dropped.value = found.value.names.map(n => n.name).filter(n => !was.script!.names.includes(n))
const names = computed(() => {
  const out = found.value.names.map(n => ({ ...n }))
  for (const name of added.value) if (!out.some(n => n.name === name)) out.push({ name, count: 0 })
  return out
})
const isScript = computed(() => chosen.value ?? found.value.script)
const options = computed<ScriptOptions | undefined>(() => (fountain.value && isScript.value ? { names: [], stage: true, fountain: true } : isScript.value ? { names: names.value.map(n => n.name).filter(n => !dropped.value.includes(n)), stage: stage.value } : undefined))
function toggle(name: string, on: boolean) {
  dropped.value = on ? dropped.value.filter(n => n !== name) : [...dropped.value, name]
}
const another = ref('')
function addName() {
  const n = another.value.trim().replace(/[.:]$/, '')
  if (!n) return
  if (!added.value.includes(n)) added.value = [...added.value, n]
  toggle(n, true)
  another.value = ''
}

// ---- What it will become ---------------------------------------------------------------------
const build = (raw: string, id: string, version: string, ids?: ReturnType<typeof keepIds>) =>
  importText(raw, { id: `mine/${id}`, title: title.value.trim(), author: author.value.trim(), version, script: options.value, ids: ids?.ids }, utenat.mine)
const work = computed<Work | undefined>(() => {
  if (!settled.value.trim()) return undefined
  try {
    return loadWork(build(settled.value, was?.id ?? 'preview', 'preview', was ? keepIds(loadWork(was.file), was.nextId) : undefined))
  }
  catch {
    return undefined
  }
})
const rows = computed(() => (work.value ? rangeRows(work.value, 0, work.value.tokens.id.length - 1) : []))
const shown = computed(() => rows.value.slice(0, utenat.mine.previewRows))
const summary = computed(() => {
  const w = work.value
  if (!w) return ''
  const n = w.file.lines.length
  const prose = w.file.lines.filter(l => l[2] === 'p').length
  const verse = n - prose
  const parts = [verse && `${verse} drilled a line at a time`, prose && `${prose} long ${prose === 1 ? 'line' : 'lines'} drilled a sentence at a time`].filter(Boolean)
  const who = w.file.speakers.filter(x => x[1]).length
  return `${n} ${n === 1 ? 'line' : 'lines'}${who ? `, ${who} ${who === 1 ? 'speaker' : 'speakers'}` : ''}: ${parts.join(', ')}.`
})

// ---- Editing: what it does to what is saved ----------------------------------------------------
const plan = shallowRef<EditPlan>()
const passageTitles = ref(new Map<string, string>())
watch(work, async (w) => {
  if (!was || !w) return (plan.value = undefined)
  const saved = await savedAbout(useDb(), `mine/${was.id}`)
  if (w !== work.value) return
  passageTitles.value = new Map(saved.passages.map(p => [p.id, p.title]))
  plan.value = planEdit(loadWork(was.file), w, saved)
}, { immediate: true })
const effects = computed(() => {
  const p = plan.value
  if (!p) return { lost: [], changed: [] }
  const t = (id: string) => `“${passageTitles.value.get(id) ?? ''}”`
  const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`
  const lost = [
    ...p.lost.passages.map(id => `The passage ${t(id)}: none of its words is left`),
    ...[[p.lost.recordings.length, 'recording', 'of a line that changes'], [p.lost.notes.length, 'note', 'on words that go'], [p.lost.confusions.length, 'saved question', 'about words that go'], [p.lost.beats.length, 'beat', 'on words that go'], [p.scansionLost.length, 'line', 'of your stress marks']].flatMap(([k, one, why]) => (k ? [`${n(k as number, one as string)} ${why}`] : [])),
  ]
  const changed = [
    ...p.moved.passages.filter(m => !m.whole).map(m => `The passage ${t(m.id)} will have different words: check where it begins and ends`),
    ...(p.reset.length ? [`${n(p.reset.length, 'line')} will be learned again from the start, because the words change`] : []),
  ]
  return { lost, changed }
})
const confirmed = ref(false)
watch(effects, () => (confirmed.value = false))

// ---- Files ---------------------------------------------------------------------------------
async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (file.size > utenat.mine.maxLength * 4) {
    problem.value = 'That file is too large for a text to learn.'
    return
  }
  body.value = await file.text()
  const isFountain = /\.fountain$/i.test(file.name)
  if (isFountain) {
    chosen.value = true
    fountain.value = true
  }
  const inside = isFountain ? fountainTitle(body.value) : { title: '', author: '' }
  const byName = fromFileName(file.name)
  const named = { title: inside.title || byName.title, author: inside.author || byName.author }
  if (!title.value) {
    title.value = named.title
    if (!author.value) author.value = named.author
  }
  fileNote.value = `Loaded ${file.name}. Check it below before ${was ? 'saving' : 'adding'} it.`
}
/** What is typed here, exactly, before it is saved. */
function saveDraft() {
  const name = textFileName(title.value, author.value, options.value?.fountain ? 'fountain' : 'txt')
  downloadFile(name, body.value, 'text/plain;charset=utf-8')
  fileNote.value = `Saved ${name} to this device.`
}

// ---- Saving ----------------------------------------------------------------------------------
/** A version for the text, recorded on passages made from it: a hash of what was added. */
async function hash(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('')
}
async function save() {
  problem.value = ''
  settled.value = body.value
  if (!title.value.trim()) {
    problem.value = 'Give the text a title.'
    return
  }
  saving.value = true
  try {
    const id = was?.id ?? shortId()
    const script = options.value && { names: [...options.value.names], stage: options.value.stage, ...(options.value.fountain ? { fountain: true as const } : {}) }
    const keep = was ? keepIds(loadWork(was.file), was.nextId) : undefined
    // Read otherwise, the same words are another version.
    const file = build(body.value, id, await hash(script ? `${body.value}\n${JSON.stringify(script)}` : body.value), keep)
    const common = { id, title: title.value.trim(), author: author.value.trim(), created: was?.created ?? new Date().toISOString(), file, raw: body.value, ...(script ? { script } : {}) }
    if (!was) await saveText(useDb(), common)
    else {
      // Worked out afresh: the preview may be a moment behind.
      const now = loadWork(file)
      plan.value = planEdit(loadWork(was.file), now, await savedAbout(useDb(), `mine/${id}`))
      if (effects.value.lost.length && !confirmed.value) {
        await nextTick()
        confirmed.value = true
        problem.value = 'Saving this will delete what is listed under “What this changes”. Press Save again to go on, or change the text.'
        return
      }
      await editText(useDb(), was.file.work.source.sha256, { ...common, nextId: keep!.next() })
      forgetWork(`mine/${id}`)
    }
    await navigateTo(`/mine/${id}`)
  }
  catch (e) {
    problem.value = e instanceof ImportError ? e.message
      : e instanceof TextChangedError ? 'This text was changed or deleted in another tab since you opened it. Save what is here as a file, then reload the page.'
        : 'The text could not be saved in this browser.'
    if (!(e instanceof ImportError)) debugLog('error', 'Saving a text failed', { error: (e as Error).name })
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <form class="form" @submit.prevent="save">
    <label class="field">
      <span class="label">Title</span>
      <input v-model="title" type="text" maxlength="1000" required autocomplete="off">
    </label>
    <label class="field">
      <span class="label">Author</span>
      <input v-model="author" type="text" maxlength="1000" autocomplete="off">
    </label>
    <label class="field">
      <span class="label">A text file (.txt, or a .fountain screenplay)</span>
      <!-- No "accept": phones gray out file types they do not know, such as .fountain. -->
      <input type="file" @change="onFile">
    </label>
    <p v-if="fileNote" class="mono" role="status">{{ fileNote }}</p>
    <label class="field">
      <span class="label">The text</span>
      <textarea v-model="body" rows="16" spellcheck="false" />
    </label>
    <p class="mono" aria-live="polite">{{ summary || 'Each line break is kept as a line. The words and punctuation are kept exactly.' }}</p>

    <fieldset v-if="body.trim()" class="script">
      <legend class="label">Speakers</legend>
      <label class="check"><input type="checkbox" :checked="isScript" @change="chosen = ($event.target as HTMLInputElement).checked"> <span>This is a script: names begin speeches, and are not words to learn</span></label>
      <label v-if="isScript" class="check"><input v-model="fountain" type="checkbox"> <span>It is written in Fountain (a screenplay format)</span></label>
      <template v-if="isScript && !fountain">
        <p class="mono">{{ names.length ? 'Names found. Uncheck any that is not a speaker.' : 'No names were found. Add them as they are written in the text.' }}</p>
        <ul v-if="names.length" class="names">
          <li v-for="n in names" :key="n.name"><label class="check"><input type="checkbox" :checked="!dropped.includes(n.name)" @change="toggle(n.name, ($event.target as HTMLInputElement).checked)"> <span>{{ n.name }} <span v-if="n.count" class="mono">({{ n.count }})</span></span></label></li>
        </ul>
        <div class="add-name">
          <label class="field"><span class="label">Another speaker</span><input v-model="another" type="text" autocomplete="off" @keydown.enter.prevent="addName"></label>
          <button type="button" class="plain" @click="addName">Add this name</button>
        </div>
        <label class="check"><input v-model="stage" type="checkbox"> <span>Words in ( ) or [ ] are stage directions: shown, never drilled</span></label>
      </template>
    </fieldset>

    <details v-if="rows.length" class="how" :open="isScript">
      <summary>How it will look</summary>
      <div class="preview" tabindex="0" role="region" aria-label="How it will look">
        <template v-for="r in shown" :key="`${r.type}-${r.from}`">
          <p v-if="r.type === 'speaker' && r.label" class="who">{{ r.label }}</p>
          <p v-else-if="r.type === 'stage'" class="sd">{{ r.segments.map(s => s.text).join('') }}</p>
          <template v-else-if="r.type === 'verse' || r.type === 'prose'">
            <p v-for="l in r.type === 'verse' ? [r.printed] : r.lines" :key="l.line" class="l" :class="{ stanza: l.stanza }" :style="l.indent ? { marginLeft: `${l.indent}em` } : undefined"><template v-for="s in l.segments" :key="s.from"><span v-if="s.stage" class="sd">{{ s.text }}</span><template v-else>{{ s.text }}</template></template></p>
          </template>
        </template>
        <p v-if="rows.length > shown.length" class="mono">And {{ (rows.length - shown.length).toLocaleString() }} more.</p>
      </div>
    </details>

    <section v-if="was && (effects.lost.length || effects.changed.length)" class="effects" aria-labelledby="effects-h">
      <h3 id="effects-h">What this changes</h3>
      <template v-if="effects.lost.length">
        <p><strong>Will be deleted:</strong></p>
        <ul><li v-for="x in effects.lost" :key="x">{{ x }}</li></ul>
      </template>
      <ul v-if="effects.changed.length"><li v-for="x in effects.changed" :key="x">{{ x }}</li></ul>
      <p>Everything else stays as it is.</p>
    </section>

    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
    <div class="row">
      <button type="submit" class="add" :disabled="saving">{{ was ? confirmed ? 'Save again, and delete these' : 'Save' : 'Add to My texts →' }}</button>
      <button v-if="body.trim()" type="button" class="plain" @click="saveDraft">Save as a file ({{ options?.fountain ? '.fountain' : '.txt' }})</button>
      <NuxtLink :to="was ? `/mine/${was.id}` : '/'" class="cancel">Cancel</NuxtLink>
    </div>
  </form>
</template>

<style scoped>
.form { display: flex; flex-direction: column; gap: var(--s4); width: 100%; }
.field { display: flex; flex-direction: column; gap: 6px; }
.label { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
input[type="text"], textarea {
  background: var(--bg); color: var(--fg); border: var(--rule-w) solid var(--ol); border-radius: var(--radius);
  padding: var(--s3); font: inherit; font-size: 17px; min-height: var(--target); min-width: 0;
}
textarea { font-size: 18px; line-height: 1.5; resize: vertical; }
input[type="file"] { min-height: var(--target); color: var(--fg); font: inherit; font-size: 14px; }
.mono { margin: 0; font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.problem { margin: 0; color: var(--fg); font-weight: 600; }
.script { margin: 0; padding: var(--s4); border: var(--rule-w) solid var(--ol); display: flex; flex-direction: column; gap: var(--s3); min-width: 0; }
.script legend { padding: 0 8px; }
.check { display: flex; align-items: center; gap: 10px; min-height: var(--target); cursor: pointer; overflow-wrap: anywhere; }
.check input { flex: none; width: 20px; height: 20px; accent-color: var(--ac); }
.names { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(12rem, 100%), 1fr)); gap: 0 var(--s4); }
.add-name { display: flex; flex-wrap: wrap; gap: var(--s3); align-items: flex-end; }
.how summary { min-height: var(--target); display: flex; align-items: center; cursor: pointer; font-weight: 700; }
.preview { max-height: 45vh; overflow-y: auto; border: var(--rule-w) solid var(--ol); padding: var(--s4); }
.preview p { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
.preview .who { margin-top: var(--s4); font-size: 14px; font-weight: 800; letter-spacing: .08em; }
.preview .sd { font-style: italic; color: var(--mu); }
.preview .l.stanza { margin-top: 16px; }
.effects { border: 2px solid var(--fg); padding: var(--s4); display: flex; flex-direction: column; gap: 8px; }
.effects h3 { margin: 0; font-size: 20px; font-weight: 800; }
.effects p, .effects ul { margin: 0; }
.row { display: flex; gap: var(--s4); align-items: center; flex-wrap: wrap; }
.add { min-height: 56px; padding: 0 24px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-size: 18px; font-weight: 800; cursor: pointer; }
.add:disabled { opacity: .6; }
.plain { min-height: var(--target); padding: 0 var(--s4); background: transparent; color: var(--fg); border: var(--rule-w) solid var(--fg); font: inherit; font-weight: 700; cursor: pointer; }
.cancel { color: var(--fg); min-height: var(--target); display: inline-flex; align-items: center; }
</style>
