<script setup lang="ts">
import utenat from '~~/utenat.config'
import { MEANING_SYSTEM, asScript, meaningPrompt } from '../../core/meaning.ts'
import type { LinePart } from '../../core/meaning.ts'
import type { Work } from '../../core/work.ts'
import { MeaningProblem } from '~/composables/useMeaning'

/**
 * Modern meaning (utenat.config.ts, meaning): the selected words put into plain
 * present-day English by the reader's chosen provider, with their own API key.
 * A modal on desktop, a sheet on the phone, like the line menu.
 */
const props = defineProps<{ work: Work, parts: LinePart[], sectionName: string, mine: boolean }>()
const open = defineModel<boolean>('open', { required: true })

const cfg = utenat.meaning
const m = useMeaning()
const phone = useIsPhone()
const UModal = resolveComponent('UModal')
const UDrawer = resolveComponent('UDrawer')
const providerName = computed(() => cfg.providers[m.provider.value]?.name ?? '')
const state = ref<'idle' | 'asking' | 'done' | 'problem'>('idle')
const answer = ref<{ text: string, model: { name: string }, provider: string }>()
const problem = ref<MeaningProblem>()
const tooLong = computed(() => props.parts.reduce((n, p) => n + p.text.length, 0) > cfg.maxSelection)
const original = computed(() => asScript(props.work, props.parts))

async function ask() {
  await m.ready()
  answer.value = undefined
  problem.value = undefined
  if (props.mine && !m.allowMine.value) {
    problem.value = new MeaningProblem('other', 'Modern meaning is off for your own texts, so they are never sent anywhere. You can allow it in Settings.')
    state.value = 'problem'
    return
  }
  if (tooLong.value) {
    problem.value = new MeaningProblem('other', `The selection is longer than ${cfg.maxSelection.toLocaleString()} characters. Select a speech or a stanza at a time.`)
    state.value = 'problem'
    return
  }
  state.value = 'asking'
  try {
    answer.value = await m.ask(MEANING_SYSTEM, meaningPrompt({ work: props.work, selected: props.parts, sectionName: props.sectionName, contextBefore: cfg.contextBefore, contextAfter: cfg.contextAfter }))
    state.value = 'done'
  }
  catch (e) {
    problem.value = e instanceof MeaningProblem ? e : new MeaningProblem('other', String(e))
    state.value = 'problem'
  }
}
watch(open, (v) => {
  if (v) ask()
}, { immediate: true })

async function turnOff() {
  await m.setOn(false)
  open.value = false
}
const needsSettings = computed(() => problem.value && ['no-key', 'bad-key', 'credit'].includes(problem.value.kind) || (props.mine && !m.allowMine.value))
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

        <p v-if="state === 'asking'" class="mono status" role="status">Asking {{ providerName }}…</p>

        <template v-else-if="state === 'done' && answer">
          <p class="modern" aria-live="polite">{{ answer.text }}</p>
          <p class="mono byline">{{ answer.model.name }} ({{ answer.provider }}), on your API key. {{ cfg.caveat }}</p>
        </template>

        <div v-else-if="state === 'problem' && problem" class="problem" role="alert">
          <p>{{ problem.message }}</p>
          <p v-if="problem.kind === 'no-key'">Add your key in Settings to use it. You pay your provider for each use, usually a small fraction of a cent.</p>
        </div>

        <div class="actions">
          <NuxtLink v-if="needsSettings" to="/settings" class="primary" @click="open = false">Open Settings →</NuxtLink>
          <button v-if="state === 'done' || (state === 'problem' && !needsSettings)" type="button" class="secondary" @click="ask">Ask again</button>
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
.actions { display: flex; flex-wrap: wrap; gap: var(--s3); align-items: center; }
.primary { display: inline-flex; align-items: center; min-height: var(--target); padding: 0 20px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font-weight: 800; text-decoration: none; }
.secondary { min-height: var(--target); padding: 0 16px; background: transparent; color: var(--fg); border: var(--rule-w) solid var(--fg); font: inherit; font-weight: 700; cursor: pointer; }
.link { margin-left: auto; background: none; border: 0; padding: 0; color: var(--mu); text-decoration: underline; font: inherit; font-size: 14px; cursor: pointer; min-height: var(--target); }
</style>
