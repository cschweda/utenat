<script setup lang="ts">
import { buildGroups, buildStages } from '../../../../../../core/build.ts'
import utenat from '~~/utenat.config'
import { drillItems, missed as markMissed, promptLine, startDrill, check as pressCheck, next as pressNext } from '../../../../../../core/drill.ts'
import type { DrillItem, DrillMode, DrillState, HideLevel } from '../../../../../../core/drill.ts'
import { lineLabel, rangeRows, sectionSlug } from '../../../../../../core/layout.ts'
import { resolve } from '../../../../../../core/ranges.ts'
import { chunks } from '../../../../../../core/speech.ts'
import { today } from '../../../../../../core/scheduler.ts'
import type { Result } from '../../../../../../core/scheduler.ts'
import type { Work } from '../../../../../../core/work.ts'
import type { MenuTarget } from '~/components/SceneText.vue'
import type { BeatRow, PassageRow } from '~/storage/db'
import { addBeat, beatsFor, deleteBeat, deletePassage, getPassage, recordingsFor, recordResult, renameBeat, reviewsByUnit } from '~/storage/repo'

const route = useRoute()
const libraryId = computed(() => String(route.params.library))
const workSlug = computed(() => String(route.params.work))
const base = computed(() => `/${libraryId.value}/${workSlug.value}`)
const { info: meta, missing } = useWorkInfo(libraryId, workSlug)
const passageId = computed(() => String(route.params.passage))
const modes = [
  { id: '', label: 'Read' },
  { id: 'hide', label: 'Hide' },
  { id: 'recite', label: 'Recite' },
  { id: 'review', label: 'Review' },
  { id: 'build', label: 'Build' },
  { id: 'listen', label: 'Listen' },
  { id: 'record', label: 'Record' },
  { id: 'compare', label: 'Compare' },
] as const
const modeId = computed(() => String(route.params.mode ?? ''))
const validMode = computed(() => modes.some(m => m.id === modeId.value))
// Listen reads the passage aloud on a loop: a reading mode, not a drill.
const listening = computed(() => modeId.value === 'listen')
// Record makes your own recording of the passage: a reading mode, not a drill.
const recordingMode = computed(() => modeId.value === 'record')
// Compare records you saying it from memory, then plays it back with the text: not a drill.
const comparing = computed(() => modeId.value === 'compare')
const compareHidden = ref(true)
const compareLines = ref<number[]>([])
const compareNow = computed(() => new Set(compareLines.value))
watch(modeId, () => {
  compareHidden.value = true
  compareLines.value = []
})
const drillMode = computed<DrillMode | undefined>(() => (modeId.value === '' || listening.value || recordingMode.value || comparing.value ? undefined : modeId.value as DrillMode))
const modeHref = (id: string) => `${base.value}/learn/${passageId.value}${id ? `/${id}` : ''}${route.query.beat ? `?beat=${route.query.beat}` : ''}`

// ---- Load the work and the passage --------------------------------------------------
const work = shallowRef<Work>()
const passage = ref<PassageRow>()
const range = ref<[number, number]>()
const sourceChanged = ref(false)
const failed = ref(false)
const beats = ref<BeatRow[]>([])

watch(passageId, async () => {
  failed.value = false
  work.value = undefined
  try {
    const [w, p] = await Promise.all([fetchWork(`${libraryId.value}/${workSlug.value}`), getPassage(useDb(), passageId.value)])
    if (!p || p.workId !== w.file.work.id) throw new Error('missing')
    const r = resolve(w, { workId: p.workId, from: p.from, to: p.to, sourceVersion: p.sourceVersion })
    if (!r.ok) throw new Error(r.reason)
    passage.value = p
    range.value = r.range
    sourceChanged.value = !r.sameSource
    beats.value = await beatsFor(useDb(), p.id)
    work.value = w
  }
  catch {
    failed.value = true
  }
}, { immediate: true })

const notFound = computed(() => failed.value || !validMode.value || missing.value)
useHead(() => ({ title: passage.value ? `${passage.value.title} · ${modes.find(m => m.id === modeId.value)?.label ?? ''} · ${utenat.site.name}` : utenat.site.name }))

