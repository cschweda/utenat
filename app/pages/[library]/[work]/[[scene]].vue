<script setup lang="ts">
import { missingSpace } from '../../../../core/text.ts'
import type { Gloss } from '~/composables/useGlosses'
import { judgeLines, summarizeMeter, summarySentence } from '../../../../core/meter.ts'
import utenat from '~~/utenat.config'
import { lineLabel, sectionIndex, sectionName, sectionNumeral, sectionRows, sectionShort, sectionSlug } from '../../../../core/layout.ts'
import { parts } from '../../../../core/rehearse.ts'
import type { Work } from '../../../../core/work.ts'
import { chunks } from '../../../../core/speech.ts'
import type { PassageSummary } from '~/composables/usePassages'
import { deleteText } from '~/storage/repo'
import type { MenuTarget } from '~/components/SceneText.vue'

const route = useRoute()
const libraryId = computed(() => String(route.params.library))
const workSlug = computed(() => String(route.params.work))
const workId = computed(() => `${libraryId.value}/${workSlug.value}`)
const { info: meta, missing } = useWorkInfo(libraryId, workSlug)
const base = computed(() => `/${libraryId.value}/${workSlug.value}`)

const work = shallowRef<Work>()
const failed = ref(false)

watch(workId, async (id) => {
  work.value = undefined
  failed.value = false
  try {
    work.value = await fetchWork(id)
  }
  catch {
    failed.value = true
  }
}, { immediate: true })

const sectionIdx = computed(() => {
  if (!work.value) return -1
  const slug = route.params.scene ? String(route.params.scene) : sectionSlug(work.value.file.sections[0]![0])
  return sectionIndex(work.value, slug)
})
const section = computed(() => (work.value && sectionIdx.value >= 0 ? work.value.file.sections[sectionIdx.value] : undefined))
const rows = computed(() => (work.value && sectionIdx.value >= 0 ? sectionRows(work.value, sectionIdx.value) : []))
const notFound = computed(() => failed.value || missing.value || (!!work.value && sectionIdx.value < 0))

const sceneName = computed(() => (work.value && section.value ? sectionName(work.value, sectionIdx.value) : ''))
/** Poems carry a title per section, shown above the text. Plays and your own texts do not. */
const poemTitle = computed(() => (work.value?.file.sectionTitles ? sceneName.value : ''))
/** "scene", "book", "poem", or "part" for your own text. */
/** A text of your own with scenes of its own. */
const mineScenes = computed(() => !!meta.value?.mine && (work.value?.file.sections.length ?? 0) > 1)
const noun = computed(() => (mineScenes.value ? 'scene' : meta.value?.sectionNoun ?? 'scene'))
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const railLabel = computed(() => {
  if (meta.value?.mine) return 'Your text'
  if (work.value?.file.sectionTitles) return cap(noun.value)
  return section.value && !/^\d+\.\d+$/.test(section.value[0]) ? 'Part' : 'Act · Scene'
})
const listLabel = computed(() => (mineScenes.value ? 'The scenes' : work.value?.file.sectionTitles ? (noun.value === 'book' ? 'The poem, by book' : 'The poems') : 'The play, by scene'))
// Your own text shows its initials in the numeral's place (docs/UI.md).
const initials = (t: string) => t.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')
const numeral = computed(() => meta.value?.mine ? initials(meta.value.title) : work.value && section.value ? sectionNumeral(work.value, sectionIdx.value) : '')
const neighbor = (d: -1 | 1) => {
  const s = work.value?.file.sections[sectionIdx.value + d]
  return s ? { label: sectionShort(work.value!, sectionIdx.value + d), to: `${base.value}/${sectionSlug(s[0])}` } : undefined
}
const prev = computed(() => neighbor(-1))
const next = computed(() => neighbor(1))

useHead(() => ({ title: meta.value ? `${meta.value.title}${section.value && !meta.value.mine ? ` ${work.value?.file.sectionTitles ? `· ${sceneName.value}` : section.value[0]}` : ''} · ${utenat.site.name}` : utenat.site.name }))

