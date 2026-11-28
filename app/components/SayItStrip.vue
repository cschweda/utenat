<script setup lang="ts">
const props = defineProps<{ library: string }>()
const emit = defineEmits<{ play: [], voice: [] }>()
const { speaking, voice, rate, problem, stop, index, queue } = useSayIt(computed(() => props.library))
</script>

<template>
  <section class="strip" aria-label="Say it">
    <button v-if="!speaking" type="button" class="play" aria-label="Say it: play these lines" @click="emit('play')">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><path d="M5 3l12 7-12 7z" fill="currentColor" /></svg>
    </button>
    <button v-else type="button" class="play" aria-label="Stop reading" @click="stop()">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20"><rect x="4" y="4" width="12" height="12" fill="currentColor" /></svg>
    </button>
    <button type="button" class="who" aria-haspopup="dialog" @click="emit('voice')">
      <span class="t">Say it</span>
      <span class="mono">{{ speaking ? `Reading ${index + 1} of ${queue.length}` : `${voice ? accentName(voice.lang) : 'No voice'} · ${rate}×` }}</span>
      <span class="sr-only">. Change voice</span>
    </button>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
  </section>
</template>

<style scoped>
.strip { position: sticky; bottom: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--s3); padding: 10px var(--s4); background: var(--pn); border-top: var(--rule-w) solid var(--ru); }
.play { width: 48px; height: 48px; flex: 0 0 48px; background: var(--fg); color: var(--bg); border: 0; display: flex; align-items: center; justify-content: center; cursor: pointer; }
.who { flex-grow: 1; min-width: 0; min-height: 48px; text-align: left; background: none; border: 0; color: var(--fg); cursor: pointer; display: flex; flex-direction: column; justify-content: center; font: inherit; }
.t { font-weight: 700; font-size: 15px; }
.problem { flex-basis: 100%; margin: 0; font-size: 14px; color: var(--fg); }
.mono { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
