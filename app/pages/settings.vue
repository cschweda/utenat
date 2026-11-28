<script setup lang="ts">
import utenat from '~~/utenat.config'
import type { ProviderId } from '~/composables/useMeaning'
import { modelFor, providerIds } from '~/composables/useMeaning'
import { asTheme, THEMES } from '~/utils/theme'

useHead({ title: `Settings · ${utenat.site.name}` })

const cfg = utenat.meaning
const colorMode = useColorMode()
const currentTheme = computed(() => asTheme(colorMode.value))
const m = useMeaning()
const keyInput = ref('')
const remember = ref(true)
const saved = ref('')
const confirmReset = ref(false)

// ---- Offline ---------------------------------------------------------------------------
const offline = reactive({ busy: false, done: 0, total: 0, message: '', usage: '' })
async function showUsage() {
  const e = await navigator.storage?.estimate?.()
  if (e?.usage) offline.usage = `${(e.usage / 1e6).toFixed(1)} MB`
}
onMounted(showUsage)
/** Opens every text once, so the service worker keeps it (scripts/sw-template.js). */
async function storeAllTexts() {
  const pub = useRuntimeConfig().public
  // A text's stress marks are a file of their own, stored with it.
  const texts = Object.values(pub.workUrls as Record<string, string>)
  const urls = [...texts, ...Object.values((pub.scansionUrls ?? {}) as Record<string, string>), ...Object.values((pub.notesUrls ?? {}) as Record<string, string>)]
  Object.assign(offline, { busy: true, done: 0, total: urls.length, message: '' })
  let failed = 0
  for (const u of urls) {
    try {
      const res = await fetch(u)
      if (!res.ok) failed++
    }
    catch {
      failed++
    }
    offline.done++
  }
  offline.busy = false
  offline.message = failed ? `${urls.length - failed} of ${urls.length} files stored; ${failed} could not be fetched (are you online?).` : `All ${texts.length} texts are stored in this browser.`
  if (!navigator.serviceWorker?.controller) offline.message += ' Reload once so the offline worker takes over.'
  await showUsage()
}

// ---- The debug log -----------------------------------------------------------------
const debug = ref(false)
onMounted(() => (debug.value = debugOn()))
function toggleDebug(v: boolean) {
  setDebugOn(v)
  debug.value = v
  if (v) debugLog('error', 'Debug log switched on')
}

const p = computed(() => m.provider.value)
const prov = computed(() => cfg.providers[p.value]!)
const model = computed(() => modelFor(p.value, m.models.value))
const money = (n: number) => (n < 0.01 && n > 0 ? '< $0.01' : `$${n.toFixed(2)}`)
const usd = (n: number) => `$${n.toFixed(2)}`
const perMillion = (price: readonly [number, number]) => `${usd(price[0])} in · ${usd(price[1])} out per million tokens`
const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a')

const rows = computed(() => Object.entries(m.usage.value.byModel).map(([k, u]) => {
  const [pid, id] = k.split('/') as [string, string]
  const pr = cfg.providers[pid]
  return { k, name: `${pr?.models.find(x => x.id === id)?.name ?? id} (${pr?.name ?? pid})`, ...u }
}))
const total = computed(() => rows.value.reduce((a, r) => ({ calls: a.calls + r.calls, cost: a.cost + r.cost }), { calls: 0, cost: 0 }))

function saveKey() {
  m.setKey(p.value, keyInput.value, remember.value)
  keyInput.value = ''
  saved.value = remember.value ? `Your ${prov.value.name} key is saved in this browser.` : `Your ${prov.value.name} key is saved in this browser until it is closed.`
}
function removeKey() {
  m.setKey(p.value, '')
  saved.value = `Your ${prov.value.name} key is removed from this browser.`
}
async function reset() {
  if (!confirmReset.value) {
    confirmReset.value = true
    return
  }
  confirmReset.value = false
  await m.resetUsage()
}
const when = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
</script>

