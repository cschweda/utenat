import utenat from '~~/utenat.config'
import { cheapestModel } from '../../core/meaning.ts'
import { getSetting, setSetting } from '~/storage/repo'
import { isUsage } from '~/storage/backup'

// Modern meaning (utenat.config.ts, meaning): asked live, from this browser, of the
// provider the reader chooses, with the reader's own API key. The keys are kept in this
// browser's localStorage only: never in IndexedDB, so never in a backup file, and never
// sent anywhere but to their own provider. Everything else here (on or off, provider,
// model, the usage tally) is an ordinary setting.

const cfg = utenat.meaning
export type ProviderId = keyof typeof cfg.providers & string
export const providerIds = Object.keys(cfg.providers) as ProviderId[]

const KEY_PREFIX = 'utenat-api-key-'
/**
 * Consent to send your own texts: kept in this browser's localStorage like the keys, so a
 * backup file (which anyone could edit) can never switch it on. Only the exact value
 * "true" counts.
 */
const MINE_CONSENT = 'utenat-meaning-mine'

export interface Usage {
  /** When the tally was started or last reset. */
  since: string
  /** Per "provider/model": calls, tokens in and out, approximate cost in US dollars. */
  byModel: Record<string, { calls: number, input: number, output: number, cost: number }>
}
const emptyUsage = (): Usage => ({ since: new Date().toISOString().slice(0, 10), byModel: {} })

const on = ref(true)
const provider = ref<ProviderId>(cfg.defaultProvider as ProviderId)
const models = ref<Record<string, string>>({})
const allowMine = ref(false)
const usage = ref<Usage>(emptyUsage())
const keys = ref<Record<string, string>>({})
let loaded: Promise<void> | undefined

/**
 * Revocation: each provider has a token in localStorage, a fresh random value written
 * whenever its key is saved, replaced, or removed in any tab. A key kept only for this
 * browser session is stored with the token it was saved under, and counts only while
 * that exact token is still the current one. A removed key cannot come back from another
 * tab's session copy, and clearing storage cannot make an old copy match again.
 */
const GEN_PREFIX = 'utenat-api-key-gen-'
const gen = (p: string) => localStorage.getItem(GEN_PREFIX + p)
function readKey(p: string): string {
  const remembered = localStorage.getItem(KEY_PREFIX + p)
  if (remembered) return remembered
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY_PREFIX + p) ?? 'null') as { gen?: string, key?: string } | null
    const current = gen(p)
    if (s?.key && current && s.gen === current) return s.key
  }
  catch { /* not ours: ignored */ }
  sessionStorage.removeItem(KEY_PREFIX + p)
  return ''
}
function reloadKeys() {
  keys.value = Object.fromEntries(providerIds.map(p => [p, readKey(p)]))
}

/** Every open tab hears of a key change at once, and re-reads its keys. */
let listening = false
let channel: BroadcastChannel | undefined
function listen() {
  if (listening) return
  listening = true
  // Another tab or window changed localStorage: a remembered key, or a generation.
  // A null key means storage was cleared: re-read everything.
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key.startsWith(KEY_PREFIX) || e.key.startsWith(GEN_PREFIX)) reloadKeys()
    // The own-text consent changed in another tab: follow it at once.
    if (e.key === null || e.key === MINE_CONSENT) allowMine.value = localStorage.getItem(MINE_CONSENT) === 'true'
  })
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('utenat-api-keys')
    channel.onmessage = () => reloadKeys()
  }
}

function load(): Promise<void> {
  if (!import.meta.client) return Promise.resolve()
  loaded ??= (async () => {
    const db = useDb()
    listen()
    reloadKeys()
    allowMine.value = localStorage.getItem(MINE_CONSENT) === 'true'
    ;[on.value, provider.value, models.value, usage.value] = await Promise.all([
      getSetting(db, 'meaningOn', true),
      getSetting(db, 'meaningProvider', cfg.defaultProvider as ProviderId),
      getSetting(db, 'meaningModels', {} as Record<string, string>),
      getSetting(db, 'meaningUsage', emptyUsage()),
    ])
    // Read back only if well formed; anything else starts the count afresh.
    if (!isUsage(usage.value)) usage.value = emptyUsage()
    if (!providerIds.includes(provider.value)) provider.value = cfg.defaultProvider as ProviderId
  })()
  return loaded
}

