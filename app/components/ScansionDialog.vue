<script setup lang="ts">
/**
 * Stress marks for one verse line: each syllable a button that flips between weak and
 * strong. Saved in this browser and in backups; "Back to the suggestion" removes your edit.
 */
const props = defineProps<{ words: { text: string, marks: string }[], suggested?: string[], edited: boolean, label: string }>()
const emit = defineEmits<{ save: [marks: string[]], reset: [] }>()
const open = defineModel<boolean>('open', { required: true })
const phone = useIsPhone()
const UModal = resolveComponent('UModal')
const UDrawer = resolveComponent('UDrawer')
const marks = ref<string[]>([])
watch(open, (v) => {
  if (v) marks.value = props.words.map(w => w.marks)
}, { immediate: true })
function flip(k: number, i: number) {
  const m = [...marks.value[k]!]
  m[i] = m[i] === 'S' ? 'w' : 'S'
  marks.value = marks.value.map((x, j) => (j === k ? m.join('') : x))
}
const changed = computed(() => marks.value.some((m, k) => m !== props.words[k]?.marks))
function save() {
  emit('save', marks.value)
  open.value = false
}
</script>

<template>
  <component :is="phone ? UDrawer : UModal" v-model:open="open" :title="`Stress marks · ${label}`" description="Each syllable, weak or strong. Press one to change it.">
    <template #body>
      <div class="scan">
        <p class="note">The marks were suggested from a pronouncing dictionary and the meter, and are approximate. Change any syllable to how you hear it.</p>
        <ol class="words">
          <li v-for="(w, k) in words" :key="k" class="word">
            <span class="text">{{ w.text }}</span>
            <span class="syls" role="group" :aria-label="`Syllables of ${w.text}`">
              <span v-if="!marks[k]" class="none">no syllable</span>
              <button v-for="(m, i) in [...(marks[k] ?? '')]" :key="i" type="button" class="syl" :aria-pressed="m === 'S'" :aria-label="`${w.text}, syllable ${i + 1}: ${m === 'S' ? 'strong' : 'weak'}`" @click="flip(k, i)">{{ m === 'S' ? '/' : '˘' }}</button>
            </span>
          </li>
        </ol>
        <div class="row">
          <button type="button" class="primary" :disabled="!changed" @click="save">Save</button>
          <button v-if="edited" type="button" class="link" @click="emit('reset'); open = false">Back to the suggestion</button>
        </div>
      </div>
    </template>
  </component>
</template>

<style scoped>
.scan { display: flex; flex-direction: column; gap: var(--s4); }
.note { margin: 0; color: var(--mu); font-size: 14px; }
.words { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--s3) var(--s4); }
.word { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.text { font-size: 18px; }
.syls { display: flex; gap: 4px; }
.syl { min-width: 36px; min-height: 36px; background: transparent; color: var(--fg); border: var(--rule-w) solid var(--ol); font-family: var(--mono); font-size: 16px; cursor: pointer; }
.syl[aria-pressed="true"] { background: var(--fg); color: var(--bg); border-color: var(--fg); }
.none { font-family: var(--mono); font-size: 11px; color: var(--mu); }
.row { display: flex; gap: var(--s3); align-items: center; }
.primary { min-height: var(--target); padding: 0 18px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-weight: 800; cursor: pointer; }
.primary:disabled { opacity: .45; cursor: default; }
.link { background: none; border: 0; padding: 0; color: var(--fg); text-decoration: underline; font: inherit; cursor: pointer; min-height: var(--target); }
</style>
