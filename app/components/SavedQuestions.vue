<script setup lang="ts">
import { lineLabel } from '../../core/layout.ts'
import { resolve } from '../../core/ranges.ts'
import type { ConfusionRow } from '~/storage/db'
import { allConfusions, clearConfusions, deleteConfusion } from '~/storage/repo'

/** Everything you asked, grouped by the words asked about, the words asked about most first. */
interface Group { key: string, text: string, place: string, to?: string, rows: ConfusionRow[] }
const c = useConfusions()
const on = ref(true)
const groups = shallowRef<Group[]>([])
const total = computed(() => groups.value.reduce((n, g) => n + g.rows.length, 0))
const confirm = ref(false)
const problem = ref('')

async function reload() {
  const by = new Map<string, ConfusionRow[]>()
  for (const r of await allConfusions(useDb())) {
    const k = `${r.workId}|${r.from}|${r.to}`
    by.set(k, [...(by.get(k) ?? []), r])
  }
  const out: Group[] = []
  for (const [key, rows] of by) {
    const r = rows[0]!
    const g: Group = { key, rows, text: '', place: r.workId }
    try {
      const w = await fetchWork(r.workId)
      const at = resolve(w, r)
      if (at.ok) {
        const t = w.text(at.range[0], at.range[1])
        g.text = t.length > 160 ? `${t.slice(0, 160)}…` : t
        g.place = `${w.file.work.title}, ${lineLabel(w, w.lineAt(at.range[0]))}`
        const sec = w.file.sections.find(s => at.range[0] >= s[3] && at.range[0] <= s[4])
        if (sec) g.to = `/${r.workId}/${sec[0]}`
      }
    }
    catch { /* the text cannot be loaded (offline): the question and answer still show */ }
    out.push(g)
  }
  groups.value = out.sort((a, b) => b.rows.length - a.rows.length || b.rows[0]!.created.localeCompare(a.rows[0]!.created))
}
onMounted(() => {
  on.value = c.on()
  reload().catch(() => (problem.value = 'The saved questions could not be read.'))
})
function toggle(v: boolean) {
  c.setOn(v)
  on.value = v
}
async function remove(id: string) {
  await deleteConfusion(useDb(), id)
  await reload()
}
async function clear() {
  if (!confirm.value) {
    confirm.value = true
    return
  }
  confirm.value = false
  await clearConfusions(useDb())
  await reload()
}
const when = (d: string) => new Date(d).toLocaleDateString(undefined, { dateStyle: 'medium' })
</script>

<template>
  <div class="saved">
    <label class="switch">
      <input type="checkbox" :checked="on" @change="toggle(($event.target as HTMLInputElement).checked)">
      <span>Save what I ask, with the answers</span>
    </label>
    <p class="note">Kept only in this browser and in your backup files. Questions about your own texts are saved only while sending those texts is allowed above. Switching this off keeps what is already saved.</p>
    <p v-if="problem" role="alert">{{ problem }}</p>
    <p v-else-if="!total" class="mono">No saved questions.</p>
    <ul v-else class="groups">
      <li v-for="g in groups" :key="g.key">
        <p class="mono place"><NuxtLink v-if="g.to" :to="g.to">{{ g.place }}</NuxtLink><template v-else>{{ g.place }}</template> · asked {{ g.rows.length === 1 ? 'once' : `${g.rows.length} times` }}</p>
        <p v-if="g.text" class="text">{{ g.text }}</p>
        <details v-for="r in g.rows" :key="r.id">
          <summary>{{ r.question || 'Modern meaning' }} <span class="mono">{{ when(r.created) }}</span></summary>
          <p class="answer">{{ r.answer }}</p>
          <p class="mono">{{ r.model }}. Written by a language model; it can be wrong.</p>
          <button type="button" class="link" :aria-label="`Delete the saved answer to: ${r.question || 'Modern meaning'}`" @click="remove(r.id)">Delete</button>
        </details>
      </li>
    </ul>
    <button v-if="total" type="button" class="link" @click="clear">{{ confirm ? `Press again to delete all ${total}` : 'Delete all saved questions' }}</button>
  </div>
</template>

<style scoped>
.saved { display: flex; flex-direction: column; gap: var(--s3); align-items: stretch; }
.saved p { margin: 0; overflow-wrap: anywhere; }
.switch { display: flex; gap: 10px; align-items: center; min-height: var(--target); cursor: pointer; }
.switch input { width: 20px; height: 20px; accent-color: var(--ac); }
.note { color: var(--mu); line-height: 1.55; }
.mono { font-family: var(--mono); font-size: 12px; color: var(--mu); }
.groups { list-style: none; margin: 0; padding: 0; }
.groups > li { padding: var(--s3) 0; border-top: var(--rule-w) solid var(--ru); display: flex; flex-direction: column; gap: 6px; }
.place a { color: inherit; }
.text { font-size: 18px; white-space: pre-line; }
summary { min-height: var(--target); padding: 10px 0; cursor: pointer; }
.answer { white-space: pre-line; line-height: 1.5; }
.link { align-self: flex-start; background: none; border: 0; padding: 0; color: var(--fg); text-decoration: underline; font: inherit; font-size: 14px; cursor: pointer; min-height: var(--target); }
</style>
