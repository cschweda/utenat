<script setup lang="ts">
const props = defineProps<{ library: string, target: string }>()
const emit = defineEmits<{ play: [], voice: [] }>()
const { speaking, queue, index, voice, rate, problem, stop } = useSayIt(computed(() => props.library))

/** One bar per chunk being read, filled as the voice advances (docs/UI.md, Say it). At most 40. */
const bars = computed(() => {
  const n = queue.value.length
  if (!speaking.value || !n) return []
  const count = Math.min(n, 40)
  const done = Math.floor(((index.value + 1) / n) * count)
  return Array.from({ length: count }, (_, k) => k < done)
})
const voiceLabel = computed(() => (voice.value ? `Voice: ${accentName(voice.value.lang).replace(/ English$/, '')}` : 'Voice'))
</script>

<template>
  <section class="sayit" aria-labelledby="sayit-label">
    <div id="sayit-label" class="label">01 · Say it</div>
    <div class="bars" aria-hidden="true">
      <i v-for="(on, k) in bars" :key="k" :class="{ on }" />
    </div>
    <p class="mono what">{{ speaking ? `Reading ${index + 1} of ${queue.length}` : target }}</p>
    <div class="row">
      <button v-if="!speaking" type="button" class="btn-solid" @click="emit('play')">Play</button>
      <button v-else type="button" class="btn-solid" @click="stop()">Stop</button>
      <button type="button" class="btn" aria-haspopup="dialog" @click="emit('voice')">{{ voiceLabel }}<span class="sr-only">. Speed {{ rate }}. Change voice</span></button>
    </div>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
  </section>
</template>

<style scoped>
.label { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.bars { display: flex; align-items: center; gap: 3px; height: 24px; margin: var(--s3) 0 var(--s2); }
.bars i { flex: 1 1 0; height: 24px; max-width: 24px; background: var(--fg); opacity: .3; }
.bars i.on { opacity: 1; }
.what { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); margin: 0 0 var(--s3); }
.row { display: flex; gap: 8px; flex-wrap: wrap; }
.btn-solid, .btn { min-height: var(--target); padding: 0 18px; font-size: 14px; border-radius: var(--radius); cursor: pointer; font-family: inherit; }
.btn-solid { background: var(--fg); color: var(--bg); border: 0; font-weight: 700; }
.btn { background: transparent; color: var(--fg); border: var(--rule-w) solid var(--ru); padding: 0 var(--s4); }
.btn:hover { border-color: var(--fg); }
.problem { margin: var(--s3) 0 0; font-size: 14px; color: var(--fg); }
</style>
