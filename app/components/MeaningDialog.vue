<script setup lang="ts">
import utenat from '~~/utenat.config'
import { FOLLOWUP_SYSTEM, MEANING_SYSTEM, asScript, followUpPrompt, meaningPrompt } from '../../core/meaning.ts'
import type { Exchange, LinePart } from '../../core/meaning.ts'
import type { Work } from '../../core/work.ts'
import { MeaningProblem, modelFor } from '~/composables/useMeaning'

/**
 * Modern meaning (utenat.config.ts, meaning): the selected words put into plain
 * present-day English by the reader's chosen provider, with their own API key.
 * A modal on desktop, a sheet on the phone, like the line menu.
 */
const props = defineProps<{ work: Work, parts: LinePart[], sectionName: string, library: string }>()
/**
 * Your own text: opened under /mine/ (the route, which no file can forge), or labelled
 * as yours. Either one is enough; only a bundled text on a bundled route is sent freely.
 */
const mine = computed(() => props.library === 'mine' || props.work.file.work.library === 'mine' || props.work.file.work.kind === 'text')
const open = defineModel<boolean>('open', { required: true })

const cfg = utenat.meaning
const m = useMeaning()
const confusions = useConfusions()
/** Bumped by each request and on closing: an answer to an abandoned request is not shown or kept. */
let turn = 0
const question = ref('')
const thread = ref<(Exchange & { model: string })[]>([])
const pendingQuestion = ref('')
const saveNote = ref('')
const phone = useIsPhone()
const UModal = resolveComponent('UModal')
const UDrawer = resolveComponent('UDrawer')
const providerName = computed(() => cfg.providers[m.provider.value]?.name ?? '')
const state = ref<'idle' | 'asking' | 'done' | 'problem'>('idle')
const answer = ref<{ text: string, model: { name: string }, provider: string }>()
const problem = ref<MeaningProblem>()
const tooLong = computed(() => props.parts.reduce((n, p) => n + p.text.length, 0) > cfg.maxSelection)
const original = computed(() => asScript(props.work, props.parts))

const passage = () => meaningPrompt({ work: props.work, selected: props.parts, sectionName: props.sectionName, contextBefore: cfg.contextBefore, contextAfter: cfg.contextAfter, contextChars: cfg.contextChars })
/** Asks for the meaning (no question) or a follow-up, shows the answer, and keeps it if saving is on. */
async function send(q: string) {
  const t = ++turn
  // Taken now: the selection can change while the provider is answering.
  const { work, parts } = props
  const own = mine.value
  problem.value = undefined
  pendingQuestion.value = q
  saveNote.value = ''
  state.value = 'asking'
  try {
    await m.ready()
    if (t !== turn) return
    if (own && !m.allowMine.value) throw new MeaningProblem('other', 'Modern meaning is off for your own texts, so they are never sent anywhere. You can allow it in Settings.')
    if (tooLong.value) throw new MeaningProblem('other', `The selection is longer than ${cfg.maxSelection.toLocaleString()} characters. Select a speech or a stanza at a time.`)
    const history = [{ question: '', answer: answer.value?.text ?? '' }, ...thread.value]
    const r = await m.ask(q ? FOLLOWUP_SYSTEM : MEANING_SYSTEM, q ? followUpPrompt(passage(), history, q, utenat.confusions.historyChars) : passage(), { mine: own })
    if (t !== turn) return
    if (q) {
      thread.value = [...thread.value, { question: q, answer: r.text, model: r.model.name }]
      question.value = ''
    }
    else answer.value = r
    state.value = 'done'
    try {
      const kept = await confusions.keep(work, parts.map(p => p.line), { question: q, answer: r.text, model: r.model.id }, own)
      if (t === turn && kept) saveNote.value = 'Kept in Settings, Saved questions.'
    }
    catch {
      if (t === turn) saveNote.value = 'This answer could not be saved in this browser.'
      debugLog('error', 'A saved question could not be stored')
    }
  }
  catch (e) {
    if (t !== turn) return
    problem.value = e instanceof MeaningProblem ? e : new MeaningProblem('other', String(e))
    state.value = 'problem'
  }
}
async function ask() {
  answer.value = undefined
  thread.value = []
  await send('')
}
/** Tries the request that failed again; a failed follow-up keeps the conversation above it. */
const again = () => (state.value === 'problem' && pendingQuestion.value ? send(pendingQuestion.value) : ask())
function followUp() {
  const q = question.value.trim()
  if (q && state.value !== 'asking' && thread.value.length < utenat.confusions.maxFollowUps) send(q)
}
watch(open, (v) => {
  turn++
  if (v) {
    question.value = ''
    ask()
  }
}, { immediate: true })
onBeforeUnmount(() => turn++)