// ---- Beats: named stretches; a drill can run on one ------------------------------------
/** Each beat's token range: from its start to the token before the next beat, or the passage's end. */
const beatRanges = computed(() => {
  const w = work.value
  const r = range.value
  if (!w || !r) return []
  const starts = beats.value
    .map(b => ({ b, at: w.indexOf(b.from) }))
    .filter((x): x is { b: BeatRow, at: number } => x.at !== undefined && x.at >= r[0] && x.at <= r[1])
    .sort((x, y) => x.at - y.at)
  return starts.map((x, k) => ({ beat: x.b, from: x.at, to: k + 1 < starts.length ? starts[k + 1]!.at - 1 : r[1] }))
})
const beatId = computed(() => (typeof route.query.beat === 'string' ? route.query.beat : ''))
const scope = computed<[number, number] | undefined>(() => {
  const b = beatRanges.value.find(x => x.beat.id === beatId.value)
  return b ? [b.from, b.to] : range.value
})
function setScope(id: string) {
  navigateTo({ path: route.path, query: id ? { beat: id } : {} }, { replace: true })
}

async function beatHere(t: MenuTarget) {
  const w = work.value
  const p = passage.value
  if (!w || !p || t.type !== 'line') return
  closeMenu()
  const at = w.file.lines[t.line]![3]
  await addBeat(useDb(), p.id, w.tokens.id[at]!, `Beat ${beats.value.length + 1}`)
  beats.value = await beatsFor(useDb(), p.id)
}
async function rename(b: BeatRow, name: string) {
  await renameBeat(useDb(), b.id, name.trim() || b.name)
  beats.value = await beatsFor(useDb(), passage.value!.id)
}
async function removeBeat(b: BeatRow) {
  await deleteBeat(useDb(), b.id)
  beats.value = await beatsFor(useDb(), passage.value!.id)
  if (beatId.value === b.id) setScope('')
}

// ---- Build: stages that add one group at a time ------------------------------------------
const stage = ref(0)
const stages = computed(() => {
  const w = work.value
  const s = scope.value
  if (!w || !s) return []
  // Over the whole passage the beats are the groups; within one beat, its lines.
  const beatsInScope = beatId.value ? [] : beatRanges.value.map(b => [b.from, b.to] as [number, number])
  return buildStages(buildGroups(w, s[0], s[1], beatsInScope, utenat.drills.buildGroupLines))
})
/** The range a drill covers: the current Build stage, or the scope. */
const drillRange = computed<[number, number] | undefined>(() => (drillMode.value === 'build' ? stages.value[stage.value] : scope.value))
const stageNoun = computed(() => (beatId.value || beatRanges.value.length < 2 ? 'lines' : 'beat'))
const nextStageLabel = computed(() => {
  if (drillMode.value !== 'build' || stage.value + 1 >= stages.value.length) return undefined
  return stageNoun.value === 'beat' ? `add beat ${stage.value + 2}` : 'add the next lines'
})
function nextStage() {
  if (stage.value + 1 >= stages.value.length) return
  stage.value++
  begin()
}

// ---- My voice: your recordings of this passage --------------------------------------------
const recordings = shallowRef<import('~/storage/db').RecordingRow[]>([])
async function reloadRecordings() {
  recordings.value = passage.value ? await recordingsFor(useDb(), passage.value.id) : []
}
watch(passage, reloadRecordings, { immediate: true })
/** Your clip for a chunk of the passage: the recording of the unit it starts. */
const clipFor = computed(() => {
  const w = work.value
  if (!w || !recordings.value.length) return undefined
  const byFrom = new Map(recordings.value.map(r => [r.from, r.audio]))
  return (c: import('../../../../../../core/speech.ts').Chunk) => {
    const u = w.unitAt(c.from)
    return u >= 0 ? byFrom.get(w.tokens.id[w.file.units[u]![0]]!) : undefined
  }
})
/** Whose lines Record takes: yours, the other parts' (for Rehearse, or Listen), or every one. */
const recordWho = ref<'mine' | 'others' | 'all'>('mine')
const hasOthers = computed(() => !!work.value && !!scope.value && passage.value?.speaker !== undefined && drillItems(work.value, scope.value[0], scope.value[1], passage.value.speaker).some(i => !i.counted && i.words.length))
/** The units you record: your own lines in the scope (other speakers' lines are cues). */
const recordUnits = computed(() => (work.value && scope.value && passage.value ? drillItems(work.value, scope.value[0], scope.value[1], passage.value.speaker)
  .filter(i => (modeId.value === 'record' && recordWho.value !== 'mine' ? i.words.length > 0 && (recordWho.value === 'all' || !i.counted) : i.counted)) : []))