<template>
  <div class="app">
    <TopBar location="Settings" />
    <main class="page">
      <PageHead label="Utenat · Settings" title="Settings">Modern meaning and your API keys, what they cost, and how the text looks. Everything here is kept in this browser.</PageHead>

      <Shelf id="meaning" n="01" :title="cfg.label" byline="Your own API key; your provider bills you">
        <label class="switch">
          <input type="checkbox" :checked="m.on.value" @change="m.setOn(($event.target as HTMLInputElement).checked)">
          <span class="switch-text">{{ cfg.label }} is <strong>{{ m.on.value ? 'on' : 'off' }}</strong></span>
        </label>
        <p class="note">Select words in the reader and press <em>{{ cfg.label }}</em> to have them put into plain present-day English by an AI model. It runs on <strong>your own API key</strong>, from your provider, and <strong>you pay your provider</strong> for each use; Utenat pays for nothing and sees nothing. Only the words you select and a few lines around them are sent, from this browser straight to the provider, and only when you ask.</p>

        <template v-if="m.on.value">
          <fieldset class="field">
            <legend class="label">Provider</legend>
            <label v-for="id in providerIds" :key="id" class="radio">
              <input type="radio" name="provider" :value="id" :checked="p === id" @change="m.setProvider(id as ProviderId); saved = ''">
              <span>{{ cfg.providers[id]!.name }}</span>
              <span class="mono small">{{ m.hasKey(id as ProviderId) ? 'key saved' : 'no key' }}</span>
            </label>
          </fieldset>

          <label class="field">
            <span class="label">Model</span>
            <select :value="model.id" @change="m.setModel(p, ($event.target as HTMLSelectElement).value)">
              <option v-for="x in prov.models" :key="x.id" :value="x.id">{{ x.name }}: {{ perMillion(x.price) }}</option>
            </select>
            <span class="mono small">The cheapest is chosen until you pick another.</span>
          </label>

          <div class="field">
            <span id="key-l" class="label">{{ prov.name }} API key</span>
            <p v-if="m.keyInfo(p)" class="keyrow">
              <span>A key ending <span class="mono">…{{ m.keyInfo(p)!.last4 }}</span> is saved {{ m.keyInfo(p)!.remembered ? 'in this browser' : 'until this browser is closed' }}.</span>
              <button type="button" class="link" @click="removeKey">Remove it</button>
            </p>
            <form class="keyrow" @submit.prevent="saveKey">
              <input v-model="keyInput" type="password" autocomplete="off" spellcheck="false" :placeholder="m.hasKey(p) ? 'Replace it with another key' : prov.keyHint" aria-labelledby="key-l">
              <button type="submit" class="primary small-btn" :disabled="!keyInput.trim()">Save key</button>
            </form>
            <label class="check">
              <input v-model="remember" type="checkbox">
              <span>Remember it on this device. Untick on a shared computer: the key is then forgotten when this browser closes.</span>
            </label>
            <p class="mono small">Kept only in this browser, sent only to {{ prov.name }}: never to Utenat, never in a backup. <NuxtLink to="/security#your-api-key">How your key is kept</NuxtLink>.</p>
            <p v-if="saved" class="done" role="status">{{ saved }}</p>
          </div>

          <div class="field">
            <span class="label">Where to get a key</span>
            <ul class="vendors">
              <li v-for="id in providerIds" :key="id">
                <strong>{{ cfg.providers[id]!.name }}</strong>:
                <a :href="cfg.providers[id]!.keyUrl" target="_blank" rel="noopener noreferrer">API keys</a> ·
                <a :href="cfg.providers[id]!.billingUrl" target="_blank" rel="noopener noreferrer">billing and credit</a> ·
                <a :href="cfg.providers[id]!.limitsUrl" target="_blank" rel="noopener noreferrer">spending limits</a>
              </li>
            </ul>
            <p class="mono small">Make a key just for Utenat, and set a monthly spending limit with your provider: then the most any key can ever cost you is that limit.</p>
          </div>

          <label class="check">
            <input type="checkbox" :checked="m.allowMine.value" @change="m.setAllowMine(($event.target as HTMLInputElement).checked)">
            <span>Also allow it on my own texts (they are sent to the provider when you ask)</span>
          </label>
        </template>
      </Shelf>

      <Shelf id="usage" n="02" title="Usage and cost" byline="Approximate, counted in this browser">
        <p class="note">Approximate: the tokens your provider reported for each answer, times the prices listed above. Your provider's own billing is the real figure. Counted in this browser since {{ when(m.usage.value.since) }}.</p>
        <table v-if="rows.length" class="usage">
          <thead><tr><th scope="col">Model</th><th scope="col">Calls</th><th scope="col">Approx. cost</th></tr></thead>
          <tbody>
            <tr v-for="r in rows" :key="r.k"><td>{{ r.name }}</td><td class="num">{{ r.calls }}</td><td class="num">{{ money(r.cost) }}</td></tr>
          </tbody>
          <tfoot><tr><th scope="row">Total</th><td class="num">{{ total.calls }}</td><td class="num">{{ money(total.cost) }}</td></tr></tfoot>
        </table>
        <p v-else class="mono small">No calls yet.</p>
        <button v-if="rows.length" type="button" class="link" @click="reset">{{ confirmReset ? 'Press again to set the count back to zero' : 'Reset the count' }}</button>
      </Shelf>

      <Shelf id="questions" n="03" title="Saved questions" byline="What you asked, and the answers">
        <SavedQuestions />
      </Shelf>

      <Shelf id="text" n="04" title="Text and theme" byline="Size, spacing, and colors">
        <TextSettings />
        <fieldset class="field">
          <legend class="label">Theme</legend>
          <label v-for="t in THEMES" :key="t" class="radio">
            <input type="radio" name="theme" :value="t" :checked="currentTheme === t" @change="colorMode.preference = t">
            <span>{{ t === 'dark' ? 'Dark (the default)' : t === 'light' ? 'Light' : 'High contrast: black and white, heavier rules' }}</span>
          </label>
        </fieldset>
      </Shelf>

      <Shelf id="offline" n="05" title="Offline" byline="Read and drill with no connection">
        <p class="note">After your first visit, Utenat works with no connection: the app is kept in this browser, and each text is kept the first time you open it. Modern meaning still needs a connection to your provider.</p>
        <button type="button" class="primary" :disabled="offline.busy" @click="storeAllTexts">{{ offline.busy ? `Storing ${offline.done} of ${offline.total}…` : 'Make every text available offline' }}</button>
        <p v-if="offline.message" class="mono small" role="status">{{ offline.message }}</p>
        <p v-if="offline.usage" class="mono small">This browser keeps {{ offline.usage }} for Utenat.</p>
      </Shelf>

      <Shelf id="debug" n="06" title="Debug log" byline="API errors always; the rest when switched on">
        <label class="switch">
          <input type="checkbox" :checked="debug" @change="toggleDebug(($event.target as HTMLInputElement).checked)">
          <span>Also log everything else (successful requests, Say it, backups, app errors)</span>
        </label>
        <p class="note"><strong>Errors from your AI provider are always logged</strong> (a rejected key, no credit, too many requests, a refusal, a network failure, or no key set), with everything the provider said. Kept only in this browser, never sent anywhere, never an API key or any of your text.</p>
        <NuxtLink to="/logs" class="back">Open the log →</NuxtLink>
      </Shelf>

      <Shelf id="backup" n="07" title="Backup" byline="One file with everything you have made">
        <NuxtLink to="/backup" class="back">Backup and restore →</NuxtLink>
      </Shelf>

      <NuxtLink to="/" class="back">← Back to the library</NuxtLink>
    </main>
  </div>