/** The model chosen for a provider, or its cheapest. */
export function modelFor(p: ProviderId, chosen: Record<string, string> = models.value) {
  const list = cfg.providers[p]!.models
  return list.find(m => m.id === chosen[p]) ?? cheapestModel(list)
}

/** Everything the provider said about a failure, shown to the reader in full. */
export interface ProblemDetail {
  provider: string
  /** HTTP status, when there was a response. */
  status?: number
  /** The provider's error type ("authentication_error", "insufficient_quota", …). */
  type?: string | null
  /** A more specific code, when the provider gives one. */
  code?: string | null
  /** The provider's own message, word for word. */
  message?: string | null
  /** The provider's id for the request: what its support asks for. */
  requestId?: string | null
  /** The whole response body, as received. */
  body?: string
}

/** Why a meaning could not be fetched: a summary in plain words, and the provider's full answer. */
export class MeaningProblem extends Error {
  constructor(
    readonly kind: 'no-key' | 'bad-key' | 'credit' | 'rate' | 'refused' | 'network' | 'other',
    message: string,
    readonly detail?: ProblemDetail,
  ) {
    super(message)
  }
}

const NETWORK_HELP = 'The browser could not reach the provider: no internet connection, the provider down, or a network, firewall, or browser extension blocking the request.'

async function askAnthropic(key: string, model: string, system: string, prompt: string) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  // The reader's own key, typed into their own browser: the SDK's browser guard is for
  // keys shipped inside a page, which this is not.
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 1 })
  try {
    const msg = await client.messages.create({
      model,
      max_tokens: cfg.maxTokens,
      system,
      output_config: { effort: cfg.effort },
      messages: [{ role: 'user', content: prompt }],
    } as Parameters<typeof client.messages.create>[0]) as import('@anthropic-ai/sdk').default.Message
    if (msg.stop_reason === 'refusal') {
      const d = (msg as unknown as { stop_details?: { category?: string | null, explanation?: string | null } }).stop_details
      throw new MeaningProblem('refused', 'The model declined to answer for this passage.', { provider: 'Anthropic', type: 'refusal', code: d?.category, message: d?.explanation, requestId: (msg as unknown as { _request_id?: string })._request_id, body: JSON.stringify(msg, null, 2) })
    }
    const text = msg.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('').trim()
    return { text, input: msg.usage.input_tokens, output: msg.usage.output_tokens }
  }
  catch (e) {
    if (e instanceof MeaningProblem) throw e
    if (e instanceof Anthropic.APIConnectionError) {
      const cause = (e as { cause?: unknown }).cause
      throw new MeaningProblem('network', 'Could not reach Anthropic.', { provider: 'Anthropic', message: `${e.message}${cause ? ` (${String((cause as Error).message ?? cause)})` : ''}. ${NETWORK_HELP}` })
    }
    if (e instanceof Anthropic.APIError) {
      const detail: ProblemDetail = {
        provider: 'Anthropic',
        status: e.status,
        type: e.type,
        code: e.errorCode,
        message: e.apiMessage ?? e.message,
        requestId: e.requestID,
        body: e.error ? JSON.stringify(e.error, null, 2) : undefined,
      }
      const said = detail.message ? ` Anthropic said: “${detail.message}”` : ''
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new MeaningProblem('bad-key', `Anthropic did not accept this API key.${said}`, detail)
      if (e instanceof Anthropic.RateLimitError) throw new MeaningProblem('rate', `Anthropic is limiting requests: wait a moment and try again.${said}`, detail)
      if (/credit|billing|balance|quota/i.test(`${e.errorCode ?? ''} ${detail.message ?? ''}`)) throw new MeaningProblem('credit', `Your Anthropic account cannot pay for this request.${said}`, detail)
      throw new MeaningProblem('other', `Anthropic answered with an error${e.status ? ` (HTTP ${e.status})` : ''}.${said}`, detail)
    }
    throw new MeaningProblem('other', `Something went wrong asking Anthropic: ${String(e)}`, { provider: 'Anthropic', message: String(e) })
  }
}