const recordLines = ref<number[]>([])
const recordingNow = computed(() => new Set(recordLines.value))

// ---- Listen: the passage (or beat) read aloud on a loop ---------------------------------
const listenChunks = computed(() => (work.value && scope.value ? chunks(work.value, scope.value[0], scope.value[1], sayIt.respell) : []))

// ---- Rows and trouble spots --------------------------------------------------------------
const rows = computed(() => (work.value && drillRange.value ? rangeRows(work.value, drillRange.value[0], drillRange.value[1]) : []))
const trouble = shallowRef<Map<number, number>>(new Map())
async function refreshTrouble() {
  if (work.value) trouble.value = await troubleByLine(work.value)
}
watch(work, refreshTrouble)

// ---- The drill --------------------------------------------------------------------------
const level = ref<HideLevel>(1)
const state = ref<DrillState>()
const announce = ref('')
const nothingDue = ref('')

async function begin() {
  const w = work.value
  const s = drillRange.value
  const m = drillMode.value
  state.value = undefined
  nothingDue.value = ''
  if (!w || !s || !m || !passage.value) return
  let isDue: ((key: string) => boolean) | undefined
  if (m === 'review') {
    const reviews = await reviewsByUnit(useDb(), w.file.work.id)
    const day = today()
    isDue = key => (reviews.get(key)?.due ?? day) <= day
    const items = drillItems(w, s[0], s[1], passage.value.speaker, isDue)
    if (!items.some(i => i.counted)) {
      const next = drillItems(w, s[0], s[1], passage.value.speaker).map(i => reviews.get(i.key)?.due).filter(Boolean).sort()[0]
      nothingDue.value = next ? `Nothing is due today. The next line is due on ${next}.` : 'Nothing is due today.'
    }
  }
  state.value = startDrill(drillItems(w, s[0], s[1], passage.value.speaker, isDue))
  announce.value = ''
}
watch([work, drillMode, scope], () => {
  stage.value = 0
  begin()
}, { immediate: true })

const counted = computed(() => state.value?.items.map((it, k) => ({ it, k })).filter(x => x.it.counted) ?? [])
const position = computed(() => counted.value.findIndex(x => x.k === state.value?.current))
const itemOf = computed(() => {
  const map = new Map<number, number>()
  state.value?.items.forEach((it, k) => {
    for (let i = it.from; i <= it.to; i++) map.set(i, k)
  })
  return (i: number) => map.get(i) ?? -1
})

const unitText = (it: DrillItem) => work.value!.text(it.from, it.to)
function save(item: DrillItem, result: Result) {
  recordResult(useDb(), { workId: work.value!.file.work.id, unitKey: item.key, passageId: passage.value!.id, mode: drillMode.value!, result, sourceVersion: work.value!.sourceVersion })
    .then(refreshTrouble)
}
function line() {
  if (!state.value || state.value.phase !== 'saying') return
  const before = state.value.revealed
  state.value = promptLine(state.value, utenat.drills.promptWords)
  const it = state.value.items[state.value.current]!
  announce.value = it.words.slice(before, state.value.revealed).map(i => work.value!.tokens.text[i]).join(' ')
}
function check() {
  if (!state.value || state.value.phase !== 'saying') return
  state.value = pressCheck(state.value)
  announce.value = unitText(state.value.items[state.value.current]!)
}
function next() {
  if (!state.value) return
  const r = pressNext(state.value)
  if (!r) return
  save(r.item, r.result)
  state.value = r.state
  announce.value = r.state.phase === 'done' ? summary.value : ''
}
function missed() {
  if (!state.value) return
  const r = markMissed(state.value)
  if (!r) return
  save(r.item, r.result)
  announce.value = `Missed: ${unitText(r.item)}`
  state.value = r.state
  if (r.state.phase === 'done') announce.value = summary.value
}
function space() {
  if (!state.value) return
  if (state.value.phase === 'saying') check()
  else next()
}