</template>

<style scoped>
.app { flex: 1 0 auto; display: flex; flex-direction: column; }
.page { padding: var(--s10); max-width: 80rem; display: flex; flex-direction: column; gap: var(--s10); }
.page p { margin: 0; }
.label { margin: 0; padding: 0; font-family: var(--mono); font-size: var(--fs-label); font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.note { color: var(--mu); }
.note strong, .note em { color: var(--fg); }
.mono { font-family: var(--mono); }
.small { font-size: 12px; color: var(--mu); }
.small a { color: var(--fg); }
.field { display: flex; flex-direction: column; gap: 8px; border: 0; margin: 0; padding: 0; width: 100%; }
.radio, .check, .switch { display: flex; align-items: center; gap: 10px; min-height: var(--target); cursor: pointer; }
.radio .small { margin-left: auto; }
.switch { font-size: 18px; }
.switch input, .check input, .radio input { width: 22px; height: 22px; accent-color: var(--ac); }
select, input[type="password"] {
  min-height: var(--target); padding: 0 12px; background: var(--bg); color: var(--fg);
  border: var(--rule-w) solid var(--ol); font: inherit; font-size: 15px; width: 100%;
}
.keyrow { display: flex; gap: var(--s3); align-items: center; width: 100%; flex-wrap: wrap; }
.keyrow input { flex: 1 1 16rem; }
.primary { min-height: var(--target); padding: 0 20px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-weight: 800; cursor: pointer; }
.primary:disabled { opacity: .45; cursor: default; }
.link { background: none; border: 0; padding: 0; color: var(--fg); text-decoration: underline; font: inherit; cursor: pointer; min-height: var(--target); }
.done { font-weight: 600; }
.log { width: 100%; display: flex; flex-direction: column; gap: var(--s3); align-items: flex-start; }
.debug { list-style: none; margin: 0; padding: 0; width: 100%; display: flex; flex-direction: column; }
.debug li { display: flex; flex-direction: column; gap: 4px; padding: 8px 0; border-top: var(--rule-w) solid var(--ru); font-size: 14px; }
.raw { margin: 0; max-height: 10rem; overflow: auto; padding: 8px; background: var(--pn); border: var(--rule-w) solid var(--ru); font-family: var(--mono); font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
.vendors { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: 6px; }
.vendors a { color: var(--fg); }
.small a { color: var(--fg); }
.usage { border-collapse: collapse; width: 100%; font-size: 15px; }
.usage th, .usage td { text-align: left; padding: 8px 0; border-bottom: var(--rule-w) solid var(--ru); }
.usage thead th { font-family: var(--mono); font-size: 12px; font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .06em; }
.usage .num { text-align: right; font-family: var(--mono); }
.usage tfoot th, .usage tfoot td { font-weight: 800; border-bottom: 0; }
.back { color: var(--fg); min-height: var(--target); display: inline-flex; align-items: center; }
@media (max-width: 600px) { .page { padding: var(--s6) var(--s4); } }
</style>
