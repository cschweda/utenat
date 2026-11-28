<script setup lang="ts">
import type { DrillState } from '../../core/drill.ts'

const props = defineProps<{
  state: DrillState
  /** 0-based position of the current unit among the counted ones. */
  position: number
  total: number
  beat?: string
  summary: string
  memorized: boolean
  phone?: boolean
  /** Build: what the next stage adds ("add beat 3"), when there is one. */
  nextStage?: string
}>()
const emit = defineEmits<{ line: [], check: [], next: [], missed: [], again: [], nextStage: [] }>()

/** One box per counted unit: filled when said without help, outlined when current (docs/UI.md). */
const boxes = computed(() => {
  const counted = props.state.items.map((it, k) => ({ it, k })).filter(x => x.it.counted)
  return counted.map(({ k }) => ({ done: props.state.results[k] === 'clean', now: k === props.state.current && props.state.phase !== 'done', missed: props.state.results[k] === 'missed' }))
})
const saying = computed(() => props.state.phase === 'saying')
const done = computed(() => props.state.phase === 'done')
</script>

<template>
  <section class="drill-panel" :class="{ phone }" aria-label="Drill controls">
    <div v-if="!phone" class="label">{{ beat ? `Beat · ${beat}` : 'The whole passage' }}</div>
    <div class="boxes" aria-hidden="true" :style="{ gridTemplateColumns: `repeat(${Math.min(boxes.length, 14)}, minmax(0, 1fr))` }">
      <i v-for="(b, k) in boxes" :key="k" :class="{ done: b.done, now: b.now }" />
    </div>
    <p class="mono caption">
      <template v-if="done">{{ summary }}</template>
      <template v-else-if="total">Line {{ position + 1 }} of {{ total }} · filled = said without help</template>
      <template v-else>Nothing to drill here.</template>
    </p>

    <template v-if="done">
      <p v-if="!nextStage" class="memo" :class="{ yes: memorized }">{{ memorized ? 'This passage is memorized.' : 'Not memorized yet: come back when lines are due.' }}</p>
      <button v-if="nextStage" type="button" class="linebtn stage" @click="emit('nextStage')">Next: {{ nextStage }}</button>
      <button type="button" class="again" @click="emit('again')">Again</button>
      <BackupNudge :check="Object.keys(state.results).length" />
    </template>
    <template v-else-if="total">
      <button type="button" class="linebtn" :disabled="!saying" @click="emit('line')">Line!</button>
      <div class="two">
        <button v-if="saying" type="button" @click="emit('check')">Check</button>
        <button v-else type="button" @click="emit('next')">Next</button>
        <button type="button" @click="emit('missed')">Missed</button>
      </div>
      <p class="mono keys">{{ phone ? 'Say the line aloud, then check yourself.' : 'Space: check, then next · L: line · M: missed' }}</p>
    </template>
  </section>
</template>

<style scoped>
.drill-panel { display: flex; flex-direction: column; gap: 10px; }
.label { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.boxes { display: grid; gap: 4px; }
.boxes i { height: 20px; border: var(--rule-w) solid var(--ol); }
.boxes i.done { background: var(--fg); border-color: var(--fg); }
.boxes i.now { border: 2px solid var(--fg); }
.caption { margin: 0; font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
/* "Line!" is the one accent button, large enough to hit without looking (docs/UI.md). */
.linebtn {
  min-height: 120px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline);
  font: inherit; font-size: 40px; font-weight: 800; font-stretch: 85%; letter-spacing: -.02em; cursor: pointer;
}
.linebtn:disabled { opacity: .45; cursor: default; }
.linebtn.stage { min-height: 72px; font-size: 22px; letter-spacing: -.01em; }
.two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.two button, .again { min-height: 64px; background: transparent; color: var(--fg); border: var(--rule-w) solid var(--fg); font: inherit; font-weight: 700; font-size: 17px; cursor: pointer; }
.keys { margin: 0; text-align: center; font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.memo { margin: 0; font-size: 15px; }
.memo.yes { font-weight: 700; }
.phone { padding: var(--s4); border-top: var(--rule-w) solid var(--ru); }
.phone .linebtn { min-height: 168px; font-size: 44px; }
</style>
