<script setup lang="ts">
import utenat from '~~/utenat.config'
import type { Chunk } from '../../core/speech.ts'

/**
 * Listen (docs/DESIGN.md, Practice modes): the passage, or the chosen beat, read aloud
 * again and again with a pause between readings, for learning by ear. The same voices as
 * Say it; nothing is recorded. Stops when the page is left.
 */
const props = defineProps<{ library: string, chunks: Chunk[], phone?: boolean, clips?: (c: Chunk) => Blob | undefined }>()
const emit = defineEmits<{ voice: [] }>()
const cfg = utenat.drills.listen
const sayIt = useSayIt(computed(() => props.library))
const repeats = ref<number>(cfg.repeats) // 0: until stopped
const gap = ref<number>(cfg.gapSeconds)
const on = ref(false)
const round = ref(0)
let timer: ReturnType<typeof setTimeout> | undefined

function start() {
  clearTimeout(timer)
  on.value = true
  round.value = 1
  sayIt.play(props.chunks, { clips: props.clips })
}
function stop() {
  on.value = false
  clearTimeout(timer)
  sayIt.stop()
}
// When a reading ends: read again after the pause, until the repeats are done or Stop.
watch(() => sayIt.speaking.value, (now, before) => {
  if (!before || now || !on.value) return
  if (repeats.value && round.value >= repeats.value) {
    on.value = false
    return
  }
  timer = setTimeout(() => {
    if (!on.value) return
    round.value++
    sayIt.play(props.chunks, { clips: props.clips })
  }, gap.value * 1000)
})
onBeforeUnmount(stop)
const status = computed(() => (on.value ? `Reading ${round.value}${repeats.value ? ` of ${repeats.value}` : ''}` : round.value ? 'Stopped' : ''))
</script>

<template>
  <section class="listen" :class="{ phone }" aria-label="Listen">
    <div class="label">Listen<template v-if="sayIt.voice.value"> · {{ sayIt.voice.value.name }}</template></div>
    <p class="hint">The passage read aloud again and again, with a pause between readings. Follow the text, then say it with the voice.</p>
    <button v-if="!on" type="button" class="go" @click="start">Listen</button>
    <button v-else type="button" class="go stop" @click="stop">Stop</button>
    <p class="mono status" aria-live="polite">{{ status }}</p>
    <p v-if="sayIt.problem.value" class="problem" role="alert">{{ sayIt.problem.value }}</p>
    <div class="row">
      <label class="pick">
        <span class="label">Readings</span>
        <select v-model.number="repeats">
          <option v-for="n in cfg.repeatChoices" :key="n" :value="n">{{ n }}</option>
          <option :value="0">Until I stop</option>
        </select>
      </label>
      <label class="pick">
        <span class="label">Pause</span>
        <select v-model.number="gap">
          <option v-for="g in cfg.gapChoices" :key="g" :value="g">{{ g ? `${g} seconds` : 'None' }}</option>
        </select>
      </label>
    </div>
    <button type="button" class="link" @click="emit('voice')">Change voice</button>
  </section>
</template>

<style scoped>
.listen { display: flex; flex-direction: column; gap: var(--s3); }
.label { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.hint { margin: 0; color: var(--mu); font-size: 15px; line-height: 1.5; }
.go { min-height: 96px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-size: 32px; font-weight: 800; font-stretch: 85%; letter-spacing: -.02em; cursor: pointer; }
.go.stop { background: transparent; color: var(--fg); border-color: var(--fg); }
.status { margin: 0; font-family: var(--mono); font-size: 13px; min-height: 1.4em; }
.problem { margin: 0; font-weight: 600; }
.row { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s3); }
.pick { display: flex; flex-direction: column; gap: 4px; }
select { min-height: var(--target); padding: 0 10px; background: var(--bg); color: var(--fg); border: var(--rule-w) solid var(--ol); font: inherit; font-size: 15px; }
.link { align-self: flex-start; background: none; border: 0; padding: 0; color: var(--fg); text-decoration: underline; font: inherit; cursor: pointer; min-height: var(--target); }
.phone { padding: var(--s4); border-top: var(--rule-w) solid var(--ru); background: var(--bg); }
.phone .go { min-height: 72px; }
</style>