async function askOpenAI(key: string, model: string, system: string, prompt: string) {
  let res: Response
  const provider = 'OpenAI'
  try {
    res = await fetch(`${cfg.providers.openai!.api}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'developer', content: system }, { role: 'user', content: prompt }],
        max_completion_tokens: cfg.maxTokens,
        reasoning_effort: cfg.effort,
      }),
    })
  }
  catch (e) {
    throw new MeaningProblem('network', 'Could not reach OpenAI.', { provider, message: `${String((e as Error).message ?? e)}. ${NETWORK_HELP}` })
  }
  const raw = await res.text().catch(() => '')
  let body: {
    error?: { message?: string, type?: string, code?: string | null, param?: string | null }
    choices?: { message?: { content?: string | null, refusal?: string | null } }[]
    usage?: { prompt_tokens?: number, completion_tokens?: number }
  } = {}
  try {
    body = JSON.parse(raw)
  }
  catch { /* not JSON: shown below as received */ }
  const detail: ProblemDetail = {
    provider,
    status: res.status,
    type: body.error?.type,
    code: body.error?.code,
    message: body.error?.message,
    requestId: res.headers.get('x-request-id'),
    body: (() => {
      try {
        return JSON.stringify(JSON.parse(raw), null, 2)
      }
      catch {
        return raw
      }
    })(),
  }
  const said = detail.message ? ` OpenAI said: “${detail.message}”` : ''
  if (res.status === 401 || res.status === 403) throw new MeaningProblem('bad-key', `OpenAI did not accept this API key.${said}`, detail)
  if (body.error?.code === 'insufficient_quota' || /billing|quota|credit/i.test(`${body.error?.type ?? ''}`)) throw new MeaningProblem('credit', `Your OpenAI account cannot pay for this request.${said}`, detail)
  if (res.status === 429) throw new MeaningProblem('rate', `OpenAI is limiting requests: wait a moment and try again.${said}`, detail)
  if (!res.ok) throw new MeaningProblem('other', `OpenAI answered with an error (HTTP ${res.status}).${said}`, detail)
  const m = body.choices?.[0]?.message
  if (m?.refusal) throw new MeaningProblem('refused', 'The model declined to answer for this passage.', { ...detail, type: 'refusal', message: m.refusal })
  return { text: (m?.content ?? '').trim(), input: body.usage?.prompt_tokens ?? 0, output: body.usage?.completion_tokens ?? 0 }
}

/** The consent to send your own texts, read straight from storage (another tab may have withdrawn it). */
export const meaningAllowedForMine = () => localStorage.getItem(MINE_CONSENT) === 'true'

export function useMeaning() {
  load()

  async function record(p: ProviderId, modelId: string, input: number, output: number) {
    const m = cfg.providers[p]!.models.find(x => x.id === modelId)
    const cost = m ? (input * m.price[0] + output * m.price[1]) / 1e6 : 0
    const k = `${p}/${modelId}`
    const prev = usage.value.byModel[k] ?? { calls: 0, input: 0, output: 0, cost: 0 }
    usage.value = { ...usage.value, byModel: { ...usage.value.byModel, [k]: { calls: prev.calls + 1, input: prev.input + input, output: prev.output + output, cost: prev.cost + cost } } }
    await setSetting(useDb(), 'meaningUsage', usage.value)
  }

  return {
    ready: () => load(),
    on: readonly(on),
    provider: readonly(provider),
    models: readonly(models),
    allowMine: readonly(allowMine),
    usage: readonly(usage),
    /** Whether the provider has a key saved in this browser. The key itself is never shown again. */
    hasKey: (p: ProviderId = provider.value) => !!keys.value[p],
    /** The saved key's last four characters, to tell keys apart, and where it is kept. */
    keyInfo: (p: ProviderId = provider.value) => {
      const k = keys.value[p] ?? ''
      if (!k || !import.meta.client) return undefined
      return { last4: k.slice(-4), remembered: localStorage.getItem(KEY_PREFIX + p) !== null }
    },
    async setOn(v: boolean) {
      on.value = v
      await setSetting(useDb(), 'meaningOn', v)
    },
    async setProvider(p: ProviderId) {
      provider.value = p
      await setSetting(useDb(), 'meaningProvider', p)
    },
    async setModel(p: ProviderId, id: string) {
      models.value = { ...models.value, [p]: id }
      await setSetting(useDb(), 'meaningModels', models.value)
    },
    setAllowMine(v: boolean) {
      allowMine.value = v === true
      if (allowMine.value) localStorage.setItem(MINE_CONSENT, 'true')
      else localStorage.removeItem(MINE_CONSENT)
    },
    /**
     * Saves a key: remembered on this device (localStorage), or only until this browser
     * is closed (sessionStorage), for a shared computer. An empty key removes it from both.
     */
    setKey(p: ProviderId, key: string, remember = true) {
      const k = key.trim()
      localStorage.removeItem(KEY_PREFIX + p)
      sessionStorage.removeItem(KEY_PREFIX + p)
      // A new token: every earlier session copy, in any tab, is now ignored.
      const g = crypto.randomUUID()
      localStorage.setItem(GEN_PREFIX + p, g)
      if (k && remember) localStorage.setItem(KEY_PREFIX + p, k)
      else if (k) sessionStorage.setItem(KEY_PREFIX + p, JSON.stringify({ gen: g, key: k }))
      keys.value = { ...keys.value, [p]: k }
      // Every other open tab re-reads its keys at once.
      channel?.postMessage({ provider: p })
    },
    async resetUsage() {
      usage.value = emptyUsage()
      await setSetting(useDb(), 'meaningUsage', usage.value)
    },
    /** Asks the chosen provider; records the call's tokens and approximate cost. */
    async ask(system: string, prompt: string, opts: { mine: boolean }): Promise<{ text: string, model: { id: string, name: string }, provider: string }> {
      await load()
      // Checked here as well as in the dialog, read straight from storage so a consent
      // withdrawn in another tab counts at once: your own texts are never sent without it.
      if (opts.mine) allowMine.value = localStorage.getItem(MINE_CONSENT) === 'true'
      if (opts.mine && !allowMine.value) throw new MeaningProblem('other', 'Modern meaning is off for your own texts, so they are never sent anywhere. You can allow it in Settings.')
      const p = provider.value
      // Read again from storage just before use: a key removed in another tab is gone.
      const key = readKey(p)
      keys.value = { ...keys.value, [p]: key }
      if (!key) {
        debugLog('meaning', `Not sent: no ${cfg.providers[p]!.name} API key is set in this browser`, { provider: p }, { always: true })
        throw new MeaningProblem('no-key', `Modern meaning uses your own ${cfg.providers[p]!.name} API key, and none is set in this browser.`)
      }
      const model = modelFor(p)
      // The debug log gets what was asked and what came back: never the key, never the text.
      const started = performance.now()
      const about = { provider: p, model: model.id, promptChars: prompt.length, ownText: opts.mine }
      try {
        const r = p === 'openai' ? await askOpenAI(key, model.id, system, prompt) : await askAnthropic(key, model.id, system, prompt)
        await record(p, model.id, r.input, r.output)
        debugLog('meaning', 'Answered', { ...about, ms: Math.round(performance.now() - started), inputTokens: r.input, outputTokens: r.output, answerChars: r.text.length }, { secrets: [key] })
        if (!r.text) throw new MeaningProblem('other', 'The model returned an empty answer. Try again.')
        return { text: r.text, model, provider: cfg.providers[p]!.name }
      }
      catch (e) {
        const pr = e instanceof MeaningProblem ? e : undefined
        // Always recorded, log on or off: the cause of a failed request must be easy to find.
        // What the provider said about the error is kept (status, type, code, its message,
        // request id); its full response body is not, and for a refusal neither is the
        // model's own explanation, which could echo the text. The key in use is scrubbed
        // by its exact value as well as by pattern.
        // The provider's own words are kept only where they tell the cause and cannot hold
        // the key or the reader's own text: not for a rejected key (status and type say it),
        // not for a refusal, and not for the reader's own texts.
        const d = pr?.detail
        const freeText = !opts.mine && pr && !['bad-key', 'refused'].includes(pr.kind)
        const said = d && {
          status: d.status,
          type: d.type,
          code: d.code,
          message: freeText ? d.message : undefined,
          requestId: d.requestId,
        }
        const summary: Record<string, string> = {
          'bad-key': 'The provider did not accept the API key.',
          'refused': 'The model declined to answer for this passage.',
          'credit': 'The provider account cannot pay for this request.',
          'rate': 'The provider is limiting requests.',
          'network': 'The provider could not be reached.',
          'no-key': 'No API key is set.',
        }
        const msg = freeText ? (pr?.message ?? String(e)) : (summary[pr?.kind ?? ''] ?? 'The request failed.')
        debugLog('meaning', `API error (${pr?.kind ?? 'unknown'}): ${msg}`, { ...about, ms: Math.round(performance.now() - started), kind: pr?.kind, provider_said: said }, { always: true, secrets: [key] })
        throw e
      }
    },
  }
}
