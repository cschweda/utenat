<script setup lang="ts">
import utenat from '~~/utenat.config'
import { importText, ImportError } from '../../../core/import.ts'
import { saveText, shortId } from '~/storage/repo'

useHead({ title: `Add a text · ${utenat.site.name}` })

const title = ref('')
const author = ref('')
const body = ref('')
const problem = ref('')
const saving = ref(false)
const fileNote = ref('')

/** What the text will become: how many lines, and how each will be drilled. */
const preview = computed(() => {
  const lines = body.value.replace(/\r\n?/g, '\n').split('\n').map(l => l.trim()).filter(Boolean)
  if (!lines.length) return ''
  const prose = lines.filter(l => l.length > utenat.mine.proseLineLength).length
  const verse = lines.length - prose
  const parts = [verse && `${verse} drilled a line at a time`, prose && `${prose} long ${prose === 1 ? 'line' : 'lines'} drilled a sentence at a time`].filter(Boolean)
  return `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}: ${parts.join(', ')}.`
})

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (file.size > utenat.mine.maxLength * 4) {
    problem.value = 'That file is too large for a text to learn.'
    return
  }
  body.value = await file.text()
  if (!title.value) title.value = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
  fileNote.value = `Loaded ${file.name}. Check it below before adding it.`
}

/** A version for the text, recorded on passages made from it: a hash of what was added. */
async function hash(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('')
}

async function add() {
  problem.value = ''
  if (!title.value.trim()) {
    problem.value = 'Give the text a title.'
    return
  }
  saving.value = true
  try {
    const id = shortId()
    const file = importText(body.value, { id: `mine/${id}`, title: title.value.trim(), author: author.value.trim(), version: await hash(body.value) }, utenat.mine)
    await saveText(useDb(), { id, title: title.value.trim(), author: author.value.trim(), created: new Date().toISOString(), file })
    await navigateTo(`/mine/${id}`)
  }
  catch (e) {
    problem.value = e instanceof ImportError ? e.message : 'The text could not be saved in this browser.'
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="app">
    <TopBar :location="`${utenat.mine.title} / Add a text`" />
    <main class="page">
      <h1 class="title">Add a text to learn</h1>
      <p class="lead">A monologue, a poem, a speech: paste it in or choose a plain text file. It gets the same reader, Say it, and drills as a play. It stays in this browser and in your backup files, and is never sent anywhere.</p>

      <form class="form" @submit.prevent="add">
        <label class="field">
          <span class="label">Title</span>
          <input v-model="title" type="text" required autocomplete="off">
        </label>
        <label class="field">
          <span class="label">Author</span>
          <input v-model="author" type="text" autocomplete="off">
        </label>
        <label class="field">
          <span class="label">A text file (.txt)</span>
          <input type="file" accept=".txt,text/plain" @change="onFile">
        </label>
        <p v-if="fileNote" class="mono" role="status">{{ fileNote }}</p>
        <label class="field">
          <span class="label">The text</span>
          <textarea v-model="body" rows="16" spellcheck="false" />
        </label>
        <p class="mono" aria-live="polite">{{ preview || 'Each line break is kept as a line. The words and punctuation are kept exactly.' }}</p>
        <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
        <div class="row">
          <button type="submit" class="add" :disabled="saving">Add to My texts →</button>
          <NuxtLink to="/" class="cancel">Cancel</NuxtLink>
        </div>
      </form>
    </main>
  </div>
</template>

<style scoped>
.app { min-height: 100vh; display: flex; flex-direction: column; }
.page { padding: var(--s10); max-width: 48rem; }
.title { margin: 0 0 var(--s3); font-size: 40px; font-weight: 800; font-stretch: 85%; letter-spacing: -.02em; line-height: 1.05; }
.lead { margin: 0 0 var(--s8); color: var(--mu); max-width: 40rem; }
.form { display: flex; flex-direction: column; gap: var(--s4); }
.field { display: flex; flex-direction: column; gap: 6px; }
.label { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
input[type="text"], textarea {
  background: var(--bg); color: var(--fg); border: var(--rule-w) solid var(--ol); border-radius: var(--radius);
  padding: var(--s3); font: inherit; font-size: 17px; min-height: var(--target);
}
textarea { font-size: 18px; line-height: 1.5; resize: vertical; }
input[type="file"] { min-height: var(--target); color: var(--fg); font: inherit; font-size: 14px; }
.mono { margin: 0; font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.problem { margin: 0; color: var(--fg); font-weight: 600; }
.row { display: flex; gap: var(--s4); align-items: center; flex-wrap: wrap; }
.add { min-height: 56px; padding: 0 24px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-size: 18px; font-weight: 800; cursor: pointer; }
.add:disabled { opacity: .6; }
.cancel { color: var(--fg); min-height: var(--target); display: inline-flex; align-items: center; }
@media (max-width: 600px) { .page { padding: var(--s6) var(--s4); } .title { font-size: 30px; } }
</style>