const summary = computed(() => {
  const res = Object.values(state.value?.results ?? {})
  const n = (r: Result) => res.filter(x => x === r).length
  return `Done: ${n('clean')} said without help, ${n('prompted')} prompted, ${n('missed')} missed.`
})
const memorized = ref(false)
watch(() => state.value?.phase, async (phase) => {
  if (phase !== 'done' || !work.value) return
  // Give the last result a moment to land, then check the whole passage.
  setTimeout(async () => {
    memorized.value = (await passageSummaries(work.value!)).find(p => p.row.id === passage.value?.id)?.memorized ?? false
  }, 150)
})

// Space checks, then goes on; L is "Line!"; M is "Missed" (docs/UI.md, Drill screens).
function onKey(e: KeyboardEvent) {
  if (!drillMode.value || !state.value || e.metaKey || e.ctrlKey || e.altKey) return
  const el = e.target as HTMLElement
  if (el.closest('input, textarea, select, [role="dialog"], [contenteditable]')) return
  const k = e.key.toLowerCase()
  if (k === ' ' || k === 'pagedown' || k === 'arrowright') {
    e.preventDefault()
    space()
  }
  else if (k === 'l') {
    e.preventDefault()
    line()
  }
  else if (k === 'm') {
    e.preventDefault()
    missed()
  }
}
// A focused button would also act on Space when the key comes up; stop that, the key is ours.
function onKeyUp(e: KeyboardEvent) {
  if (drillMode.value && e.key === ' ' && !(e.target as HTMLElement).closest('input, textarea, select, [role="dialog"]')) e.preventDefault()
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKeyUp)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('keyup', onKeyUp)
})

// ---- Read mode: Say it and the line menu (Say this line, Start a beat here) ---------------
const sayIt = useSayIt(libraryId)
function playPassage() {
  const w = work.value
  const s = scope.value
  if (w && s) sayIt.play(chunks(w, s[0], s[1], sayIt.respell), { clips: clipFor.value })
}
onBeforeUnmount(() => sayIt.stop())
const voiceOpen = ref(false)
const phone = useIsPhone()
const menu = ref<MenuTarget>()
const menuOpen = ref(false)
const sheetOpen = ref(false)
let opener: HTMLElement | undefined
function openMenu(t: MenuTarget) {
  opener = t.el
  menu.value = t
  if (phone.value) sheetOpen.value = true
  else menuOpen.value = true
}
function closeMenu() {
  menuOpen.value = false
  sheetOpen.value = false
}
watch([menuOpen, sheetOpen], ([a, b]) => {
  if (!a && !b) nextTick(() => opener?.focus())
})
const menuTitle = computed(() => (menu.value?.type === 'line' && work.value ? `Line ${lineLabel(work.value, menu.value.line)}` : 'Speech'))
// ---- Notes: shown in Read mode only, never while drilling ---------------------------------
const notes = useNotes(work)
const noteCounts = computed(() => new Map([...notes.byLine.value].map(([l, list]) => [l, list.length])))
const noteOpen = ref(false)
const noteList = shallowRef<import('~/storage/db').NoteRow[]>([])
const noteAdding = shallowRef<{ from: number, to: number }>()
function openNotesOn(line: number) {
  noteList.value = notes.byLine.value.get(line) ?? []
  noteAdding.value = undefined
  noteOpen.value = true
}
function startNote(from: number, to: number) {
  noteList.value = notes.byLine.value.get(work.value!.lineAt(from)) ?? []
  noteAdding.value = { from, to }
  noteOpen.value = true
}
async function onNoteSave(id: string, text: string) {
  await notes.save(id, text)
  noteList.value = noteList.value.map(n => (n.id === id ? { ...n, text, updated: new Date().toISOString() } : n)).filter(n => n.text.trim())
}
async function onNoteRemove(id: string) {
  await notes.remove(id)
  noteList.value = noteList.value.filter(n => n.id !== id)
}

