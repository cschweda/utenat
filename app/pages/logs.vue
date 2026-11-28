<script setup lang="ts">
import utenat from '~~/utenat.config'

useHead({ title: `Logs · ${utenat.site.name}` })
const debug = ref(false)
const view = ref<{ refresh: () => void }>()
onMounted(() => (debug.value = debugOn()))
function toggle(v: boolean) {
  setDebugOn(v)
  debug.value = v
  if (v) debugLog('error', 'Debug log switched on')
  view.value?.refresh()
}
</script>

<template>
  <div class="app">
    <TopBar location="Logs" />
    <main class="page">
      <PageHead label="Utenat · Logs" title="Logs">What happened in this browser, for finding out why something went wrong. Kept only here, never sent anywhere; download it to send it yourself. It never holds an API key or any of your text.</PageHead>

      <Shelf id="log" n="01" title="Debug log" byline="API errors always; the rest when switched on">
        <p class="note"><strong>Errors from your AI provider are always logged</strong>: a rejected key, no credit, too many requests, a refusal, a network failure, or no key set, each with everything the provider said (HTTP status, error type and code, its message, the request id, the model).</p>
        <label class="switch">
          <input type="checkbox" :checked="debug" @change="toggle(($event.target as HTMLInputElement).checked)">
          <span>Also log everything else (successful requests, Say it, backups, app errors)</span>
        </label>
        <DebugLogView ref="view" />
      </Shelf>

      <NuxtLink to="/" class="back">← Back to the library</NuxtLink>
    </main>
  </div>
</template>

<style scoped>
.app { flex: 1 0 auto; display: flex; flex-direction: column; }
.page { padding: var(--s10); max-width: 80rem; display: flex; flex-direction: column; gap: var(--s10); }
.note { margin: 0; color: var(--mu); line-height: 1.55; }
.note strong { color: var(--fg); }
.switch { display: flex; align-items: center; gap: 10px; min-height: var(--target); cursor: pointer; }
.switch input { width: 22px; height: 22px; accent-color: var(--ac); }
.back { color: var(--fg); min-height: var(--target); display: inline-flex; align-items: center; }
@media (max-width: 600px) { .page { padding: var(--s6) var(--s4); } }
</style>