async function turnOff() {
  await m.setOn(false)
  open.value = false
}
/** What to do next, by kind of problem. */
const hint = computed(() => ({
  'bad-key': 'Check the key in Settings: it may be mistyped, revoked, or for another provider.',
  'credit': 'Add credit or raise the spending limit in your provider account, then try again.',
  'rate': 'Your provider is limiting how often your key may be used. Wait a minute and press Ask again.',
  'refused': 'Try a shorter or different selection.',
  'network': 'Check your connection and press Ask again.',
} as Record<string, string>)[problem.value?.kind ?? ''] ?? '')
const modelName = computed(() => modelFor(m.provider.value, m.models.value).name)
const copied = ref(false)
async function copyDetail() {
  const p = problem.value
  if (!p) return
  try {
    await navigator.clipboard.writeText(JSON.stringify({ summary: p.message, model: modelName.value, ...p.detail }, null, 2))
    copied.value = true
    setTimeout(() => (copied.value = false), 2500)
  }
  catch { /* clipboard refused: the details are on screen to copy by hand */ }
}
const needsSettings = computed(() => problem.value && ['no-key', 'bad-key', 'credit'].includes(problem.value.kind) || (mine.value && !m.allowMine.value))
</script>

<template>
  <component
    :is="phone ? UDrawer : UModal"
    v-model:open="open"
    :title="cfg.label"
    description="The selected words in plain present-day English."
  >
    <template #body>
      <div class="meaning">
        <blockquote class="original">{{ original }}</blockquote>

        <template v-if="answer">
          <p class="modern" aria-live="polite">{{ answer.text }}</p>
          <p class="mono byline">{{ answer.model.name }} ({{ answer.provider }}), on your API key. {{ cfg.caveat }}</p>
        </template>

        <ol v-if="thread.length" class="thread" aria-label="Follow-up questions" aria-live="polite">
          <li v-for="(x, i) in thread" :key="i">
            <p class="q">{{ x.question }}</p>
            <p class="a">{{ x.answer }}</p>
          </li>
        </ol>

        <form v-if="answer && thread.length < utenat.confusions.maxFollowUps" class="follow" @submit.prevent="followUp">
          <label for="follow-q" class="dlabel">Ask about these words</label>
          <div class="frow">
            <input id="follow-q" v-model="question" type="text" :maxlength="utenat.confusions.maxQuestion" autocomplete="off" placeholder="Who is being spoken to?">
            <button type="submit" class="secondary" :disabled="!question.trim() || state === 'asking'">Ask</button>
          </div>
          <p class="mono note">Another request on your API key. The model is told where you are and asked not to reveal what comes later, but it can slip.</p>
        </form>

        <p v-if="saveNote" class="mono note" role="status">{{ saveNote }}</p>
        <p v-if="state === 'asking'" class="mono status" role="status">Asking {{ providerName }}…</p>

        <div v-if="state === 'problem' && problem" class="problem" role="alert">
          <p>{{ problem.message }}</p>
          <p v-if="problem.kind === 'no-key'">Add your key in Settings to use it. You pay your provider for each use, usually a small fraction of a cent.</p>
          <p v-if="hint" class="hint">{{ hint }}</p>
        </div>

        <section v-if="state === 'problem' && problem?.detail" class="detail" aria-label="Error details">
          <h3 class="dlabel">What {{ problem.detail.provider }} said</h3>
          <dl>
            <template v-if="problem.detail.status"><dt>HTTP status</dt><dd>{{ problem.detail.status }}</dd></template>
            <template v-if="problem.detail.type"><dt>Error type</dt><dd>{{ problem.detail.type }}</dd></template>
            <template v-if="problem.detail.code"><dt>Error code</dt><dd>{{ problem.detail.code }}</dd></template>
            <template v-if="problem.detail.message"><dt>Message</dt><dd>{{ problem.detail.message }}</dd></template>
            <template v-if="problem.detail.requestId"><dt>Request id</dt><dd>{{ problem.detail.requestId }}</dd></template>
            <dt>Provider and model</dt><dd>{{ problem.detail.provider }}, {{ modelName }}</dd>
          </dl>
          <template v-if="problem.detail.body">
            <h3 class="dlabel">Full response</h3>
            <pre class="raw" tabindex="0">{{ problem.detail.body }}</pre>
          </template>
          <button type="button" class="secondary" @click="copyDetail">{{ copied ? 'Copied' : 'Copy error details' }}</button>
          <p class="mono note">The details are your provider's own answer. For a rejected key, a provider may quote a few of its characters; your full key is never shown or copied.</p>
        </section>

        <div class="actions">
          <NuxtLink v-if="needsSettings" to="/settings" class="primary" @click="open = false">Open Settings →</NuxtLink>
          <button v-if="state === 'done' || (state === 'problem' && !needsSettings)" type="button" class="secondary" @click="again">Ask again</button>
          <button type="button" class="link" @click="turnOff">Turn {{ cfg.label }} off</button>
        </div>
      </div>
    </template>
  </component>