const menuItems = computed(() => {
  const t = menu.value
  if (!t) return []
  const w = work.value!
  const say = () => {
    closeMenu()
    const [a, b] = t.type === 'line' ? [w.file.lines[t.line]![3], w.file.lines[t.line]![4]] : [w.file.speeches[t.speech]![1], w.file.speeches[t.speech]![2]]
    sayIt.play(chunks(w, a, b, sayIt.respell), { clips: clipFor.value })
  }
  const [na, nb] = t.type === 'line' ? [w.file.lines[t.line]![3], w.file.lines[t.line]![4]] : [w.file.speeches[t.speech]![1], w.file.speeches[t.speech]![2]]
  const note = { label: `Add a note to this ${t.type}`, action: () => { closeMenu(); startNote(na, nb) } }
  return t.type === 'line'
    ? [{ label: 'Say this line', action: say }, { label: 'Start a beat here', action: () => beatHere(t) }, note]
    : [{ label: 'Say this speech', action: say }, note]
})

const sceneLink = computed(() => {
  const w = work.value
  const r = range.value
  if (!w || !r) return base.value
  const l = w.file.lines[w.lineAt(r[0])]
  const s = w.file.sections.find(x => x[3] <= r[0] && r[0] <= x[4])
  return s && l ? `${base.value}/${sectionSlug(s[0])}#${l[0].slice(l[0].lastIndexOf('.') + 1)}` : base.value
})
const span = computed(() => (work.value && range.value ? passageSpan(work.value, range.value[0], range.value[1]) : ''))

const confirmDelete = ref(false)
async function remove() {
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  await deletePassage(useDb(), passage.value!.id)
  await navigateTo(sceneLink.value)
}

const { textScale, lineSpacing } = useReaderSettings()
const styleVars = computed(() => ({ '--text-scale': String(textScale.value), '--line-spacing': String(lineSpacing.value) }))
const modeLabel = computed(() => modes.find(m => m.id === modeId.value)?.label ?? '')
</script>

