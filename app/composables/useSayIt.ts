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
const voices = shallowRef<VoiceInfo[]>([])
const rate = ref<number>(utenat.voice.rate.default)
const allowRemote = ref(false)
const allowRemoteMine = ref(false)
const chosen = ref<Record<string, string>>({})
let started = false

function load() {
  if (started || !import.meta.client) return
  started = true
  const e = speechEngine()
  const refresh = () => (voices.value = e.voices())
  refresh()
  e.onVoicesChanged(refresh)
  const db = useDb()
  getSetting(db, 'voiceRate', rate.value).then(v => (rate.value = v))
  getSetting(db, 'allowRemoteVoices', !utenat.voice.remoteVoicesOffByDefault).then(v => (allowRemote.value = v))
  getSetting(db, 'allowRemoteVoicesMine', false).then(v => (allowRemoteMine.value = v))
  getSetting<Record<string, string>>(db, 'voiceByLibrary', {}).then(v => (chosen.value = v))
}

/** Whether a voice may be used for this library: online voices need the opt-in, and a second one for your own texts. */
function permitted(v: VoiceInfo, library: string) {
  if (v.local) return true
  return allowRemote.value && (library !== 'mine' || allowRemoteMine.value)
}

/** The voice for a library: the one chosen for it, else a device voice in its preferred language, else any device voice. */
function voiceFor(library: string): VoiceInfo | undefined {
  const all = voices.value
  const pick = all.find(v => v.id === chosen.value[library])
  if (pick && permitted(pick, library)) return pick
  const lang = utenat.voice.preferredLang[library] ?? 'en-GB'
  const local = all.filter(v => v.local)
  return local.find(v => v.lang === lang)
    ?? local.find(v => v.lang.split('-')[0] === lang.split('-')[0])
    ?? local[0]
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
  const current = computed(() => queue.value[index.value])
  const speakingLines = computed(() => new Set(speaking.value ? current.value?.lines ?? [] : []))

  function next() {
    const e = speechEngine()
    index.value++
    const c = queue.value[index.value]
    if (!c) return stop()
    const v = voice.value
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

  /** Starts reading. Call it from a click or key handler: iOS speaks only in answer to one. */
  function play(chunks: Chunk[]) {
    const e = speechEngine()
    e.cancel()
    problem.value = ''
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
    speaking.value = true
    next()
  }

  function stop() {
    speechEngine().cancel()
    speaking.value = false
    index.value = -1
  }

  function choose(id: string) {
    // A plain object: IndexedDB cannot store Vue's reactive proxy, and the write would fail.
    const next: Record<string, string> = { ...chosen.value, [lib.value]: id }
    chosen.value = next
    setSetting(useDb(), 'voiceByLibrary', next)
  }
  function setRate(r: number) {
    const { min, max } = utenat.voice.rate
    rate.value = Math.round(Math.min(max, Math.max(min, r)) * 100) / 100
    setSetting(useDb(), 'voiceRate', rate.value)
  }
  function setAllowRemote(v: boolean, mine = false) {
    if (mine) allowRemoteMine.value = v
    else allowRemote.value = v
    setSetting(useDb(), mine ? 'allowRemoteVoicesMine' : 'allowRemoteVoices', v)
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
    rate: readonly(rate),
    allowRemote: readonly(allowRemote),
    allowRemoteMine: readonly(allowRemoteMine),
    speaking: readonly(speaking),
    index: readonly(index),
    queue: readonly(queue) as Readonly<Ref<readonly Chunk[]>>,
    speakingLines,
    problem: readonly(problem),
    permitted: (v: VoiceInfo) => permitted(v, lib.value),
    respell,
    play,
    stop,
    choose,
    setRate,
    setAllowRemote,
    preview,
  }
}
