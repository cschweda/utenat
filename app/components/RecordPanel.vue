<script setup lang="ts">
import utenat from '~~/utenat.config'
import type { DrillItem } from '../../core/drill.ts'
import type { Work } from '../../core/work.ts'
import type { RecordingRow } from '~/storage/db'
import { deleteRecordings, saveRecording } from '~/storage/repo'
import { lineLabel } from '../../core/layout.ts'

/**
 * My voice (docs/DESIGN.md, Voices): you read the passage aloud, pressing Next line (or
 * Space) at each new line, so each line is its own clip; any one line can be read again
 * alone. Kept on this device and in your backups, never uploaded. Your recording becomes
 * the voice of this passage in Say it and Listen.
 */
const props = defineProps<{ work: Work, units: DrillItem[], passageId: string, recordings: RecordingRow[], phone?: boolean, /** Whose lines, where there are others' too. */ who?: 'mine' | 'others' | 'all' }>()
const emit = defineEmits<{ changed: [], current: [lines: number[]], who: [w: 'mine' | 'others' | 'all'] }>()

const status = ref<'idle' | 'starting' | 'recording'>('idle')
/** Bumped on unmount and on stop: a microphone granted after either is let go at once. */
let generation = 0
const only = ref(false)
const k = ref(0)
const problem = ref('')
const confirmDelete = ref(false)
let stream: MediaStream | undefined
let recorder: MediaRecorder | undefined
/** Notes when the clip being recorded is stopped. */
let stopping = () => {}
let limit: ReturnType<typeof setTimeout> | undefined

const idOf = (i: number) => props.work.tokens.id[i]!
const clipOf = (u: DrillItem) => props.recordings.find(r => r.from === idOf(u.from))
const linesOf = (u: DrillItem) => {
  const out: number[] = []
  for (let l = props.work.lineAt(u.from); l >= 0 && l < props.work.file.lines.length && props.work.file.lines[l]![3] <= u.to; l++) out.push(l)
  return out
}
const labelOf = (u: DrillItem) => {
  const t = props.work.text(u.from, u.to)
  return `${lineLabel(props.work, props.work.lineAt(u.from))} · ${t.length > 48 ? `${t.slice(0, 48)}…` : t}`
}
watch([status, k], () => emit('current', status.value === 'recording' && props.units[k.value] ? linesOf(props.units[k.value]!) : []))

function beginClip() {
  if (!stream) return
  const unit = props.units[k.value]!
  const rec = makeRecorder(stream)
  recorder = rec
  // This clip's own: the sound of the one before arrives after this one has begun.
  const parts: Blob[] = []
  // This clip's own: by the time it has stopped, the next line's has begun.
  const started = performance.now()
  let stopped = 0
  stopping = () => (stopped = performance.now())
  rec.ondataavailable = e => e.data.size && parts.push(e.data)
  rec.onstop = async () => {
    const audio = new Blob(parts, { type: rec.mimeType || 'audio/webm' })
    if (audio.size) {
      await saveRecording(useDb(), { passageId: props.passageId, from: idOf(unit.from), to: idOf(unit.to), audio, mime: audio.type, ms: Math.round((stopped || performance.now()) - started) })
      emit('changed')
    }
  }
  rec.onerror = () => {
    problem.value = 'This line could not be recorded.'
    debugLog('error', 'Recording failed', { type: rec.mimeType })
    finish()
  }
  rec.start()
  clearTimeout(limit)
  limit = setTimeout(() => next(), utenat.recordings.maxSeconds * 1000)
}

async function start(from = 0, one = false) {
  if (status.value !== 'idle') return
  problem.value = ''
  status.value = 'starting'
  const gen = ++generation
  const mic = await openMicrophone()
  if ('problem' in mic) {
    if (gen === generation) status.value = 'idle'
    problem.value = mic.problem
    return
  }
  const got = mic.stream
  // The panel was closed, or Stop pressed, while the browser was asking: release the microphone.
  if (gen !== generation) {
    got.getTracks().forEach(t => t.stop())
    return
  }
  stream = got
  k.value = from
  only.value = one
  status.value = 'recording'
  beginClip()
}

function stopClip() {
  if (recorder?.state !== 'recording') return
  stopping()
  recorder.stop()
}
/** Next line: keeps this line's clip, and starts the next (or finishes). */
function next() {
  if (status.value !== 'recording') return
  clearTimeout(limit)
  stopClip()
  if (only.value || k.value + 1 >= props.units.length) return finish()
  k.value++
  beginClip()
}
/** Stop: keeps the line being read, and stops recording. */
function finish() {
  generation++
  clearTimeout(limit)
  stopClip()
  stream?.getTracks().forEach(t => t.stop())
  stream = undefined
  status.value = 'idle'
}

function onKey(e: KeyboardEvent) {
  if (status.value !== 'recording' || (e.target as HTMLElement).closest('input, textarea, select')) return
  if (e.key === ' ') {
    e.preventDefault()
    next()
  }
  else if (e.key === 'Escape') finish()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  finish()
})

