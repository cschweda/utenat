<script setup lang="ts">
import type { LexEntry } from '../../core/lexicon.ts'

/** The words of a line or selection, each looked up in Schmidt's Shakespeare-Lexicon when pressed. */
const props = defineProps<{ words: string[] }>()
const open = defineModel<boolean>('open', { required: true })
const lexicon = useLexicon()
const phone = useIsPhone()
const UModal = resolveComponent('UModal')
const UDrawer = resolveComponent('UDrawer')
const word = ref('')
const found = shallowRef<{ head: string, entries: LexEntry[] }[]>([])
const state = ref<'idle' | 'looking' | 'done' | 'problem'>('idle')
let turn = 0
async function look(w: string) {
  const t = ++turn
  word.value = w
  found.value = []
  state.value = 'looking'
  try {
    const r = await lexicon.lookUp(w)
    if (t !== turn) return
    found.value = r
    state.value = 'done'
  }
  catch {
    if (t === turn) state.value = 'problem'
  }
}
watch([open, () => props.words], ([o]) => {
  turn++
  state.value = 'idle'
  word.value = ''
  found.value = []
  if (o && props.words.length === 1) look(props.words[0]!)
}, { immediate: true })
const count = computed(() => found.value.reduce((n, f) => n + f.entries.length, 0))
</script>

<template>
  <component :is="phone ? UDrawer : UModal" v-model:open="open" title="Lexicon" description="Every way Shakespeare uses a word.">
    <template #body>
      <div class="lex">
        <ul v-if="words.length > 1" class="words" aria-label="Words">
          <li v-for="(w, i) in words" :key="i"><button type="button" class="w" :aria-pressed="word === w" @click="look(w)">{{ w }}</button></li>
        </ul>
        <div aria-live="polite" class="status">
          <p v-if="state === 'looking'" class="mono">Looking up “{{ word }}”…</p>
          <p v-else-if="state === 'problem'" role="alert">The lexicon could not be loaded. Check your connection and try again.</p>
          <p v-else-if="state === 'done' && !count">No entry was found for “{{ word }}”. Names, foreign words, and some spellings are not in it.</p>
          <p v-else-if="state === 'done'" class="mono">{{ count === 1 ? '1 entry' : `${count} entries` }} for “{{ word }}”</p>
        </div>
        <div v-if="count" class="entries" tabindex="0" role="region" aria-label="Entries">
          <template v-for="f in found" :key="f.head">
            <section v-for="(e, i) in f.entries" :key="i">
              <h3>{{ e.head }}</h3>
              <p v-for="(s, k) in e.senses" :key="k">{{ s }}</p>
            </section>
          </template>
        </div>
        <p class="mono">Alexander Schmidt, <cite>Shakespeare-Lexicon</cite> (third edition, 1902), from the <a href="https://www.perseus.tufts.edu/hopper/text?doc=Perseus:text:1999.03.0079" target="_blank" rel="noopener noreferrer">Perseus Digital Library</a>, Tufts University, <a href="https://creativecommons.org/licenses/by-sa/3.0/us/" target="_blank" rel="noopener noreferrer">CC BY-SA 3.0 US</a>; converted for Utenat. “a.” or “--” stands for the word itself; line numbers are those of an older edition. “[?]” marks a reference or character missing from the Perseus text; some other references there may be wrong. A word can have entries that do not apply here.</p>
      </div>
    </template>
  </component>
</template>

<style scoped>
.lex { display: flex; flex-direction: column; gap: var(--s3); }
.lex p { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
.words { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; max-height: 12rem; overflow-y: auto; }
.w { min-height: var(--target); padding: 0 12px; background: transparent; color: var(--fg); border: var(--rule-w) solid var(--ol); font: inherit; cursor: pointer; }
.w[aria-pressed="true"] { background: var(--fg); color: var(--bg); }
.entries { max-height: 45vh; overflow-y: auto; display: flex; flex-direction: column; gap: var(--s4); }
.entries section { display: flex; flex-direction: column; gap: 8px; }
h3 { margin: 0; font-size: 24px; font-weight: 800; }
.mono { font-family: var(--mono); font-size: 12px; color: var(--mu); }
.mono a { color: var(--fg); }
</style>
