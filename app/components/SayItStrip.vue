<script setup lang="ts">
const props = defineProps<{ library: string, learnProblem?: string, highlighting?: boolean, hint?: string }>()
const emit = defineEmits<{ play: [], voice: [], learn: [], highlight: [] }>()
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
    <button type="button" class="hl" :aria-pressed="highlighting" @click="emit('highlight')">Highlight</button>
    <button type="button" class="learn" @pointerdown.prevent @click="emit('learn')">Learn this</button>
    <p class="hint" role="status">{{ hint }}</p>
    <p v-if="problem || learnProblem" class="problem" role="alert">{{ problem || learnProblem }}</p>
  </section>
</template>

<style scoped>
.strip { position: sticky; bottom: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--s3); padding: 10px var(--s4); background: var(--pn); border-top: var(--rule-w) solid var(--ru); }
/* The page keeps 160px clear at the bottom for this strip (main.css); its own buttons must not be
   lifted clear of it as well, or focusing one would scroll the page. */
.strip button { scroll-margin-bottom: -200px; }
.play { width: 48px; height: 48px; flex: 0 0 48px; background: var(--fg); color: var(--bg); border: 0; display: flex; align-items: center; justify-content: center; cursor: pointer; }
.who { flex-grow: 1; min-width: 0; min-height: 48px; text-align: left; background: none; border: 0; color: var(--fg); cursor: pointer; display: flex; flex-direction: column; justify-content: center; font: inherit; }
.t { font-weight: 700; font-size: 15px; }
.learn { min-height: 48px; padding: 0 16px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-weight: 800; font-size: 15px; cursor: pointer; flex: 0 0 auto; }
.hl { min-height: 48px; padding: 0 12px; background: transparent; color: var(--fg); border: var(--rule-w) solid var(--fg); font: inherit; font-weight: 700; font-size: 15px; cursor: pointer; flex: 0 0 auto; }
.hl[aria-pressed="true"] { background: var(--fg); color: var(--bg); }
.hint { flex-basis: 100%; margin: 0; font-size: 14px; font-weight: 600; }
.hint:empty { display: none; }
/* Narrow: the two actions share a row of their own. */
@media (max-width: 479px) {
  .strip { gap: 8px; }
  .who { flex-basis: calc(100% - 56px); }
  .hl, .learn { flex: 1 1 0; min-height: 44px; }
}
.problem { flex-basis: 100%; margin: 0; font-size: 14px; color: var(--fg); }
.mono { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
