import utenat from '~~/utenat.config'
import { cheapestModel } from '../../core/meaning.ts'
import { getSetting, setSetting } from '~/storage/repo'

// Modern meaning (utenat.config.ts, meaning): asked live, from this browser, of the
// provider the reader chooses, with the reader's own API key. The keys are kept in this
// browser's localStorage only: never in IndexedDB, so never in a backup file, and never
// sent anywhere but to their own provider. Everything else here (on or off, provider,
// model, the usage tally) is an ordinary setting.

const cfg = utenat.meaning
export type ProviderId = keyof typeof cfg.providers & string
export const providerIds = Object.keys(cfg.providers) as ProviderId[]

const KEY_PREFIX = 'utenat-api-key-'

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
const allowMine = ref(!cfg.mineOffByDefault)
const usage = ref<Usage>(emptyUsage())
const keys = ref<Record<string, string>>({})
let loaded: Promise<void> | undefined

function load(): Promise<void> {
  if (!import.meta.client) return Promise.resolve()
  loaded ??= (async () => {
    const db = useDb()
    for (const p of providerIds) keys.value[p] = localStorage.getItem(KEY_PREFIX + p) ?? ''
    ;[on.value, provider.value, models.value, allowMine.value, usage.value] = await Promise.all([
      getSetting(db, 'meaningOn', true),
      getSetting(db, 'meaningProvider', cfg.defaultProvider as ProviderId),
      getSetting(db, 'meaningModels', {} as Record<string, string>),
      getSetting(db, 'meaningMine', !cfg.mineOffByDefault),
      getSetting(db, 'meaningUsage', emptyUsage()),
    ])
    if (!providerIds.includes(provider.value)) provider.value = cfg.defaultProvider as ProviderId
  })()
  return loaded
}

/** The model chosen for a provider, or its cheapest. */
export function modelFor(p: ProviderId, chosen: Record<string, string> = models.value) {
  const list = cfg.providers[p]!.models
  return list.find(m => m.id === chosen[p]) ?? cheapestModel(list)
}

/** Why a meaning could not be fetched, in words the reader can act on. */
export class MeaningProblem extends Error {
  constructor(readonly kind: 'no-key' | 'bad-key' | 'credit' | 'rate' | 'refused' | 'network' | 'other', message: string) {
    super(message)
  }
}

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
    if (msg.stop_reason === 'refusal') throw new MeaningProblem('refused', 'The model declined to answer for this passage.')
    const text = msg.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('').trim()
    return { text, input: msg.usage.input_tokens, output: msg.usage.output_tokens }
  }
  catch (e) {
    if (e instanceof MeaningProblem) throw e
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new MeaningProblem('bad-key', 'Anthropic did not accept this API key.')
    if (e instanceof Anthropic.RateLimitError) throw new MeaningProblem('rate', 'Anthropic says too many requests: wait a moment and try again.')
    if (e instanceof Anthropic.BadRequestError && /credit|billing|balance/i.test(e.message)) throw new MeaningProblem('credit', 'Your Anthropic account has no credit left for API use.')
    if (e instanceof Anthropic.APIConnectionError) throw new MeaningProblem('network', 'Could not reach Anthropic. Are you online?')
    if (e instanceof Anthropic.APIError) throw new MeaningProblem('other', `Anthropic answered with an error: ${e.message}`)
    throw new MeaningProblem('other', String(e))
  }
}

async function askOpenAI(key: string, model: string, system: string, prompt: string) {
  let res: Response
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
  catch {
    throw new MeaningProblem('network', 'Could not reach OpenAI. Are you online?')
  }
  const body = await res.json().catch(() => ({})) as {
    error?: { message?: string, code?: string }
    choices?: { message?: { content?: string | null, refusal?: string | null } }[]
    usage?: { prompt_tokens?: number, completion_tokens?: number }
  }
  if (res.status === 401 || res.status === 403) throw new MeaningProblem('bad-key', 'OpenAI did not accept this API key.')
  if (body.error?.code === 'insufficient_quota') throw new MeaningProblem('credit', 'Your OpenAI account has no credit left for API use.')
  if (res.status === 429) throw new MeaningProblem('rate', 'OpenAI says too many requests: wait a moment and try again.')
  if (!res.ok) throw new MeaningProblem('other', `OpenAI answered with an error: ${body.error?.message ?? res.status}`)
  const m = body.choices?.[0]?.message
  if (m?.refusal) throw new MeaningProblem('refused', 'The model declined to answer for this passage.')
  return { text: (m?.content ?? '').trim(), input: body.usage?.prompt_tokens ?? 0, output: body.usage?.completion_tokens ?? 0 }
}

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
    /** Whether the provider has a key saved in this browser. The key itself is never exposed to the page's state. */
    hasKey: (p: ProviderId = provider.value) => !!keys.value[p],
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
    async setAllowMine(v: boolean) {
      allowMine.value = v
      await setSetting(useDb(), 'meaningMine', v)
    },
    setKey(p: ProviderId, key: string) {
      const k = key.trim()
      if (k) localStorage.setItem(KEY_PREFIX + p, k)
      else localStorage.removeItem(KEY_PREFIX + p)
      keys.value = { ...keys.value, [p]: k }
    },
    async resetUsage() {
      usage.value = emptyUsage()
      await setSetting(useDb(), 'meaningUsage', usage.value)
    },
    /** Asks the chosen provider; records the call's tokens and approximate cost. */
    async ask(system: string, prompt: string): Promise<{ text: string, model: { id: string, name: string }, provider: string }> {
      await load()
      const p = provider.value
      const key = keys.value[p]
      if (!key) throw new MeaningProblem('no-key', `Modern meaning uses your own ${cfg.providers[p]!.name} API key, and none is set in this browser.`)
      const model = modelFor(p)
      const r = p === 'openai' ? await askOpenAI(key, model.id, system, prompt) : await askAnthropic(key, model.id, system, prompt)
      await record(p, model.id, r.input, r.output)
      if (!r.text) throw new MeaningProblem('other', 'The model returned an empty answer. Try again.')
      return { text: r.text, model, provider: cfg.providers[p]!.name }
    },
  }
}
