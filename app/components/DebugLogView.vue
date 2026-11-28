<script setup lang="ts">
import type { DebugEntry } from '~/utils/debugLog'

/** The debug log, newest first, with Download and Clear (app/utils/debugLog.ts). */
const entries = shallowRef<DebugEntry[]>([])
const refresh = () => (entries.value = debugEntries())
onMounted(refresh)
async function download() {
  // The running version and commit go in the file, from the deployed version.json.
  const version = await $fetch<{ version?: string, commit?: string }>('/version.json', { cache: 'no-store' }).catch(() => undefined)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(debugFile(version))
  a.download = `utenat-debug-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function clear() {
  clearDebugLog()
  refresh()
}
const timeOf = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
defineExpose({ refresh })
</script>

<template>
  <div class="log">
    <div class="row">
      <button type="button" class="primary" :disabled="!entries.length" @click="download">Download the log</button>
      <button type="button" class="link" :disabled="!entries.length" @click="clear">Clear it</button>
      <button type="button" class="link" @click="refresh">Refresh</button>
    </div>
    <p class="mono small">{{ entries.length ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}, newest first.` : 'Nothing logged yet.' }}</p>
    <ol v-if="entries.length" class="debug">
      <li v-for="(e, k) in [...entries].reverse().slice(0, 200)" :key="k" :data-kind="e.kind">
        <span class="mono small">{{ timeOf(e.t) }} · {{ e.kind }}</span>
        <span class="msg">{{ e.msg }}</span>
        <pre v-if="e.data" class="raw">{{ JSON.stringify(e.data, null, 2) }}</pre>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.log { width: 100%; display: flex; flex-direction: column; gap: var(--s3); align-items: flex-start; }
.row { display: flex; gap: var(--s3); align-items: center; flex-wrap: wrap; }
.mono { font-family: var(--mono); }
.small { font-size: 12px; color: var(--mu); margin: 0; }
.primary { min-height: var(--target); padding: 0 20px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-weight: 800; cursor: pointer; }
.primary:disabled { opacity: .45; cursor: default; }
.link { background: none; border: 0; padding: 0; color: var(--fg); text-decoration: underline; font: inherit; cursor: pointer; min-height: var(--target); }
.link:disabled { opacity: .45; cursor: default; }
.debug { list-style: none; margin: 0; padding: 0; width: 100%; display: flex; flex-direction: column; }
.debug li { display: flex; flex-direction: column; gap: 4px; padding: 10px 0; border-top: var(--rule-w) solid var(--ru); font-size: 15px; }
.debug li[data-kind="meaning"] .msg { font-weight: 600; }
.raw { margin: 0; max-height: 14rem; overflow: auto; padding: 8px; background: var(--pn); border: var(--rule-w) solid var(--ru); font-family: var(--mono); font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