let playing: HTMLAudioElement | undefined
function playOne(r: RecordingRow) {
  playing?.pause()
  const url = URL.createObjectURL(r.audio)
  playing = new Audio(url)
  playing.onended = () => URL.revokeObjectURL(url)
  playing.play().catch(() => (problem.value = 'This recording could not be played.'))
}
async function removeAll() {
  if (status.value !== 'idle') return
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  confirmDelete.value = false
  await deleteRecordings(useDb(), props.passageId)
  emit('changed')
}
const recorded = computed(() => props.units.filter(u => clipOf(u)).length)
const secs = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.round(ms / 1000) % 60).padStart(2, '0')}`
</script>

<template>
  <section class="record" :class="{ phone }" aria-label="Record">
    <div class="label">My voice · {{ recorded }} of {{ units.length }} lines recorded</div>
    <label v-if="who" class="who">
      <span class="label">Record</span>
      <select :value="who" :disabled="status !== 'idle'" @change="emit('who', ($event.target as HTMLSelectElement).value as 'mine')">
        <option value="mine">My lines</option>
        <option value="others">The other parts</option>
        <option value="all">Every line</option>
      </select>
    </label>
    <template v-if="status !== 'recording'">
      <p class="hint">Read the passage aloud, pressing <strong>Next line</strong> (or Space) as you start each new line. Your recording becomes the voice of this passage in Say it and Listen; lines you have not recorded keep the device voice. It stays on this device and in your backups.</p>
      <button type="button" class="go" :disabled="!units.length || status !== 'idle'" @click="start(0)">{{ recorded ? 'Record it all again' : 'Record your reading' }}</button>
    </template>
    <template v-else>
      <p class="mono now" aria-live="polite">Recording line {{ k + 1 }} of {{ units.length }}</p>
      <button type="button" class="go" @click="next">{{ only || k + 1 >= units.length ? 'Done' : 'Next line' }}</button>
      <button type="button" class="stop" @click="finish">Stop</button>
      <p class="mono keys">Space: next line · Escape: stop</p>
    </template>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>

    <ol v-if="units.length" class="units">
      <li v-for="(u, i) in units" :key="u.key" class="unit" :class="{ now: status === 'recording' && i === k }">
        <span class="what">{{ labelOf(u) }}</span>
        <span class="mono len">{{ clipOf(u) ? secs(clipOf(u)!.ms) : '—' }}</span>
        <button v-if="clipOf(u)" type="button" class="small" :aria-label="`Play your recording of ${labelOf(u)}`" @click="playOne(clipOf(u)!)">▶</button>
        <button type="button" class="small" :disabled="status !== 'idle'" :aria-label="`Record ${labelOf(u)} again`" @click="start(i, true)">●</button>
      </li>
    </ol>
    <button v-if="recorded" type="button" class="link" :disabled="status !== 'idle'" @click="removeAll">{{ confirmDelete ? 'Press again to delete every recording of this passage' : 'Delete all recordings' }}</button>
  </section>
</template>

<style scoped>
.record { display: flex; flex-direction: column; gap: var(--s3); }
.label { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.who { display: flex; flex-direction: column; gap: 6px; }
.who select { min-height: var(--target); background: var(--bg); color: var(--fg); border: var(--rule-w) solid var(--ol); padding: 0 var(--s3); font: inherit; font-size: 14px; }
.hint { margin: 0; color: var(--mu); font-size: 15px; line-height: 1.5; }
.hint strong { color: var(--fg); }
.go { min-height: 96px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-size: 28px; font-weight: 800; font-stretch: 85%; letter-spacing: -.02em; cursor: pointer; }
.go:disabled { opacity: .45; cursor: default; }
.stop { min-height: var(--target); background: transparent; color: var(--fg); border: var(--rule-w) solid var(--fg); font: inherit; font-weight: 700; cursor: pointer; }
.now, .keys { margin: 0; font-family: var(--mono); font-size: 13px; }
.keys { color: var(--mu); text-align: center; }
.problem { margin: 0; font-weight: 600; }
.units { list-style: none; margin: 0; padding: 0; max-height: 18rem; overflow: auto; }
.unit { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto; gap: 8px; align-items: center; padding: 6px 0; border-top: var(--rule-w) solid var(--ru); font-size: 13px; }
.unit.now { background: var(--pn); }
.what { overflow-wrap: anywhere; }
.len { font-family: var(--mono); font-size: 12px; color: var(--mu); }
.small { min-width: var(--target); min-height: var(--target); background: transparent; color: var(--fg); border: var(--rule-w) solid var(--ol); cursor: pointer; }
.small:disabled { opacity: .45; cursor: default; }
.link { align-self: flex-start; background: none; border: 0; padding: 0; color: var(--fg); text-decoration: underline; font: inherit; font-size: 14px; cursor: pointer; min-height: var(--target); }
.phone { max-height: 50vh; overflow-y: auto; padding: var(--s4); border-top: var(--rule-w) solid var(--ru); background: var(--bg); }
.phone .go { min-height: 72px; flex: none; }
.phone .units { max-height: none; overflow: visible; }
</style>
