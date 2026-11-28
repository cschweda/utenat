<script setup lang="ts">
import utenat from '~~/utenat.config'
import type { ProviderId } from '~/composables/useMeaning'
import { modelFor, providerIds } from '~/composables/useMeaning'

useHead({ title: `Settings · ${utenat.site.name}` })

const cfg = utenat.meaning
const m = useMeaning()
const keyInput = ref('')
const saved = ref('')
const confirmReset = ref(false)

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
  m.setKey(p.value, keyInput.value)
  keyInput.value = ''
  saved.value = `Your ${prov.value.name} key is saved in this browser.`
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
      <h1 class="title">Settings</h1>

      <section class="block" aria-labelledby="meaning-h">
        <h2 id="meaning-h" class="label">01 · {{ cfg.label }}</h2>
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
            <p v-if="m.hasKey(p)" class="keyrow">
              <span>A key is saved in this browser.</span>
              <button type="button" class="link" @click="removeKey">Remove it</button>
            </p>
            <form class="keyrow" @submit.prevent="saveKey">
              <input v-model="keyInput" type="password" autocomplete="off" spellcheck="false" :placeholder="m.hasKey(p) ? 'Replace it with another key' : prov.keyHint" aria-labelledby="key-l">
              <button type="submit" class="primary small-btn" :disabled="!keyInput.trim()">Save key</button>
            </form>
            <p class="mono small">Kept only in this browser: not in backups, not on any server. <a :href="prov.keyUrl" target="_blank" rel="noopener noreferrer">Get {{ article(prov.name) }} {{ prov.name }} key</a>, and consider a spending limit on it.</p>
            <p v-if="saved" class="done" role="status">{{ saved }}</p>
          </div>

          <label class="check">
            <input type="checkbox" :checked="m.allowMine.value" @change="m.setAllowMine(($event.target as HTMLInputElement).checked)">
            <span>Also allow it on my own texts (they are sent to the provider when you ask)</span>
          </label>
        </template>
      </section>

      <section class="block" aria-labelledby="usage-h">
        <h2 id="usage-h" class="label">02 · Usage and cost</h2>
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
      </section>

      <section class="block" aria-labelledby="text-h">
        <h2 id="text-h" class="label">03 · Text</h2>
        <TextSettings />
      </section>

      <section class="block" aria-labelledby="backup-h">
        <h2 id="backup-h" class="label">04 · Backup</h2>
        <NuxtLink to="/backup" class="back">Backup and restore →</NuxtLink>
      </section>

      <NuxtLink to="/" class="back">← Back to the library</NuxtLink>
    </main>
  </div>
</template>

<style scoped>
.app { min-height: 100vh; display: flex; flex-direction: column; }
.page { padding: var(--s10); max-width: 44rem; display: flex; flex-direction: column; gap: var(--s6); }
.title { margin: 0; font-size: 40px; font-weight: 800; font-stretch: 85%; letter-spacing: -.02em; }
.block { border-top: var(--rule-w) solid var(--ru); padding-top: var(--s4); display: flex; flex-direction: column; gap: var(--s4); align-items: flex-start; }
.block p { margin: 0; }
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
.usage { border-collapse: collapse; width: 100%; font-size: 15px; }
.usage th, .usage td { text-align: left; padding: 8px 0; border-bottom: var(--rule-w) solid var(--ru); }
.usage thead th { font-family: var(--mono); font-size: 12px; font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .06em; }
.usage .num { text-align: right; font-family: var(--mono); }
.usage tfoot th, .usage tfoot td { font-weight: 800; border-bottom: 0; }
.back { color: var(--fg); min-height: var(--target); display: inline-flex; align-items: center; }
@media (max-width: 600px) { .page { padding: var(--s6) var(--s4); } }
</style>