// Open a /…/1.7#64 link at line 64, once the scene is drawn.
const target = computed(() => decodeURIComponent(route.hash.replace(/^#/, '')))
watch([rows, target], async () => {
  if (!rows.value.length) return
  await nextTick()
  if (target.value) document.getElementById(target.value)?.scrollIntoView({ block: 'center' })
  else window.scrollTo({ top: 0 })
}, { flush: 'post' })

// ---- Text settings ----------------------------------------------------------------
const { textScale, lineSpacing } = useReaderSettings()
const styleVars = computed(() => ({ '--text-scale': String(textScale.value), '--line-spacing': String(lineSpacing.value) }))

const sceneRoot = ref<HTMLElement>()

// ---- Stress marks (phase 2) ---------------------------------------------------------------
const scansion = useScansion(work)
const { stressMarks } = useReaderSettings()
/** A stretch of a line as words with their marks, when marks are shown. */
const stressPieces = computed(() => {
  const w = work.value
  if (!w || !stressMarks.value || !scansion.byToken.value.size) return undefined
  const marks = scansion.byToken.value
  return (from: number, to: number) => {
    const out: { text: string, marks?: string }[] = []
    for (let i = from; i <= to; i++) {
      const m = marks.get(i)
      if (m) out.push({ text: w.tokens.text[i]!, marks: m })
      else if (out.length && !out[out.length - 1]!.marks) out[out.length - 1]!.text += w.tokens.text[i]!
      else out.push({ text: w.tokens.text[i]! })
    }
    return out
  }
})
const scanOpen = ref(false)
const scanLine = ref(-1)
const scanWords = computed(() => {
  const w = work.value
  return w && scanLine.value >= 0 ? (scansion.lineMarks(scanLine.value) ?? []).map(x => ({ text: w.tokens.text[x.token]!, marks: x.marks })) : []
})
function editStress(line: number) {
  scanLine.value = line
  scanOpen.value = true
}

// ---- The Yale Shakespeare's notes ---------------------------------------------------------
const yale = useGlosses(work)
const glossOpen = ref(false)
const glossList = shallowRef<Gloss[]>([])
/** A stretch of text as runs, split where a note begins or ends. */
const glossRuns = computed(() => {
  const w = work.value
  const by = yale.byToken.value
  if (!w || !by.size) return undefined
  return (from: number, to: number) => {
    const out: { from: number, to: number, text: string, gloss?: Gloss }[] = []
    for (let i = from; i <= to; i++) {
      const g = by.get(i)
      const last = out.at(-1)
      const space = i > from && missingSpace(w.tokens, i - 1, i) ? ' ' : ''
      if (last && last.gloss === g) {
        last.text += space + w.tokens.text[i]!
        last.to = i
      }
      else {
        if (last && space) last.text += space
        out.push({ from: i, to: i, text: w.tokens.text[i]!, ...(g ? { gloss: g } : {}) })
      }
    }
    return out
  }
})
function showGlosses(list: Gloss[]) {
  glossList.value = list
  glossOpen.value = true
}
function glossesIn(t: MenuTarget): Gloss[] {
  const w = work.value
  if (!w) return []
  const [from, to] = t.type === 'line' ? [w.file.lines[t.line]![3], w.file.lines[t.line]![4]] : [w.file.speeches[t.speech]![1], w.file.speeches[t.speech]![2]]
  return yale.glosses.value.filter(g => g.to >= from && g.from <= to).sort((a, b) => a.from - b.from)
}

// ---- Highlighting with a finger -------------------------------------------------------------
const touch = useTouchSelect(sceneRoot)
watch(() => route.fullPath, () => touch.leave())

// ---- Schmidt's Lexicon --------------------------------------------------------------------
const lexicon = useLexicon()
const lexOn = computed(() => lexicon.on && libraryId.value === 'shakespeare')
const lexOpen = ref(false)
const lexWords = shallowRef<string[]>([])
/** The words of a stretch of text, each once, in order. */
function lookUpWords(words: string[]) {
  lexWords.value = [...new Map(words.map(w => w.replace(/^[^\p{L}’]+|[^\p{L}’]+$/gu, '')).filter(Boolean).map(w => [w.toLowerCase(), w] as const)).values()]
  if (lexWords.value.length) lexOpen.value = true
}
function lexTarget(t: MenuTarget) {
  const w = work.value!
  const [from, to] = t.type === 'line' ? [w.file.lines[t.line]![3], w.file.lines[t.line]![4]] : [w.file.speeches[t.speech]![1], w.file.speeches[t.speech]![2]]
  const words: string[] = []
  for (let i = from; i <= to; i++) if (w.tokens.kind[i] === 'w' && !w.isStage(i)) words.push(w.tokens.text[i]!)
  lookUpWords(words)
}

// ---- Meter --------------------------------------------------------------------------------
const meterLines = shallowRef<number[]>([])
const meterOpen = ref(false)
const judge = (lines: readonly number[]) => (work.value ? judgeLines(work.value, lines, scansion.syllables) : [])
/** The whole section, for the rail. Texts with no marks (prose, the Bible, your own) have none. */
const sectionMeter = computed(() => {
  const w = work.value
  const s = section.value
  if (!w || !s || !scansion.byToken.value.size) return undefined
  const lines = w.file.lines.flatMap((l, i) => (l[3] >= s[3] && l[4] <= s[4] ? [i] : []))
  const judged = judge(lines)
  return judged.length ? { lines, text: summarySentence(summarizeMeter(judged.map(j => j.meter))) } : undefined
})
function openMeter(lines: number[]) {
  meterLines.value = lines
  meterOpen.value = true
}
function meterTarget(t: MenuTarget) {
  const w = work.value!
  const [from, to] = t.type === 'line' ? [w.file.lines[t.line]![3], w.file.lines[t.line]![4]] : [w.file.speeches[t.speech]![1], w.file.speeches[t.speech]![2]]
  openMeter(w.file.lines.flatMap((l, i) => (l[3] >= from && l[4] <= to ? [i] : [])))
}
const hasMeter = (t: MenuTarget | undefined) => {
  if (!t || !work.value) return false
  if (t.type === 'line') return scansion.hasMarks(t.line)
  const [, a, b] = work.value.file.speeches[t.speech]!
  return work.value.file.lines.some((l, i) => l[3] >= a && l[4] <= b && scansion.hasMarks(i))
}
const judgedLines = computed(() => (meterOpen.value ? judge(meterLines.value) : []))

// ---- Notes ---------------------------------------------------------------------------------
const notes = useNotes(work)
const noteCounts = computed(() => new Map([...notes.byLine.value].map(([l, list]) => [l, list.length])))
const noteOpen = ref(false)
const noteList = shallowRef<import('~/storage/db').NoteRow[]>([])
const noteAdding = shallowRef<{ from: number, to: number }>()
/** Opens the notes on a line (from its mark or the rail). */
function openNotesOn(line: number) {
  noteList.value = notes.byLine.value.get(line) ?? []
  noteAdding.value = undefined
  noteOpen.value = true
}
/** Opens a new note on tokens from..to, with any notes already starting on its first line. */
function startNote(from: number, to: number) {
  noteList.value = notes.byLine.value.get(work.value!.lineAt(from)) ?? []
  noteAdding.value = { from, to }
  noteOpen.value = true
}
function noteFromParts(parts: { line: number, text: string }[]) {
  const w = work.value
  if (!w || !parts.length) return
  startNote(w.file.lines[parts[0]!.line]![3], w.file.lines[parts[parts.length - 1]!.line]![4])
}
function noteTarget(t: MenuTarget) {
  const w = work.value!
  const [from, to] = t.type === 'line' ? [w.file.lines[t.line]![3], w.file.lines[t.line]![4]] : [w.file.speeches[t.speech]![1], w.file.speeches[t.speech]![2]]
  startNote(from, to)
}
async function onNoteSave(id: string, text: string) {
  await notes.save(id, text)
  noteList.value = noteList.value.map(n => (n.id === id ? { ...n, text, updated: new Date().toISOString() } : n)).filter(n => n.text.trim())
}
async function onNoteRemove(id: string) {
  await notes.remove(id)
  noteList.value = noteList.value.filter(n => n.id !== id)
}
/** The rail's list: each note with its line, in reading order. */
const noteItems = computed(() => {
  const w = work.value
  if (!w) return []
  return notes.notes.value.map(n => ({ n, line: notes.lineOf(n) })).filter(x => x.line >= 0)
    .sort((a, b) => a.line - b.line)
    .map(({ n, line }) => ({ id: n.id, line, label: lineLabel(w, line), text: n.text.length > 80 ? `${n.text.slice(0, 80)}…` : n.text }))
})

// ---- Modern meaning ----------------------------------------------------------------------
const meaningOn = useMeaning().on
const meaningParts = shallowRef<{ line: number, text: string }[]>([])
const meaningOpen = ref(false)
function openMeaning(parts: { line: number, text: string }[]) {
  meaningParts.value = parts
  meaningOpen.value = true
}
/** Modern meaning of a line or a whole speech, from its menu: the keyboard and screen-reader way in. */
function meaningTarget(t: MenuTarget) {
  const w = work.value!
  const [from, to] = t.type === 'line' ? [w.file.lines[t.line]![3], w.file.lines[t.line]![4]] : [w.file.speeches[t.speech]![1], w.file.speeches[t.speech]![2]]
  const parts: { line: number, text: string }[] = []
  w.file.lines.forEach((l, i) => {
    if (l[3] >= from && l[4] <= to) parts.push({ line: i, text: w.text(l[3], l[4]) })
  })
  openMeaning(parts)
}

// ---- Passages and trouble spots ---------------------------------------------------------
const passages = ref<PassageSummary[]>([])
const trouble = shallowRef<Map<number, number>>(new Map())
const learnProblem = ref('')
watch(work, async (w) => {
  passages.value = []
  trouble.value = new Map()
  if (!w) return
  const [p, t] = await Promise.all([passageSummaries(w), troubleByLine(w)])
  passages.value = p
  trouble.value = t
}, { immediate: true })

async function learn(from: number, to: number) {
  const w = work.value
  if (!w) return
  const row = await learnRange(w, from, to)
  await navigateTo(`${base.value}/learn/${row.id}`)
}
/** Learn this, from the panel or the strip: the selected lines. */
function learnSelection() {
  const w = work.value
  const sel = selectedLines()
  if (!w || !sel) {
    learnProblem.value = 'Select the lines you want to learn, or open a line’s menu.'
    return
  }
  learnProblem.value = ''
  learn(w.file.lines[sel[0]]![3], w.file.lines[sel[1]]![4])
}

// ---- Your own text: delete it, with everything learned from it ---------------------------
const confirmDelete = ref(false)
async function removeText() {
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  await deleteText(useDb(), workSlug.value)
  forgetWork(workId.value)
  await navigateTo('/')
}

// ---- Rehearse ---------------------------------------------------------------------------
/** Where this section is rehearsed, if anyone in it has a name. */
const rehearse = computed(() => (work.value && section.value && parts(work.value, section.value[3], section.value[4]).length ? `${base.value}/rehearse/${sectionSlug(section.value[0])}` : ''))

// ---- Saving your own text as a file --------------------------------------------------
const textFiles = useTextExport()

// ---- Say it -------------------------------------------------------------------------
const sayIt = useSayIt(libraryId)
const voiceOpen = ref(false)

/** The lines of the reader's selection, if it lies in the scene text; else undefined. */
const hasSelection = ref(false)
function selectedLines(): [number, number] | undefined {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || !sel.rangeCount) return undefined
  const lineOf = (n: Node | null) => (n instanceof Element ? n : n?.parentElement)?.closest<HTMLElement>('[data-line]')
  const a = lineOf(sel.anchorNode)
  const b = lineOf(sel.focusNode)
  if (!a || !b) return undefined
  const x = Number(a.dataset.line)
  const y = Number(b.dataset.line)
  return [Math.min(x, y), Math.max(x, y)]
}
onMounted(() => {
  const update = () => (hasSelection.value = !!selectedLines())
  document.addEventListener('selectionchange', update)
  onBeforeUnmount(() => document.removeEventListener('selectionchange', update))
})
onBeforeUnmount(() => sayIt.stop())
watch(() => route.fullPath, () => sayIt.stop())

/** Play: the selection if there is one, otherwise the whole scene. */
function playScene() {
  const w = work.value
  const s = section.value
  if (!w || !s) return
  const sel = selectedLines()
  const [from, to] = sel ? [w.file.lines[sel[0]]![3], w.file.lines[sel[1]]![4]] : [s[3], s[4]]
  sayIt.play(chunks(w, from, to, sayIt.respell))
}
function learnTarget(t: MenuTarget) {
  const w = work.value!
  const [from, to] = t.type === 'line' ? [w.file.lines[t.line]![3], w.file.lines[t.line]![4]] : [w.file.speeches[t.speech]![1], w.file.speeches[t.speech]![2]]
  learn(from, to)
}
function sayTarget(t: MenuTarget) {
  const w = work.value!
  const [from, to] = t.type === 'line' ? [w.file.lines[t.line]![3], w.file.lines[t.line]![4]] : [w.file.speeches[t.speech]![1], w.file.speeches[t.speech]![2]]
  sayIt.play(chunks(w, from, to, sayIt.respell))
}

// ---- The line and speech menu: a popover on desktop, a sheet on the phone ------------
const phone = useIsPhone()
const menu = ref<MenuTarget>()
const menuOpen = ref(false)
const sheetOpen = ref(false)
const scenesOpen = ref(false)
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
const reference = computed(() => (menu.value ? menu.value.el : undefined))

const toast = useToast()
const menuTitle = computed(() => {
  const t = menu.value
  const w = work.value
  if (!t || !w) return ''
  if (t.type === 'line') return `Line ${lineLabel(w, t.line)}`
  return `${w.file.speakers[w.file.speeches[t.speech]![0]]![1] || 'Speech'}, speech`
})
function textFor(t: MenuTarget): string {
  const w = work.value!
  if (t.type === 'line') {
    const l = w.file.lines[t.line]!
    return w.text(l[3], l[4])
  }
  const [, from, to] = w.file.speeches[t.speech]!
  return w.file.lines.filter(l => l[3] >= from && l[4] <= to).map(l => w.text(l[3], l[4])).join('\n')
}
function linkFor(t: MenuTarget): string {
  const w = work.value!
  const at = t.type === 'line' ? w.file.lines[t.line]! : w.file.lines.find(l => l[3] >= w.file.speeches[t.speech]![1])!
  const anchor = at[0].slice(at[0].lastIndexOf('.') + 1)
  return `${location.origin}${base.value}/${sectionSlug(section.value![0])}#${anchor}`
}
async function copy(what: 'text' | 'link') {
  const t = menu.value
  if (!t) return
  closeMenu()
  try {
    await navigator.clipboard.writeText(what === 'text' ? textFor(t) : linkFor(t))
    toast.add({ title: what === 'text' ? 'Text copied' : 'Link copied', duration: 2500 })
  }
  catch {
    toast.add({ title: 'Could not copy', description: 'This browser did not allow it.', duration: 4000 })
  }
}
const menuItems = computed(() => {
  const what = menu.value?.type === 'speech' ? 'speech' : 'line'
  return [
    { label: `Say this ${what}`, action: () => { const t = menu.value; closeMenu(); if (t) sayTarget(t) } },
    { label: `Learn this ${what}`, action: () => { const t = menu.value; closeMenu(); if (t) learnTarget(t) } },
    ...(meaningOn.value ? [{ label: `${utenat.meaning.label} of this ${what}`, action: () => { const t = menu.value; closeMenu(); if (t) meaningTarget(t) } }] : []),
    { label: `Add a note to this ${what}`, action: () => { const t = menu.value; closeMenu(); if (t) noteTarget(t) } },
    ...(menu.value && glossesIn(menu.value).length ? [{ label: `Notes on this ${what}`, action: () => { const t = menu.value; closeMenu(); if (t) showGlosses(glossesIn(t)) } }] : []),
    ...(lexOn.value && menu.value?.type === 'line' ? [{ label: 'Look up a word', action: () => { const t = menu.value; closeMenu(); if (t) lexTarget(t) } }] : []),
    ...(hasMeter(menu.value ?? undefined) ? [{ label: `Meter of this ${what}`, action: () => { const t = menu.value; closeMenu(); if (t) meterTarget(t) } }] : []),
    ...(menu.value?.type === 'line' && scansion.hasMarks(menu.value.line) ? [{ label: 'Edit stress marks', action: () => { const t = menu.value; closeMenu(); if (t?.type === 'line') editStress(t.line) } }] : []),
    { label: `Copy this ${what}`, action: () => copy('text') },
    { label: `Copy a link to this ${what}`, action: () => copy('link') },
  ]
})
</script>

<template>
  <div class="app" :style="styleVars">
    <!-- Desktop top bar -->
    <TopBar class="desk-only" :location="meta ? `${meta.libraryTitle} / ${meta.title}${section && !meta.mine ? ` / ${poemTitle || section[0]}` : ''}` : notFound ? 'Not found' : ''" />

    <!-- Phone top bar: the scene numeral opens the scene sheet -->
    <header class="phonebar phone-only">
      <button v-if="section" type="button" class="pnum" @click="scenesOpen = true">{{ numeral }}<span class="sr-only">, {{ sceneName }}. Choose a {{ noun }}</span></button>
      <div class="ptitle">
        <NuxtLink to="/" class="pplay">{{ meta?.title ?? 'utenat' }}</NuxtLink>
        <div class="mono">{{ sceneName }}</div>
      </div>
      <ThemeButton />
    </header>

    <main v-if="notFound" class="missing">
      <h1 class="label">Not found</h1>
      <p>There is nothing at this address. <NuxtLink to="/">Back to the library</NuxtLink>.</p>
    </main>

    <div v-else class="cols">
      <aside class="rail desk-only" aria-label="Scene and settings">
        <div>
          <div class="kind">{{ railLabel }}</div>
          <div class="numeral" aria-hidden="true">{{ numeral }}</div>
        </div>
        <div v-if="work && meta?.mine">
          <div class="label">{{ meta.author || 'Your text' }}</div>
          <p class="mono">{{ work.file.lines.length }} lines</p>
        </div>
        <div v-if="work && (!meta?.mine || mineScenes)">
          <div class="label">{{ listLabel }}</div>
          <SectionList v-if="work.file.sectionTitles" :work="work" :current="sectionIdx" :base="base" />
          <SceneGrid v-else :sections="work.file.sections" :current="sectionIdx" :base="base" />
        </div>
        <NuxtLink v-if="rehearse" :to="rehearse" class="rehearse">Rehearse {{ meta?.mine && !mineScenes ? 'this' : `this ${noun}` }} →</NuxtLink>
        <div v-if="sectionMeter">
          <div class="label">Meter</div>
          <p class="meter-sum">{{ sectionMeter.text }}</p>
          <button type="button" class="meter-btn" @click="openMeter(sectionMeter.lines)">Line by line</button>
        </div>
        <div v-if="work">
          <div class="label">Your passages</div>
          <PassageList :passages="passages" :base="base" />
        </div>
        <div v-if="work && noteItems.length">
          <div class="label">Your notes</div>
          <NoteList :items="noteItems" @open="openNotesOn" />
        </div>
        <div v-if="work && !meta?.mine">
          <div class="label">Famous passages</div>
          <FamousPassages :work="work" :base="base" :slug="workSlug" :library="libraryId" />
        </div>
        <div v-if="meta?.mine" class="danger">
          <NuxtLink class="link edit" :to="`/mine/edit/${workSlug}`">Edit this text</NuxtLink>
          <button type="button" class="link" @click="textFiles.one(workSlug)">Save as a file</button>
          <p class="mono saved-as" role="status">{{ textFiles.said.value }}</p>
          <button type="button" class="link" @click="removeText">{{ confirmDelete ? 'Press again to delete this text and everything learned from it' : 'Delete this text' }}</button>
        </div>
        <div>
          <div class="label">Text</div>
          <TextSettings />
        </div>
      </aside>

      <main class="text" :aria-busy="!work">
        <h1 :class="poemTitle ? 'poem-title' : 'sr-only'"><span class="sr-only">{{ meta?.title }}, </span>{{ sceneName }}</h1>
        <p v-if="!work" class="mono loading">Loading {{ meta?.title }}…</p>
        <div v-else ref="sceneRoot">
          <SceneText :rows="rows" :target="target" :speaking="sayIt.speakingLines.value" :trouble="trouble" :notes="noteCounts" :pieces="stressPieces" :runs="glossRuns" @gloss="g => showGlosses([g])" @menu="openMenu" @note="openNotesOn" />
        <ScansionDialog v-if="work && scanLine >= 0" v-model:open="scanOpen" :words="scanWords" :suggested="scansion.suggestedFor(scanLine)" :edited="scansion.isEdited(scanLine)" :label="`line ${lineLabel(work, scanLine)}`" @save="(m) => scansion.save(scanLine, m)" @reset="scansion.reset(scanLine)" />
        </div>
        <SelectionBar :root="sceneRoot" :work="work" :library="libraryId" @learn="learnSelection" @meaning="openMeaning" @note="noteFromParts" :meter="!!sectionMeter" :lexicon="lexOn" @meter="openMeter" @look="t => lookUpWords(t.split(/\s+|—/))" />
        <LexiconDialog v-if="lexOn" v-model:open="lexOpen" :words="lexWords" />
        <GlossDialog v-if="work && yale.source.value" v-model:open="glossOpen" :work="work" :glosses="glossList" :source="yale.source.value" />
        <MeterDialog v-if="work" v-model:open="meterOpen" :work="work" :judged="judgedLines" :syllables="scansion.lineMarks" />
        <NoteDialog v-if="work" v-model:open="noteOpen" :work="work" :notes="noteList" :adding="noteAdding" @add="(a, b, t) => notes.add(a, b, t)" @save="onNoteSave" @remove="onNoteRemove" />
        <MeaningDialog v-if="work && meaningParts.length" v-model:open="meaningOpen" :work="work" :parts="meaningParts" :section-name="sceneName" :library="libraryId" />

        <nav v-if="work" class="pager" :aria-label="`${cap(noun)}s before and after`">
          <NuxtLink v-if="prev" :to="prev.to" class="pg">← {{ prev.label }}</NuxtLink>
          <span v-else />
          <NuxtLink v-if="next" :to="next.to" class="pg">{{ next.label }} →</NuxtLink>
        </nav>
        <p v-if="work && meta?.credit" class="credit">{{ meta.credit }} <a :href="meta.licenseUrl">{{ meta.license }}</a>.</p>
        <p v-if="work && yale.source.value" class="credit">Notes: <cite>{{ yale.source.value.title }}</cite>, edited by {{ yale.source.value.editor }} ({{ yale.source.value.year }}), as transcribed at <a :href="yale.source.value.url">Wikisource</a>, <a :href="yale.source.value.licenseUrl">{{ yale.source.value.license }}</a>.<template v-if="yale.source.value.usOnly"> The notes are in the public domain in the United States; they may still be under copyright in other countries, including the United Kingdom and the European Union.</template></p>
        <p v-if="work && meta?.mine" class="credit">Your text. It is kept only in this browser and your backup files.</p>
      </main>

      <!-- Drawn from the start, before the work loads, so the text column never changes width (no layout shift). -->
      <aside class="panel desk-only" aria-label="Say it">
        <SayItPanel :library="libraryId" :target="hasSelection ? 'Plays your selection' : `Plays this ${noun}`" @play="playScene" @voice="voiceOpen = true" />
        <div class="learn-wrap">
          <p v-if="learnProblem" class="learn-problem" role="alert">{{ learnProblem }}</p>
          <!-- A tablet: wide, but worked with a finger. -->
          <div class="coarse">
            <button type="button" class="hl" :aria-pressed="touch.on.value" @click="touch.toggle()">Highlight</button>
            <p role="status" class="hint">{{ touch.hint.value }}</p>
          </div>
          <button type="button" class="learn" @click="learnSelection">Learn this →</button>
        </div>
      </aside>
    </div>

    <SayItStrip v-if="work && !notFound" class="phone-only" :library="libraryId" :learn-problem="learnProblem" @play="playScene" @voice="voiceOpen = true" @learn="learnSelection" :highlighting="touch.on.value" :hint="touch.hint.value" @highlight="touch.toggle()" />

    <UModal v-if="!phone" v-model:open="voiceOpen" title="Voice" description="Choose the voice and speed for Say it.">
      <template #body>
        <VoicePicker :library="libraryId" />
      </template>
    </UModal>
    <UDrawer v-else v-model:open="voiceOpen" title="Voice" description="Choose the voice and speed for Say it.">
      <template #content>
        <div class="sheet">
          <div class="label sheet-head">Voice</div>
          <VoicePicker :library="libraryId" />
        </div>
      </template>
    </UDrawer>

    <!-- Desktop: one menu for the whole scene, anchored to the line number or speaker activated -->
    <UPopover v-model:open="menuOpen" :reference="reference" :content="{ side: 'right', align: 'start', sideOffset: 8 }">
      <template #content>
        <div class="menu" role="menu" :aria-label="menuTitle">
          <div class="label menu-title">{{ menuTitle }}</div>
          <button v-for="item in menuItems" :key="item.label" type="button" role="menuitem" class="mi" @click="item.action()">{{ item.label }}</button>
        </div>
      </template>
    </UPopover>

    <!-- Phone: the same menu as a sheet from the bottom -->
    <UDrawer v-model:open="sheetOpen" :title="menuTitle" :description="'Actions for ' + menuTitle">
      <template #content>
        <div class="sheet" role="menu" :aria-label="menuTitle">
          <div class="label menu-title">{{ menuTitle }}</div>
          <button v-for="item in menuItems" :key="item.label" type="button" role="menuitem" class="mi" @click="item.action()">{{ item.label }}</button>
        </div>
      </template>
    </UDrawer>

    <!-- Phone: the scene grid and text settings, from the numeral -->
    <UDrawer v-model:open="scenesOpen" :title="`${cap(noun)}s`" :description="`Choose a ${noun}, or change the text size.`">
      <template #content>
        <div class="sheet">
          <template v-if="meta?.mine">
            <NuxtLink class="sheet-save" :to="`/mine/edit/${workSlug}`">Edit this text</NuxtLink>
            <button type="button" class="sheet-save" @click="textFiles.one(workSlug)">Save as a file</button>
            <p class="mono saved-as" role="status">{{ textFiles.said.value }}</p>
          </template>
          <template v-if="!meta?.mine || mineScenes">
            <div class="label">{{ listLabel }}</div>
            <SectionList v-if="work?.file.sectionTitles" :work="work" :current="sectionIdx" :base="base" @go="scenesOpen = false" />
            <SceneGrid v-else-if="work" :sections="work.file.sections" :current="sectionIdx" :base="base" @click="scenesOpen = false" />
          </template>
          <template v-if="work">
            <div class="label sheet-gap">Your passages</div>
            <PassageList :passages="passages" :base="base" @go="scenesOpen = false" />
            <template v-if="noteItems.length">
              <div class="label sheet-gap">Your notes</div>
              <NoteList :items="noteItems" @open="(l: number) => { scenesOpen = false; openNotesOn(l) }" />
            </template>
            <template v-if="!meta?.mine">
              <div class="label sheet-gap">Famous passages</div>
              <FamousPassages :work="work" :base="base" :slug="workSlug" :library="libraryId" @go="scenesOpen = false" />
            </template>
          </template>
          <NuxtLink v-if="rehearse" :to="rehearse" class="sheet-settings" @click="scenesOpen = false">Rehearse {{ meta?.mine && !mineScenes ? 'this' : `this ${noun}` }} →</NuxtLink>
          <div class="label sheet-gap">Text</div>
          <TextSettings />
          <div v-if="sectionMeter">
            <div class="label">Meter</div>
            <p class="meter-sum">{{ sectionMeter.text }}</p>
            <button type="button" class="meter-btn" @click="scenesOpen = false; openMeter(sectionMeter.lines)">Line by line</button>
          </div>
          <NuxtLink to="/settings" class="sheet-settings" @click="scenesOpen = false">Settings: Modern meaning, API keys →</NuxtLink>
        </div>
      </template>
    </UDrawer>
  </div>
</template>

<style scoped>
.app { flex: 1 0 auto; display: flex; flex-direction: column; }
.cols { display: flex; flex-grow: 1; }
/* A fixed width: the rail's lists fill in after the work loads, and must not push the text across. */
.rail { flex: 0 0 var(--rail-w); width: var(--rail-w); min-width: 0; padding: var(--s10) var(--s8); border-right: var(--rule-w) solid var(--ru); display: flex; flex-direction: column; gap: var(--s8); }
.sheet-settings { display: inline-flex; align-items: center; min-height: var(--target); margin-top: var(--s4); color: var(--fg); }
.rehearse { display: inline-flex; align-items: center; align-self: flex-start; min-height: var(--target); padding: 0 var(--s4); border: var(--rule-w) solid var(--fg); color: var(--fg); text-decoration: none; font-weight: 700; }
.edit { display: flex; align-items: center; }
.sheet-save { display: flex; align-items: center; min-height: var(--target); padding: 0; background: none; border: 0; color: var(--fg); text-decoration: underline; font: inherit; cursor: pointer; }
.saved-as { margin: 0; overflow-wrap: anywhere; }
/* A poem's title, above its first line. */
.poem-title { margin: 0 0 var(--s6); font-size: calc(30px * var(--text-scale)); font-weight: 800; letter-spacing: -.02em; line-height: 1.15; }
.text { flex: 1 1 auto; min-width: 0; padding: var(--s10); max-width: 64rem; }
/* The Say it panel stays in view while the text scrolls. */
.panel { flex: 0 0 var(--panel-w); align-self: flex-start; position: sticky; top: 0; min-height: 100vh; padding: var(--s10); background: var(--pn); border-left: var(--rule-w) solid var(--ru); margin-left: auto; }
.sheet-head { margin-bottom: var(--s4); }
.panel { display: flex; flex-direction: column; }
/* Learn this: the one primary action, full width, pinned to the bottom of the panel (docs/UI.md). */
.learn-wrap { margin-top: auto; padding-top: var(--s8); position: sticky; bottom: var(--s10); }
.learn {
  width: 100%; min-height: 56px; text-align: left; padding: 0 20px; cursor: pointer;
  background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); border-radius: var(--radius);
  font: inherit; font-size: 18px; font-weight: 800; font-stretch: 110%;
}
.learn-problem { margin: 0 0 var(--s3); font-size: 14px; }
.label { margin: 0; font-family: var(--mono); font-size: var(--fs-label); font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.mono { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
/* What the numeral counts ("Act · Scene", "Book", "Poem"): larger than the other rail labels, so it reads with the numeral. */
.coarse { display: none; flex-direction: column; gap: 8px; margin-bottom: var(--s3); }
@media (any-pointer: coarse) { .coarse { display: flex; } }
.hl { min-height: 48px; background: transparent; color: var(--fg); border: var(--rule-w) solid var(--fg); font: inherit; font-weight: 700; cursor: pointer; }
.hl[aria-pressed="true"] { background: var(--fg); color: var(--bg); }
.hint { margin: 0; font-size: 14px; font-weight: 600; }
.hint:empty { display: none; }
.meter-sum { margin: 8px 0 0; font-size: 15px; line-height: 1.4; }
.meter-btn { background: none; border: 0; padding: 0; color: var(--fg); text-decoration: underline; font: inherit; font-size: 14px; cursor: pointer; min-height: var(--target); }
.kind { font-size: 20px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--fg); line-height: 1.1; }
.numeral { font-size: var(--fs-numeral); line-height: .9; font-weight: 800; font-stretch: 80%; letter-spacing: -.04em; margin-top: var(--s2); }
.loading { padding: var(--s8) 0; }
.pager { display: flex; justify-content: space-between; margin-top: var(--s8); padding-top: var(--s4); border-top: var(--rule-w) solid var(--ru); }
.pg { font-family: var(--mono); font-size: 14px; color: var(--fg); text-decoration: none; min-height: var(--target); display: inline-flex; align-items: center; padding: 0 var(--s3); border: var(--rule-w) solid var(--ru); }
.pg:hover { border-color: var(--fg); }
.credit { font-size: 13px; color: var(--mu); margin: var(--s8) 0 0; max-width: 40rem; }
.credit a { color: var(--fg); }
.missing { padding: var(--s10); }
.danger { margin-top: auto; }
.link { background: none; border: 0; padding: 0; color: var(--mu); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; font: inherit; font-size: 13px; min-height: var(--target); text-align: left; }
.link:hover { color: var(--fg); }
.missing a { color: var(--fg); }

.menu { min-width: 240px; padding: var(--s2) 0; background: var(--pn); border: var(--rule-w) solid var(--ol); }
.menu-title { padding: var(--s2) var(--s4); }
.mi {
  display: block; width: 100%; text-align: left; min-height: var(--target); padding: 0 var(--s4);
  background: none; border: 0; color: var(--fg); font: inherit; font-size: 15px; cursor: pointer;
}
.mi:hover, .mi:focus-visible { background: var(--ac); color: var(--ai); outline: none; }
.sheet { padding: var(--s4) var(--s4) var(--s8); max-height: 85vh; overflow-y: auto; }
.sheet .mi { border-top: var(--rule-w) solid var(--ru); min-height: 56px; }
.sheet-gap { margin-top: var(--s6); }

.phonebar { display: none; align-items: center; gap: var(--s3); padding: var(--s3) var(--s4); border-bottom: var(--rule-w) solid var(--ru); }
.pnum { background: none; border: 0; padding: 0; color: var(--fg); cursor: pointer; font-size: 44px; line-height: .9; font-weight: 800; font-stretch: 80%; letter-spacing: -.04em; min-height: var(--target); }
.ptitle { flex-grow: 1; min-width: 0; }
.pplay { display: block; font-size: 14px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--fg); text-decoration: none; }

@media (max-width: 899px) {
  .desk-only { display: none !important; }
  .phonebar { display: flex; }
  .text { padding: var(--s2) var(--s4) var(--s8); }
}
@media (min-width: 900px) {
  .phone-only { display: none !important; }
}
</style>
