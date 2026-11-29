// The voice behind Say it, as a small interface: the browser's speech synthesis in the
// app, and a fake in the browser tests, because headless browsers cannot speak.

export interface VoiceInfo {
  id: string
  name: string
  /** BCP 47, e.g. "en-GB". */
  lang: string
  /** False when the browser computes the voice on its vendor's servers, sending the text there. */
  local: boolean
}

export interface SpeakOptions {
  voiceId?: string
  rate: number
  /** 1 is the voice's own pitch. */
  pitch?: number
}

export interface SpeechEngine {
  readonly available: boolean
  voices(): VoiceInfo[]
  /** Calls back when the browser's voice list changes (Chrome loads it late). Returns an unsubscribe. */
  onVoicesChanged(cb: () => void): () => void
  speak(text: string, opts: SpeakOptions, done: { end: () => void, error: (e: string) => void }): void
  cancel(): void
}

class BrowserEngine implements SpeechEngine {
  private synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  // Chrome drops an utterance's end event if nothing holds a reference to it.
  private current: SpeechSynthesisUtterance | undefined
  get available() {
    return !!this.synth
  }

  voices(): VoiceInfo[] {
    return (this.synth?.getVoices() ?? []).map(v => ({ id: v.voiceURI, name: v.name, lang: v.lang.replace('_', '-'), local: v.localService }))
  }

  onVoicesChanged(cb: () => void) {
    this.synth?.addEventListener('voiceschanged', cb)
    return () => this.synth?.removeEventListener('voiceschanged', cb)
  }

  speak(text: string, opts: SpeakOptions, done: { end: () => void, error: (e: string) => void }) {
    if (!this.synth) return done.error('unavailable')
    // Never fall back to the browser's default voice: in Chrome it can be an online
    // voice, which would send the text out without the person's opt-in.
    const voice = opts.voiceId ? this.synth.getVoices().find(v => v.voiceURI === opts.voiceId) : undefined
    if (!voice) return done.error('no-voice')
    const u = new SpeechSynthesisUtterance(text)
    u.voice = voice
    u.lang = voice.lang
    u.rate = opts.rate
    if (opts.pitch !== undefined) u.pitch = opts.pitch
    u.onend = () => {
      if (this.current === u) this.current = undefined
      done.end()
    }
    u.onerror = (e) => {
      if (this.current === u) this.current = undefined
      // "interrupted" and "canceled" are ours: Stop, or a new request.
      if (e.error !== 'interrupted' && e.error !== 'canceled') done.error(e.error)
    }
    this.current = u
    this.synth.speak(u)
  }

  cancel() {
    this.current = undefined
    this.synth?.cancel()
  }
}

/** Set by the browser tests (tests/e2e) before the page loads. */
interface FakeSetup {
  voices: VoiceInfo[]
  /** Milliseconds each utterance "takes". */
  ms: number
}
declare global {
  interface Window {
    __UTENAT_FAKE_SPEECH__?: FakeSetup
    __utenatSpoken?: { text: string, voiceId?: string, rate: number, pitch?: number }[]
  }
}

class FakeEngine implements SpeechEngine {
  readonly available = true
  private timer: ReturnType<typeof setTimeout> | undefined
  constructor(private setup: FakeSetup) {
    window.__utenatSpoken = []
  }

  voices() {
    return this.setup.voices
  }

  onVoicesChanged() {
    return () => {}
  }

  speak(text: string, opts: SpeakOptions, done: { end: () => void, error: (e: string) => void }) {
    // Like the browser engine: no voice, or an unknown one, is refused, never defaulted.
    if (!opts.voiceId || !this.setup.voices.some(v => v.id === opts.voiceId)) return done.error('no-voice')
    window.__utenatSpoken!.push({ text, voiceId: opts.voiceId, rate: opts.rate, pitch: opts.pitch })
    this.timer = setTimeout(done.end, this.setup.ms)
  }

  cancel() {
    clearTimeout(this.timer)
  }
}

let engine: SpeechEngine | undefined
export function speechEngine(): SpeechEngine {
  engine ??= typeof window !== 'undefined' && window.__UTENAT_FAKE_SPEECH__ ? new FakeEngine(window.__UTENAT_FAKE_SPEECH__) : new BrowserEngine()
  return engine
}
