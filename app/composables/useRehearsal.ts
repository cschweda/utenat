import utenat from '~~/utenat.config'
import { castVoices, cueText, gapMs, rehearsalItems, steps, viewAt } from '../../core/rehearse.ts'
import type { CastVoice, Run } from '../../core/rehearse.ts'
import type { Work } from '../../core/work.ts'
import { speechEngine } from '~/speech/engine'
import { recordingsOfWork } from '~/storage/repo'

// How you like to rehearse: kept while the tab is open.
const run = ref<Run>('full')
/** Whether you press when you have said your line, or the scene goes on after a time. */
const advance = ref<'press' | 'time'>('press')
const aloud = ref(true)
const pace = ref<number>(utenat.rehearse.pace.default)

/** One rehearsal: the others' lines given, one after another, and a stop at each of yours. */
export function useRehearsal(library: Ref<string>, work: Ref<Work | undefined>, range: Ref<[number, number] | undefined>, part: Ref<string>) {
  const sayIt = useSayIt(library)
  const items = computed(() => (work.value && range.value ? rehearsalItems(work.value, range.value[0], range.value[1], part.value) : []))
  const list = computed(() => (work.value ? steps(work.value, items.value, run.value, utenat.rehearse.cueWords) : []))
  const at = ref(-1)
  const state = ref<'ready' | 'running' | 'paused' | 'over'>('ready')
  const revealed = ref(0)
  const prompts = ref(0)
  const problem = ref('')
  const step = computed(() => (state.value === 'ready' || state.value === 'over' ? undefined : list.value[at.value]))
  const view = computed(() => viewAt(items.value, state.value === 'ready' ? list.value[0] : step.value, state.value === 'ready' ? 0 : revealed.value))
  const mine = computed(() => list.value.filter(s => s.type === 'mine').length)
  const position = computed(() => list.value.slice(0, at.value + 1).filter(s => s.type === 'mine').length)

  // ---- Your recordings of the others' lines, from any passage of this work -----------------
  const clips = shallowRef(new Map<string, Blob>())
  watch(work, async (w) => {
    clips.value = new Map()
    if (w) clips.value = new Map((await recordingsOfWork(useDb(), w.file.work.id)).map(r => [r.from, r.audio]))
  }, { immediate: true })

  // ---- Who speaks in which voice ------------------------------------------------------------
  let cast = new Map<number, CastVoice>()
  function assign() {
    const who = [...new Set(list.value.flatMap(s => (s.type === 'cue' ? [s.speaker] : [])))]
    // Everyone in the scene is cast, so a voice is the same in a full and a cue-only run.
    const all = work.value && range.value ? [...new Set(steps(work.value, items.value, 'full', 1).flatMap(s => (s.type === 'cue' ? [s.speaker] : [])))] : who
    const voices = castVoices(sayIt.castable(), all.length)
    cast = new Map(all.flatMap((s, i) => (voices[i] ? [[s, voices[i]!] as const] : [])))
  }

  /** Bumped whenever what is being said is no longer wanted: a late end is then ignored. */
  let turn = 0
  /** How long the voices have been waited for, in milliseconds. */
  let waited = 0
  let audio: HTMLAudioElement | undefined
  let url = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  function quiet() {
    turn++
    clearTimeout(timer)
    speechEngine().cancel()
    audio?.pause()
    audio = undefined
    if (url) URL.revokeObjectURL(url)
    url = ''
  }
  function fail(message: string) {
    quiet()
    problem.value = message
    state.value = 'paused'
    debugLog('say', `Rehearse: ${message}`)
  }

  /** Gives the step at `at`: says a cue, or waits for you. */
  function give() {
    quiet()
    revealed.value = 0
    const w = work.value
    // Without a voice the cues are read: all of them up to your line are there at once.
    while (!aloud.value && list.value[at.value]?.type === 'cue') at.value++
    const s = list.value[at.value]
    if (!w || !s) {
      state.value = 'over'
      return
    }
    state.value = 'running'
    const mineNow = turn
    const go = () => {
      if (mineNow === turn && state.value === 'running') forward()
    }
    if (s.type === 'mine') return wait(s.words)
    const it = items.value[s.item]!
    // A recording is of the whole line, so it is played only where the whole line is given.
    const clip = s.start === undefined ? clips.value.get(w.tokens.id[it.from]!) : undefined
    if (clip) {
      url = URL.createObjectURL(clip)
      const a = new Audio(url)
      audio = a
      a.playbackRate = sayIt.rate.value
      a.onended = go
      const bad = () => mineNow === turn && fail('Your recording of this line could not be played.')
      a.onerror = bad
      window.__utenatSpoken?.push({ text: cueText(w, items.value, s), voiceId: 'recording', rate: sayIt.rate.value })
      a.play().catch(bad)
      return
    }
    // Chrome loads its list of voices late: a scene started at once waits for it a while.
    if (!cast.size) assign()
    if (!cast.size && !sayIt.voices.value.length && waited < utenat.rehearse.voicesMs) {
      waited += 100
      timer = setTimeout(() => {
        if (mineNow === turn && state.value === 'running') give()
      }, 100)
      return
    }
    const v = cast.get(s.speaker)
    // Checked again for every line: a voice setting can change during a scene.
    if (!v || !sayIt.mayUse(v.voiceId)) return fail('No voice on this device can be used for the other parts. Choose one in the voice settings, or turn off “Say the other parts aloud”.')
    speechEngine().speak(sayIt.respell(cueText(w, items.value, s)), { voiceId: v.voiceId, rate: sayIt.rate.value * v.rate, pitch: v.pitch }, {
      end: go,
      error: e => mineNow === turn && fail(`The voice stopped (${e}).`),
    })
  }
  /** Timed: the scene goes on by itself after as long as these words take. */
  function wait(words: number) {
    clearTimeout(timer)
    if (advance.value !== 'time') return
    const mineNow = turn
    timer = setTimeout(() => {
      if (mineNow === turn && state.value === 'running') forward()
    }, gapMs(words, utenat.rehearse, pace.value))
  }
  function forward() {
    at.value++
    give()
  }

  /** Starts from the beginning. Call it from a click or key: iOS speaks only in answer to one. */
  function start() {
    if (!list.value.length) return
    sayIt.stop()
    problem.value = ''
    prompts.value = 0
    at.value = 0
    waited = 0
    assign()
    give()
  }
  function pause() {
    if (state.value !== 'running') return
    quiet()
    state.value = 'paused'
  }
  function resume() {
    if (state.value !== 'paused') return
    problem.value = ''
    waited = 0
    assign()
    give()
  }
  /** You have said your line; or the cue is enough, and you go on. */
  function done() {
    if (state.value === 'running') forward()
  }
  /** "Line!": the next words of your speech. A timed run then gives time for what is left. */
  function line() {
    const s = step.value
    if (s?.type !== 'mine' || state.value !== 'running' || revealed.value >= s.words) return ''
    const shown = s.items.flatMap(k => items.value[k]!.words).slice(revealed.value, revealed.value + utenat.drills.promptWords)
    revealed.value = Math.min(s.words, revealed.value + utenat.drills.promptWords)
    prompts.value++
    wait(s.words - revealed.value + shown.length)
    return shown.map(i => work.value!.tokens.text[i]).join(' ')
  }
  /** Back to the cue before your line; from a cue, to your line before that and its cue. */
  function back() {
    if (state.value !== 'running' && state.value !== 'paused' && state.value !== 'over') return
    let i = Math.min(at.value, list.value.length)
    if (list.value[i]?.type === 'mine' && list.value[i - 1]?.type === 'cue' && aloud.value) i--
    else {
      i--
      while (i > 0 && list.value[i]?.type !== 'mine') i--
      if (aloud.value && list.value[i - 1]?.type === 'cue') i--
    }
    at.value = Math.max(0, i)
    problem.value = ''
    waited = 0
    assign()
    give()
  }
  function reset() {
    quiet()
    state.value = 'ready'
    at.value = -1
    revealed.value = 0
    prompts.value = 0
    problem.value = ''
  }
  watch([items, run], reset)
  watch(aloud, () => state.value === 'running' && give())
  watch([advance, pace], () => {
    const s = step.value
    if (state.value === 'running' && s?.type === 'mine') wait(s.words - revealed.value)
  })
  // A page out of sight would go on without you.
  const hidden = () => document.hidden && pause()
  onMounted(() => document.addEventListener('visibilitychange', hidden))
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', hidden)
    quiet()
  })
  return { run, advance, aloud, pace, items, view, step, state, position, mine, prompts, problem: readonly(problem), recorded: computed(() => items.value.filter(i => !i.counted && work.value && clips.value.has(work.value.tokens.id[i.from]!)).length), start, pause, resume, done, line, back, reset }
}
