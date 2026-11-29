<script setup lang="ts">
import utenat from '~~/utenat.config'
import { addAnchor, placeAt } from '../../core/compare.ts'
import type { Anchor } from '../../core/compare.ts'
import type { DrillItem } from '../../core/drill.ts'
import type { Work } from '../../core/work.ts'
import { textFileName } from '../../core/export.ts'

/**
 * Record and compare (docs/DESIGN.md, Practice modes): say the passage from memory with
 * the text hidden, then hear it with the text scrolling alongside. The place is an
 * estimate (core/compare.ts), put right with Line back and Line on. The recording is kept
 * only until the page is left, and never uploaded.
 */
const props = defineProps<{ work: Work, units: DrillItem[], title: string, phone?: boolean }>()
const emit = defineEmits<{ hidden: [hide: boolean], current: [lines: number[]] }>()

const status = ref<'ready' | 'starting' | 'recording' | 'done'>('ready')
const problem = ref('')
const seconds = ref(0)
const at = ref(0)
const length = ref(0)
const playing = ref(false)
const anchors = ref<Anchor[]>([])
const audioBlob = shallowRef<Blob>()
/** Bumped on stop and on unmount: a microphone granted after either is let go at once. */
let generation = 0
let stream: MediaStream | undefined
let recorder: MediaRecorder | undefined
let started = 0
let ticker: ReturnType<typeof setInterval> | undefined
let audio: HTMLAudioElement | undefined
let url = ''

const weights = computed(() => props.units.map(u => Math.max(1, props.work.text(u.from, u.to).length)))
const place = computed(() => (status.value === 'done' ? placeAt(weights.value, anchors.value, length.value, at.value) : -1))
const linesOf = (u: DrillItem | undefined) => {
  const out: number[] = []
  if (u) for (let l = props.work.lineAt(u.from); l >= 0 && l < props.work.file.lines.length && props.work.file.lines[l]![3] <= u.to; l++) out.push(l)
  return out
}
watch(place, i => emit('current', linesOf(props.units[i])))
watch(status, s => emit('hidden', s !== 'done'))

