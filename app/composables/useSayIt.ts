import utenat from '~~/utenat.config'
import { respeller } from '../../core/speech.ts'
import type { Chunk } from '../../core/speech.ts'
import { speechEngine } from '~/speech/engine'
import type { VoiceInfo } from '~/speech/engine'
import { getSetting, setSetting } from '~/storage/repo'

const respell = respeller(utenat.voice)

// One player for the whole app: one voice speaks at a time.
const queue = shallowRef<Chunk[]>([])
const index = ref(-1)
const speaking = ref(false)
const problem = ref('')
// Every Say it problem goes into the debug log, when it is on.
watch(problem, v => v && debugLog('say', v, { voices: voices.value.length }))
const voices = shallowRef<VoiceInfo[]>([])
const rate = ref<number>(utenat.voice.rate.default)
const allowRemote = ref(false)
const allowRemoteMine = ref(false)
const chosen = ref<Record<string, string>>({})
const chosen2 = ref<Record<string, string>>({})
const alternate = ref<boolean>(utenat.voice.alternateSpeakers)
const sayOnSelect = ref<boolean>(utenat.voice.sayOnSelect)
/** Which of the two voices is reading, and the speaker it last read. */
let turn = 0
let lastSpeaker: number | undefined
/** My voice: your own clip for a chunk, when the passage has one (phase 2). */
let clipFor: ((c: Chunk) => Blob | undefined) | undefined
let audio: HTMLAudioElement | undefined
let audioUrl = ''
function stopAudio() {
  audio?.pause()
  audio = undefined
  if (audioUrl) URL.revokeObjectURL(audioUrl)
  audioUrl = ''
}
let started = false

const ONLINE = 'utenat-voices-online'
const ONLINE_MINE = 'utenat-voices-online-mine'

function load() {
  if (started || !import.meta.client) return
  started = true
  const e = speechEngine()
  const refresh = () => (voices.value = e.voices())
  refresh()
  e.onVoicesChanged(refresh)
  const db = useDb()
  getSetting(db, 'voiceRate', rate.value).then(v => (rate.value = v))
  // The consents to online voices are kept per browser, outside backups, so no file can
  // switch them on (security audit 2026-11-28, R1). Only the exact value "true" counts.
  allowRemote.value = localStorage.getItem(ONLINE) === 'true'
  allowRemoteMine.value = localStorage.getItem(ONLINE_MINE) === 'true'
  db.settings.bulkDelete(['allowRemoteVoices', 'allowRemoteVoicesMine']) // the old place: never read again
  getSetting<Record<string, string>>(db, 'voiceByLibrary', {}).then(v => (chosen.value = v))
  getSetting<Record<string, string>>(db, 'secondVoiceByLibrary', {}).then(v => (chosen2.value = v))
  getSetting(db, 'alternateVoices', alternate.value).then(v => (alternate.value = v))
  getSetting(db, 'sayOnSelect', sayOnSelect.value).then(v => (sayOnSelect.value = v))
}

/** Whether a voice may be used for this library: online voices need the opt-in, and a second one for your own texts. */
function permitted(v: VoiceInfo, library: string) {
  if (v.local) return true
  return allowRemote.value && (library !== 'mine' || allowRemoteMine.value)
}

/** Apple's joke voices (voice.jokeVoices): used only if chosen. */
const isJoke = (v: VoiceInfo) => utenat.voice.jokeVoices.some(n => v.name.toLowerCase().startsWith(n.toLowerCase()))

/** The voice for a library: the one chosen for it, else a device voice in its preferred language, else any device voice. */
function voiceFor(library: string): VoiceInfo | undefined {
  const all = voices.value
  const pick = all.find(v => v.id === chosen.value[library])
  if (pick && permitted(pick, library)) return pick
  const lang = utenat.voice.preferredLang[library] ?? 'en-GB'
  const local = all.filter(v => v.local && !isJoke(v))
  const same = local.filter(v => v.lang === lang)
  // A male voice by name first (voice.voicesByKind), so voice 2 can be female; then any.
  return preferred(same, kinds.male)
    ?? same[0]
    ?? local.find(v => v.lang.split('-')[0] === lang.split('-')[0])
    ?? local[0]
}

/**
 * The second voice, for alternating speakers: the one chosen, else another device voice
 * in the first voice's accent, else in its language. Undefined if there is none.
 */
