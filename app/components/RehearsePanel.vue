<script setup lang="ts">
import utenat from '~~/utenat.config'
import type { Part } from '../../core/rehearse.ts'

/** Rehearse's controls: the part and the kind of run before it starts, then the large button. */
const props = defineProps<{ r: ReturnType<typeof useRehearsal>, parts: Part[], part: string, phone?: boolean }>()
const emit = defineEmits<{ part: [key: string], voice: [], line: [], learn: [] }>()
const p = utenat.rehearse.pace
const label = computed(() => props.parts.find(x => x.key === props.part)?.label ?? '')
const r = props.r
const state = r.state
const yours = computed(() => r.step.value?.type === 'mine')
</script>

<template>
  <section class="reh" :class="{ phone }" aria-label="Rehearse">
    <template v-if="state === 'ready'">
      <div class="label">Rehearse</div>
      <label class="field"><span class="label">Your part</span>
        <select :value="part" @change="emit('part', ($event.target as HTMLSelectElement).value)">
          <option value="" disabled>Choose a part</option>
          <option v-for="x in parts" :key="x.key" :value="x.key">{{ x.label }} ({{ x.speeches }})</option>
        </select>
      </label>
      <button v-if="part" type="button" class="go" :disabled="!r.mine.value" @click="r.start()">Start</button>
      <p v-else class="hint">Choose your part. The others’ lines are given, and the scene stops at yours.</p>
      <template v-if="part">
        <label class="field"><span class="label">What is given</span>
          <select v-model="r.run.value">
            <option value="full">Everything, in order</option>
            <option value="cue">Only the last words before my lines</option>
            <option value="mine">Only my lines</option>
          </select>
        </label>
        <label class="field"><span class="label">After my line</span>
          <select v-model="r.advance.value">
            <option value="press">Wait until I press</option>
            <option value="time">Go on after a time</option>
          </select>
        </label>
        <label v-if="r.advance.value === 'time'" class="field"><span class="label">My pace: {{ r.pace.value.toFixed(1) }}×</span>
          <input v-model.number="r.pace.value" type="range" :min="p.min" :max="p.max" :step="p.step">
        </label>
        <label class="check"><input v-model="r.aloud.value" type="checkbox"> <span>Say the other parts aloud</span></label>
        <p v-if="r.recorded.value" class="hint">{{ r.recorded.value }} of the others’ lines will be heard in your recording.</p>
        <div class="two">
          <button type="button" class="small" @click="emit('voice')">Voices</button>
          <button type="button" class="small" @click="emit('learn')">Drill my lines</button>
        </div>
      </template>
    </template>

    <template v-else-if="state === 'over'">
      <p class="mono" role="status">The end. {{ r.prompts.value ? `Line! was pressed ${r.prompts.value} ${r.prompts.value === 1 ? 'time' : 'times'}.` : 'You did it without a prompt.' }}</p>
      <button type="button" class="go" @click="r.start()">Again</button>
      <div class="two">
        <button type="button" class="small" @click="r.reset()">Change the part or run</button>
        <button type="button" class="small" @click="emit('learn')">Drill my lines</button>
      </div>
    </template>

    <template v-else>
      <p class="mono" role="status">{{ state === 'paused' ? 'Paused' : yours ? `${label}: your line` : 'Listen for your cue' }}</p>
      <p class="mono mu">Your speech {{ Math.max(1, r.position.value) }} of {{ r.mine.value }}</p>
      <button v-if="state === 'paused'" type="button" class="go" @click="r.resume()">Go on</button>
      <button v-else-if="yours" type="button" class="go" @click="r.done()">I’ve said it</button>
      <button v-else type="button" class="go wait" @click="r.done()">Skip this line</button>
      <div class="two">
        <button type="button" class="small" :disabled="!yours || state !== 'running'" @click="emit('line')">Line!</button>
        <button type="button" class="small" @click="r.back()">Back</button>
        <button v-if="state === 'running'" type="button" class="small" @click="r.pause()">Pause</button>
        <button type="button" class="small" @click="r.reset()">Stop</button>
      </div>
      <p v-if="!phone" class="mono mu keys">Space: go on · L: line · B: back · Escape: pause</p>
    </template>
    <p v-if="r.problem.value" class="problem" role="alert">{{ r.problem.value }}</p>
  </section>
</template>

<style scoped>
.reh { display: flex; flex-direction: column; gap: var(--s3); }
.label { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.field { display: flex; flex-direction: column; gap: 6px; }
select { min-height: var(--target); width: 100%; background: var(--bg); color: var(--fg); border: var(--rule-w) solid var(--ol); padding: 0 var(--s3); font: inherit; font-size: 15px; }
input[type="range"] { min-height: var(--target); accent-color: var(--ac); }
.check { display: flex; align-items: center; gap: 10px; min-height: var(--target); cursor: pointer; }
.check input { flex: none; width: 20px; height: 20px; accent-color: var(--ac); }
.hint { margin: 0; color: var(--mu); font-size: 15px; line-height: 1.5; }
.mono { margin: 0; font-family: var(--mono); font-size: 13px; }
.mu { color: var(--mu); }
.keys { text-align: center; }
.go { min-height: 120px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-size: 30px; font-weight: 800; font-stretch: 85%; letter-spacing: -.02em; cursor: pointer; }
.go.wait { background: transparent; color: var(--fg); border-color: var(--fg); }
.go:disabled { opacity: .45; cursor: default; }
.two { display: flex; flex-wrap: wrap; gap: 8px; }
.small { flex: 1 1 40%; min-height: 56px; padding: 0 8px; background: transparent; color: var(--fg); border: var(--rule-w) solid var(--fg); font: inherit; font-weight: 700; font-size: 15px; cursor: pointer; }
.small:disabled { opacity: .45; cursor: default; }
.problem { margin: 0; font-weight: 600; }
.phone { padding: var(--s3) var(--s4); gap: 8px; max-height: 62vh; overflow-y: auto; }
.phone .go { min-height: 96px; }
.phone .small { flex-basis: 20%; font-size: 14px; }
</style>