function letGo() {
  generation++
  clearInterval(ticker)
  stream?.getTracks().forEach(t => t.stop())
  stream = undefined
}
function forget() {
  audio?.pause()
  audio = undefined
  if (url) URL.revokeObjectURL(url)
  url = ''
  audioBlob.value = undefined
  playing.value = false
  anchors.value = []
  at.value = 0
}
async function start() {
  if (status.value === 'starting' || status.value === 'recording') return
  forget()
  problem.value = ''
  status.value = 'starting'
  const gen = ++generation
  const mic = await openMicrophone()
  if ('problem' in mic) {
    if (gen !== generation) return
    status.value = 'ready'
    problem.value = mic.problem
    return
  }
  if (gen !== generation) {
    mic.stream.getTracks().forEach(t => t.stop())
    return
  }
  stream = mic.stream
  const rec = makeRecorder(stream)
  const parts: Blob[] = []
  rec.ondataavailable = e => e.data.size && parts.push(e.data)
  rec.onstop = () => {
    // Stopped by leaving the page: nothing is kept.
    if (recorder !== rec) return
    length.value = performance.now() - started
    const blob = new Blob(parts, { type: rec.mimeType || 'audio/webm' })
    letGo()
    if (!blob.size) {
      status.value = 'ready'
      problem.value = 'Nothing was recorded.'
      return
    }
    audioBlob.value = blob
    url = URL.createObjectURL(blob)
    const a = new Audio(url)
    // The browser's own clock drives the place: four times a second or more.
    a.ontimeupdate = () => (at.value = a.currentTime * 1000)
    a.onplay = () => (playing.value = true)
    a.onpause = () => (playing.value = false)
    a.onended = () => (playing.value = false)
    audio = a
    status.value = 'done'
  }
  rec.onerror = () => {
    debugLog('error', 'Recording failed', { type: rec.mimeType })
    stop()
  }
  recorder = rec
  seconds.value = 0
  started = performance.now()
  rec.start()
  status.value = 'recording'
  ticker = setInterval(() => {
    seconds.value = Math.floor((performance.now() - started) / 1000)
    if (seconds.value >= utenat.recordings.maxReciteSeconds) stop()
  }, 250)
}
function stop() {
  if (recorder?.state === 'recording') recorder.stop()
}
function toggle() {
  if (!audio) return
  if (!audio.paused) return audio.pause()
  if (audio.ended) audio.currentTime = 0
  problem.value = ''
  audio.play().catch(() => (problem.value = 'This recording could not be played.'))
}
function fromStart() {
  if (!audio) return
  audio.currentTime = 0
  at.value = 0
  if (audio.paused) toggle()
}
/** "No: it is this line that is being heard." */
function move(by: number) {
  const i = Math.max(0, Math.min(props.units.length - 1, place.value + by))
  // The moment in the recording now, not when the browser last reported it.
  const t = audio ? audio.currentTime * 1000 : at.value
  anchors.value = addAnchor(anchors.value, { t, i })
  at.value = t
}
function save() {
  if (!audioBlob.value) return
  const ext = /mp4|aac/.test(audioBlob.value.type) ? 'm4a' : /ogg/.test(audioBlob.value.type) ? 'ogg' : 'webm'
  downloadFile(textFileName(props.title, '').replace(/txt$/, ext), audioBlob.value, audioBlob.value.type)
}
function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, [role="dialog"], [role="menu"]')) return
  if (status.value === 'recording' && e.key === 'Escape') stop()
  else if (status.value === 'done' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault()
    move(e.key === 'ArrowLeft' ? -1 : 1)
  }
}
// The passage or the beat changed: what was recorded is of something else.
watch(() => props.units.map(u => u.key).join(), () => {
  recorder = undefined
  letGo()
  forget()
  status.value = 'ready'
})
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  recorder = undefined
  letGo()
  forget()
})
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`
</script>

<template>
  <section class="compare" :class="{ phone }" aria-label="Compare">
    <div class="label">Record and compare</div>
    <template v-if="status === 'ready' || status === 'starting'">
      <p class="hint">Say the passage from memory; the text is hidden while you do. Then listen, with the text alongside. Kept only until you leave this page, and never uploaded.</p>
      <button type="button" class="go" :disabled="!units.length || status === 'starting'" @click="start">Record from memory</button>
    </template>
    <template v-else-if="status === 'recording'">
      <p class="mono" role="status">Recording</p>
      <p class="mono time" aria-hidden="true">{{ clock(seconds) }}</p>
      <button type="button" class="go" @click="stop">Stop</button>
    </template>
    <template v-else>
      <button type="button" class="go" @click="toggle">{{ playing ? 'Pause' : at > 0 && at < length - 300 ? 'Go on' : 'Listen' }}</button>
      <p class="mono time"><span class="sr-only">Place in the recording: </span>{{ clock(at / 1000) }} / {{ clock(length / 1000) }}</p>
      <div class="two">
        <button type="button" class="small" @click="move(-1)">← Line back</button>
        <button type="button" class="small" @click="move(1)">Line on →</button>
      </div>
      <p class="hint">The line shown is an estimate. If it is wrong, press Line back or Line on (or ← and →); the rest follows from there.</p>
      <div class="two">
        <button type="button" class="small" @click="fromStart">From the start</button>
        <button type="button" class="small" @click="start">Record again</button>
        <button type="button" class="small" @click="save">Save the audio</button>
      </div>
    </template>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
  </section>
</template>

<style scoped>
.compare { display: flex; flex-direction: column; gap: var(--s3); }
.label { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.hint { margin: 0; color: var(--mu); font-size: 15px; line-height: 1.5; }
.mono { margin: 0; font-family: var(--mono); font-size: 13px; }
.time { font-size: 20px; }
.go { min-height: 96px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-size: 28px; font-weight: 800; font-stretch: 85%; letter-spacing: -.02em; cursor: pointer; }
.go:disabled { opacity: .45; cursor: default; }
.two { display: flex; flex-wrap: wrap; gap: 8px; }
.small { flex: 1 1 40%; min-height: var(--target); padding: 0 8px; background: transparent; color: var(--fg); border: var(--rule-w) solid var(--ol); font: inherit; font-size: 14px; cursor: pointer; }
.problem { margin: 0; font-weight: 600; }
.phone { padding: var(--s3) var(--s4); border-top: var(--rule-w) solid var(--ru); background: var(--bg); gap: 8px; max-height: 45vh; overflow-y: auto; }
.phone .go { min-height: 56px; font-size: 22px; }
.phone .small { flex-basis: 28%; font-size: 13px; }
.phone .hint { font-size: 13px; line-height: 1.35; }
</style>