/** The first device voice whose name starts with one of `names`, in their order. */
function preferred(list: VoiceInfo[], names: readonly string[]): VoiceInfo | undefined {
  for (const n of names) {
    const hit = list.find(v => v.name.toLowerCase().startsWith(n.toLowerCase()))
    if (hit) return hit
  }
  return undefined
}

const kinds = utenat.voice.voicesByKind
/** Whether a voice is one of the known male or female voices, or unknown. */
function kindOf(v: VoiceInfo): 'male' | 'female' | undefined {
  const n = v.name.toLowerCase()
  if (kinds.male.some(k => n.startsWith(k.toLowerCase()))) return 'male'
  if (kinds.female.some(k => n.startsWith(k.toLowerCase()))) return 'female'
  return undefined
}

/**
 * Voice 2, for the next speaker: the one chosen, else a device voice of the other kind than
 * voice 1 (male or female) in the same language, so the change of speaker is easy to hear,
 * then the same in the same language family, then any other device voice in that language.
 * Never the same voice as voice 1.
 */
function secondVoiceFor(library: string, first: VoiceInfo | undefined): VoiceInfo | undefined {
  if (!first) return undefined
  const all = voices.value.filter(v => v.id !== first.id)
  const pick = all.find(v => v.id === chosen2.value[library])
  if (pick && permitted(pick, library)) return pick
  const local = all.filter(v => v.local && !isJoke(v))
  const same = local.filter(v => v.lang === first.lang)
  const family = local.filter(v => v.lang.split('-')[0] === first.lang.split('-')[0])
  const other = kindOf(first) === 'female' ? kinds.male : kinds.female
  return preferred(same, other) ?? preferred(family, other) ?? same[0] ?? family[0]
}

/** "British English", from "en-GB". */
export function accentName(lang: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(lang) ?? lang
  }
  catch {
    return lang
  }
}