<template>
  <div class="app" :style="styleVars">
    <TopBar class="desk-only" :location="meta && passage ? `${meta.libraryTitle} / ${meta.title} / ${span}` : notFound ? 'Not found' : ''" />

    <header class="phonebar phone-only">
      <div class="ptitle">
        <div class="label">{{ modeLabel }} · {{ meta?.title }} {{ span }}</div>
        <div class="pname">{{ passage?.title ?? 'utenat' }}</div>
      </div>
      <ThemeButton />
    </header>

    <main v-if="notFound" class="missing">
      <h1 class="label">Not found</h1>
      <p>This passage is not saved in this browser. <NuxtLink :to="base">Back to {{ meta?.title ?? 'the library' }}</NuxtLink>.</p>
    </main>

    <div v-else class="cols">
      <aside class="rail desk-only" aria-label="Passage and practice">
        <div>
          <div class="label">Passage</div>
          <div class="ptitle-big">{{ passage?.title }}</div>
          <div class="mono">{{ span }}</div>
          <NuxtLink :to="sceneLink" class="back">← Back to the text</NuxtLink>
        </div>
        <nav aria-label="Practice">
          <div class="label">Practice</div>
          <div class="modes">
            <NuxtLink v-for="m in modes" :key="m.id" :to="modeHref(m.id)" class="mode" :aria-current="m.id === modeId ? 'page' : undefined">{{ m.label }}</NuxtLink>
          </div>
        </nav>
        <div v-if="modeId === 'hide'" role="group" aria-label="Hide level">
          <div class="label">Hide level</div>
          <div class="levels">
            <button v-for="l in [1, 2, 3] as const" :key="l" type="button" class="mode" :aria-pressed="level === l" @click="level = l">{{ l }}</button>
          </div>
          <p class="mono hint">{{ level === 1 ? 'Every third word blank' : level === 2 ? 'First letters only' : 'Nothing at all' }}</p>
        </div>
        <div v-if="beatRanges.length">
          <label class="label" for="scope">Drill</label>
          <select id="scope" class="select" :value="beatId" @change="setScope(($event.target as HTMLSelectElement).value)">
            <option value="">The whole passage</option>
            <option v-for="b in beatRanges" :key="b.beat.id" :value="b.beat.id">{{ b.beat.name }}</option>
          </select>
        </div>
        <div class="danger">
          <button type="button" class="link" @click="remove">{{ confirmDelete ? 'Press again to delete this passage' : 'Delete this passage' }}</button>
        </div>
      </aside>

      <main class="text" :aria-busy="!work">
        <h1 class="sr-only">{{ passage?.title }}: {{ modeLabel }}</h1>
        <p v-if="sourceChanged" class="note">The text has been changed since this passage was saved. Check that it still starts and ends where you meant.</p>
        <p v-if="!work" class="mono">Loading…</p>
        <p v-else-if="comparing && compareHidden" class="covered">The text is hidden. Say it from memory.</p>
        <SceneText v-else-if="!drillMode" :rows="rows" :speaking="comparing ? compareNow : recordingMode ? recordingNow : sayIt.speakingLines.value" :trouble="trouble" :notes="noteCounts" @menu="openMenu" @note="openNotesOn" />
        <template v-else-if="state">
          <p v-if="nothingDue" class="note">{{ nothingDue }}</p>
          <DrillText :work="work" :rows="rows" :state="state" :mode="drillMode" :level="level" :item-of="itemOf" :trouble="trouble" />
        </template>
        <NoteDialog v-if="work && !drillMode" v-model:open="noteOpen" :work="work" :notes="noteList" :adding="noteAdding" @add="(a, b, t) => notes.add(a, b, t)" @save="onNoteSave" @remove="onNoteRemove" />
        <div class="sr-only" aria-live="polite">{{ announce }}</div>
      </main>

      <!-- The panel: Say it and beats in Read; the drill's state and controls otherwise. -->
      <!-- Drawn from the start, before the passage loads, so the text column never changes width. -->
      <aside class="panel desk-only" :aria-label="drillMode ? 'Drill' : 'Say it and beats'">
        <template v-if="work">
        <RecordPanel v-if="recordingMode && work && passage" :work="work" :units="recordUnits" :passage-id="passage.id" :recordings="recordings" :who="hasOthers ? recordWho : undefined" @who="w => (recordWho = w)" @changed="reloadRecordings" @current="(l: number[]) => (recordLines = l)" />
        <ComparePanel v-else-if="comparing && work && passage && !phone" :work="work" :units="recordUnits" :title="passage.title" @hidden="h => (compareHidden = h)" @current="(l: number[]) => (compareLines = l)" />
        <ListenPanel v-else-if="listening && work && scope" :library="libraryId" :chunks="listenChunks" :clips="clipFor" @voice="voiceOpen = true" />
        <template v-else-if="!drillMode">
          <SayItPanel :library="libraryId" target="Plays this passage" @play="playPassage" @voice="voiceOpen = true" />
          <section class="beats" aria-labelledby="beats-label">
            <div id="beats-label" class="label">02 · Beats</div>
            <p v-if="!beatRanges.length" class="mono hint">Open a line’s menu and choose “Start a beat here” to divide the passage.</p>
            <div v-for="b in beatRanges" :key="b.beat.id" class="beat">
              <input class="beat-name" :value="b.beat.name" :aria-label="`Name of beat starting at line ${work.file.lines[work.lineAt(b.from)]?.[0]}`" @change="rename(b.beat, ($event.target as HTMLInputElement).value)" @keydown.enter="($event.target as HTMLInputElement).blur()">
              <span class="mono">{{ passageSpan(work, b.from, b.to) }}</span>
              <button type="button" class="link" :aria-label="`Remove beat ${b.beat.name}`" @click="removeBeat(b.beat)">Remove</button>
            </div>
          </section>
        </template>
        <DrillPanel v-else-if="state" :state="state" :position="position" :total="counted.length" :beat="drillMode === 'build' ? `Build · stage ${stage + 1} of ${stages.length}` : beatRanges.find(b => b.beat.id === beatId)?.beat.name" :summary="summary" :memorized="memorized" :next-stage="nextStageLabel" @line="line" @check="check" @next="next" @missed="missed" @again="begin" @next-stage="nextStage" />
        </template>
      </aside>
    </div>

    <!-- Phone: the drill controls in the lower third, then the mode bar -->
    <div v-if="work && !notFound" class="phone-only phone-bottom">
      <RecordPanel v-if="recordingMode && work && passage" phone :work="work" :units="recordUnits" :passage-id="passage.id" :recordings="recordings" :who="hasOthers ? recordWho : undefined" @who="w => (recordWho = w)" @changed="reloadRecordings" @current="(l: number[]) => (recordLines = l)" />
      <ComparePanel v-else-if="comparing && work && passage && phone" phone :work="work" :units="recordUnits" :title="passage.title" @hidden="h => (compareHidden = h)" @current="(l: number[]) => (compareLines = l)" />
      <ListenPanel v-else-if="listening && work && scope" phone :library="libraryId" :chunks="listenChunks" :clips="clipFor" @voice="voiceOpen = true" />
      <SayItStrip v-else-if="!drillMode" :library="libraryId" @play="playPassage" @voice="voiceOpen = true" />
      <DrillPanel v-else-if="state" phone :state="state" :position="position" :total="counted.length" :summary="summary" :memorized="memorized" :next-stage="nextStageLabel" @line="line" @check="check" @next="next" @missed="missed" @again="begin" @next-stage="nextStage" />
      <nav class="modebar" aria-label="Practice">
        <NuxtLink v-for="m in modes" :key="m.id" :to="modeHref(m.id)" :aria-current="m.id === modeId ? 'page' : undefined">{{ m.label }}</NuxtLink>
      </nav>
    </div>

    <UPopover v-model:open="menuOpen" :reference="menu?.el" :content="{ side: 'right', align: 'start', sideOffset: 8 }">
      <template #content>
        <div class="menu" role="menu" :aria-label="menuTitle">
          <div class="label menu-title">{{ menuTitle }}</div>
          <button v-for="item in menuItems" :key="item.label" type="button" role="menuitem" class="mi" @click="item.action()">{{ item.label }}</button>
        </div>
      </template>
    </UPopover>
    <UDrawer v-model:open="sheetOpen" :title="menuTitle" :description="'Actions for ' + menuTitle">
      <template #content>
        <div class="sheet" role="menu" :aria-label="menuTitle">
          <button v-for="item in menuItems" :key="item.label" type="button" role="menuitem" class="mi" @click="item.action()">{{ item.label }}</button>
        </div>
      </template>
    </UDrawer>
    <UModal v-if="!phone" v-model:open="voiceOpen" title="Voice" description="Choose the voice and speed for Say it.">
      <template #body><VoicePicker :library="libraryId" /></template>
    </UModal>
    <UDrawer v-else v-model:open="voiceOpen" title="Voice" description="Choose the voice and speed for Say it.">
      <template #content><div class="sheet"><VoicePicker :library="libraryId" /></div></template>
    </UDrawer>
  </div>