</template>

<style scoped>
.meaning { display: flex; flex-direction: column; gap: var(--s4); padding-bottom: var(--s2); }
.original { margin: 0; padding-left: var(--s3); border-left: 3px solid var(--ol); color: var(--mu); white-space: pre-line; font-size: 15px; max-height: 12rem; overflow: auto; }
.modern { margin: 0; font-size: 20px; line-height: 1.45; white-space: pre-line; }
.mono { font-family: var(--mono); }
.status { margin: 0; color: var(--mu); }
.byline { margin: 0; font-size: 12px; color: var(--mu); }
.problem p { margin: 0 0 6px; font-weight: 600; }
.problem .hint { font-weight: 400; color: var(--mu); }
/* The provider's full answer: everything it said, so the reader can see the cause. */
.detail { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; border: var(--rule-w) solid var(--ol); padding: var(--s3); }
.dlabel { margin: 0; font-family: var(--mono); font-size: 12px; font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .06em; }
.detail dl { margin: 0; display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 12px; font-size: 14px; }
.detail dt { color: var(--mu); }
.detail dd { margin: 0; font-family: var(--mono); overflow-wrap: anywhere; }
.note { margin: 0; font-size: 11px; color: var(--mu); }
.raw { margin: 0; max-height: 12rem; width: 100%; overflow: auto; padding: 8px; background: var(--bg); border: var(--rule-w) solid var(--ru); font-family: var(--mono); font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
.thread { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--s3); }
.thread p { margin: 0; overflow-wrap: anywhere; }
.q { font-weight: 700; }
.a { white-space: pre-line; line-height: 1.45; }
.follow { display: flex; flex-direction: column; gap: 6px; }
.frow { display: flex; gap: 8px; }
.frow input { flex: 1; min-width: 0; min-height: var(--target); padding: 0 12px; background: transparent; color: var(--fg); border: var(--rule-w) solid var(--ol); font: inherit; }
.secondary:disabled { opacity: .45; cursor: default; }
.actions { display: flex; flex-wrap: wrap; gap: var(--s3); align-items: center; }
.primary { display: inline-flex; align-items: center; min-height: var(--target); padding: 0 20px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font-weight: 800; text-decoration: none; }
.secondary { min-height: var(--target); padding: 0 16px; background: transparent; color: var(--fg); border: var(--rule-w) solid var(--fg); font: inherit; font-weight: 700; cursor: pointer; }
.link { margin-left: auto; background: none; border: 0; padding: 0; color: var(--mu); text-decoration: underline; font: inherit; font-size: 14px; cursor: pointer; min-height: var(--target); }
</style>