/** Say it: reads chunks aloud one at a time, and keeps the state the panel and the text show. */
export function useSayIt(library: Ref<string> | string = 'shakespeare') {
  load()
  const lib = computed(() => unref(library))
  const voice = computed(() => voiceFor(lib.value))
  const secondVoice = computed(() => secondVoiceFor(lib.value, voice.value))
  const current = computed(() => queue.value[index.value])
  const speakingLines = computed(() => new Set(speaking.value ? current.value?.lines ?? [] : []))

  function next() {
    const e = speechEngine()
    index.value++
    const c = queue.value[index.value]
    if (!c) return stop()
    // Your own recording of this line, when there is one: played instead of a voice.
    const clip = clipFor?.(c)
    if (clip) {
      stopAudio()
      audioUrl = URL.createObjectURL(clip)
      const a = new Audio(audioUrl)
      audio = a
      a.playbackRate = rate.value
      a.onended = () => {
        if (audio === a && speaking.value && queue.value[index.value] === c) next()
      }
      a.onerror = () => {
        problem.value = 'Your recording of this line could not be played.'
        stop()
      }
      ;(window as unknown as { __utenatSpoken?: { text: string, voiceId?: string, rate: number }[] }).__utenatSpoken?.push({ text: c.text, voiceId: 'recording', rate: rate.value })
      a.play().catch(() => {
        problem.value = 'Your recording of this line could not be played.'
        stop()
      })
      return
    }
    // Two voices take turns, switching when the speaker changes.
    if (lastSpeaker !== undefined && c.speaker !== lastSpeaker) turn = 1 - turn
    lastSpeaker = c.speaker
    const v = alternate.value && turn === 1 && secondVoice.value ? secondVoice.value : voice.value
    // Checked again for every chunk: a voice setting can change while reading.
    if (!v || !permitted(v, lib.value)) {
      problem.value = 'That voice is no longer allowed.'
      return stop()
    }
    e.speak(c.say, { voiceId: v.id, rate: rate.value }, {
      end: () => {
        if (speaking.value && queue.value[index.value] === c) next()
      },
      error: (err) => {
        problem.value = `The voice stopped (${err}).`
        stop()
      },
    })
  }

  /**
   * Starts reading. Call it from a click or key handler: iOS speaks only in answer to one.
   * `clips` gives your own recording of a chunk, played in place of the voice.
   */
  function play(chunks: Chunk[], opts: { clips?: (c: Chunk) => Blob | undefined } = {}) {
    const e = speechEngine()
    e.cancel()
    stopAudio()
    problem.value = ''
    clipFor = opts.clips
    // Every line recorded: no device voice is needed.
    if (clipFor && chunks.length && chunks.every(c => clipFor!(c))) {
      queue.value = chunks
      index.value = -1
      turn = 0
      lastSpeaker = undefined
      speaking.value = true
      next()
      return
    }
    if (!e.available) {
      problem.value = 'This browser cannot read aloud.'
      return
    }
    // Fail closed: speak only with a voice that is resolved and permitted. The browser's
    // own default is never used, since it can be an online voice (Chrome).
    if (!voices.value.length) voices.value = e.voices() // Chrome loads the list late
    const v = voice.value
    if (!v || !permitted(v, lib.value)) {
      problem.value = voices.value.length
        ? 'No voice on this device can be used. Allow online voices in the voice settings, or add a voice to the device.'
        : 'The voices are still loading. Try again in a moment.'
      return
    }
    if (!chunks.length) return
    queue.value = chunks
    index.value = -1
    turn = 0
    lastSpeaker = undefined
    speaking.value = true
    next()
  }

  function stop() {
    speechEngine().cancel()
    stopAudio()
    speaking.value = false
    index.value = -1
  }

  function choose(id: string) {
    // A plain object: IndexedDB cannot store Vue's reactive proxy, and the write would fail.
    const next: Record<string, string> = { ...chosen.value, [lib.value]: id }
    chosen.value = next
    setSetting(useDb(), 'voiceByLibrary', next)
  }
  function chooseSecond(id: string) {
    const next: Record<string, string> = { ...chosen2.value, [lib.value]: id }
    chosen2.value = next
    setSetting(useDb(), 'secondVoiceByLibrary', next)
  }
  function setAlternate(v: boolean) {
    alternate.value = v
    setSetting(useDb(), 'alternateVoices', v)
  }
  function setSayOnSelect(v: boolean) {
    sayOnSelect.value = v
    setSetting(useDb(), 'sayOnSelect', v)
  }
  function setRate(r: number) {
    const { min, max } = utenat.voice.rate
    rate.value = Math.round(Math.min(max, Math.max(min, r)) * 100) / 100
    setSetting(useDb(), 'voiceRate', rate.value)
  }
  function setAllowRemote(v: boolean, mine = false) {
    const on = v === true
    if (mine) allowRemoteMine.value = on
    else allowRemote.value = on
    const key = mine ? ONLINE_MINE : ONLINE
    if (on) localStorage.setItem(key, 'true')
    else localStorage.removeItem(key)
  }
  /** Says the preview sentence in a voice, to try it before choosing it. */
  function preview(v: VoiceInfo) {
    const e = speechEngine()
    stop()
    if (!permitted(v, lib.value)) return
    e.speak(respell(utenat.voice.previewText), { voiceId: v.id, rate: rate.value }, { end: () => {}, error: () => {} })
  }

  return {
    voices: readonly(voices),
    voice,
    secondVoice,
    alternate: readonly(alternate),
    sayOnSelect: readonly(sayOnSelect),
    rate: readonly(rate),
    allowRemote: readonly(allowRemote),
    allowRemoteMine: readonly(allowRemoteMine),
    speaking: readonly(speaking),
    index: readonly(index),
    queue: readonly(queue) as Readonly<Ref<readonly Chunk[]>>,
    speakingLines,
    problem: readonly(problem),
    /**
     * The voices a scene may be cast with: the two chosen, then every other device voice in
     * the language, the known ones first. Never an online voice but one chosen and allowed.
     */
    castable(): string[] {
      if (!voices.value.length) voices.value = speechEngine().voices()
      const first = voice.value
      if (!first) return []
      const local = voices.value.filter(v => v.local && !isJoke(v) && v.lang.split('-')[0] === first.lang.split('-')[0])
      const rank = (v: VoiceInfo) => (v.lang === first.lang ? 0 : 2) + (kindOf(v) ? 0 : 1)
      const rest = [...local].sort((a, b) => rank(a) - rank(b))
      return [...new Set([first, secondVoice.value, ...rest].flatMap(v => (v && permitted(v, lib.value) ? [v.id] : [])))]
    },
    /** Whether the voice with this id may speak now. */
    mayUse: (id: string) => voices.value.some(v => v.id === id && permitted(v, lib.value)),
    permitted: (v: VoiceInfo) => permitted(v, lib.value),
    respell,
    play,
    stop,
    choose,
    chooseSecond,
    setAlternate,
    setSayOnSelect,
    setRate,
    setAllowRemote,
    preview,
  }
}