</template>

<style scoped>
.app { flex: 1 0 auto; display: flex; flex-direction: column; }
.cols { display: flex; flex-grow: 1; }
.rail { flex: 0 0 auto; width: var(--rail-w); padding: var(--s10) var(--s8); border-right: var(--rule-w) solid var(--ru); display: flex; flex-direction: column; gap: var(--s8); }
.text { flex: 1 1 auto; min-width: 0; padding: var(--s10); max-width: 64rem; }
.panel { flex: 0 0 var(--panel-w); align-self: flex-start; position: sticky; top: 0; min-height: 100vh; padding: var(--s10); background: var(--pn); border-left: var(--rule-w) solid var(--ru); margin-left: auto; display: flex; flex-direction: column; gap: 28px; }
.label { margin: 0; font-family: var(--mono); font-size: var(--fs-label); font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.mono { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.hint { margin: 8px 0 0; }
.ptitle-big { font-size: 28px; font-weight: 800; font-stretch: 85%; line-height: 1.1; margin: 8px 0 6px; }
.back { display: inline-flex; align-items: center; min-height: var(--target); color: var(--fg); font-size: 14px; }
.modes, .levels { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin-top: 10px; }
.levels { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.mode {
  min-height: var(--target); display: flex; align-items: center; justify-content: center;
  border: var(--rule-w) solid var(--ru); color: var(--fg); text-decoration: none; background: transparent; font: inherit; font-size: 14px; cursor: pointer;
}
.mode[aria-current="page"], .mode[aria-pressed="true"] { background: var(--ac); color: var(--ai); font-weight: 700; border-color: var(--ac-outline); outline: 1px solid var(--ac-outline); outline-offset: -1px; }
.select { margin-top: 10px; width: 100%; min-height: var(--target); background: var(--bg); color: var(--fg); border: var(--rule-w) solid var(--ol); padding: 0 var(--s3); font: inherit; font-size: 14px; }
.danger { margin-top: auto; }
.link { background: none; border: 0; padding: 0; color: var(--mu); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; font: inherit; font-size: 13px; min-height: var(--target); }
.link:hover { color: var(--fg); }
.note { border: var(--rule-w) solid var(--ol); padding: var(--s3) var(--s4); margin: 0 0 var(--s6); font-size: 15px; }

.covered { margin: 0; padding: var(--s8) 0; color: var(--mu); font-size: 20px; }
.missing { padding: var(--s10); }
.missing a { color: var(--fg); }
.beats { border-top: var(--rule-w) solid var(--ru); padding-top: var(--s6); }
.beat { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 8px; align-items: center; border-top: var(--rule-w) solid var(--ru); padding: 8px 0; }
.beat:first-of-type { margin-top: 10px; }
.beat-name { grid-column: 1 / -1; min-height: var(--target); background: var(--bg); color: var(--fg); border: var(--rule-w) solid var(--ol); padding: 0 var(--s3); font: inherit; font-size: 15px; }
.menu { min-width: 240px; padding: var(--s2) 0; background: var(--pn); border: var(--rule-w) solid var(--ol); }
.menu-title { padding: var(--s2) var(--s4); }
.mi { display: block; width: 100%; text-align: left; min-height: var(--target); padding: 0 var(--s4); background: none; border: 0; color: var(--fg); font: inherit; font-size: 15px; cursor: pointer; }
.mi:hover, .mi:focus-visible { background: var(--ac); color: var(--ai); outline: none; }
.sheet { padding: var(--s4) var(--s4) var(--s8); max-height: 85vh; overflow-y: auto; }
.sheet .mi { border-top: var(--rule-w) solid var(--ru); min-height: 56px; }

.phonebar { display: none; align-items: center; gap: var(--s3); padding: var(--s3) var(--s4); border-bottom: var(--rule-w) solid var(--ru); }
.ptitle { flex-grow: 1; min-width: 0; }
.pname { font-size: 18px; font-weight: 800; font-stretch: 90%; }
.phone-bottom { position: sticky; bottom: 0; background: var(--pn); }
.modebar { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border-top: var(--rule-w) solid var(--ru); }
.modebar a { min-height: 56px; display: flex; align-items: center; justify-content: center; color: var(--fg); text-decoration: none; font-size: 14px; border-left: var(--rule-w) solid var(--ru); }
.modebar a:first-child { border-left: 0; }
.modebar a[aria-current="page"] { background: var(--ac); color: var(--ai); font-weight: 700; outline: 1px solid var(--ac-outline); outline-offset: -1px; }

@media (max-width: 899px) {
  .desk-only { display: none !important; }
  .phonebar { display: flex; }
  .text { padding: var(--s2) var(--s4) var(--s8); }
}
@media (min-width: 900px) {
  .phone-only { display: none !important; }
}
</style>
