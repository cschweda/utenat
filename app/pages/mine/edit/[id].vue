<script setup lang="ts">
import utenat from '~~/utenat.config'
import type { TextRow } from '~/storage/db'
import { getText } from '~/storage/repo'

const id = computed(() => String(useRoute().params.id))
// Not reactive: its rows go back into IndexedDB as plain objects.
const row = shallowRef<TextRow>()
const missing = ref(false)
onMounted(async () => {
  row.value = await getText(useDb(), id.value)
  missing.value = !row.value
})
useHead(() => ({ title: `Edit ${row.value?.title ?? 'a text'} · ${utenat.site.name}` }))
</script>

<template>
  <div class="app">
    <TopBar :location="`${utenat.mine.title} / Edit`" />
    <main class="page">
      <PageHead :label="`Utenat · ${utenat.mine.title}`" title="Edit this text">Every word you leave keeps what you made from it: passages, notes, recordings, progress. If a change would lose any of that, you are told before it is saved.</PageHead>
      <p v-if="missing">There is no such text in this browser. <NuxtLink to="/">Back to the library</NuxtLink>.</p>
      <Shelf v-else id="text" n="01" title="Your text" byline="Kept exactly: every word, mark, and line break">
        <TextForm v-if="row" :row="row" />
        <p v-else>Loading…</p>
      </Shelf>
    </main>
  </div>
</template>

<style scoped>
.app { flex: 1 0 auto; display: flex; flex-direction: column; }
.page { padding: var(--s10); max-width: 80rem; display: flex; flex-direction: column; gap: var(--s10); }
.page a { color: var(--fg); }
@media (max-width: 600px) { .page { padding: var(--s6) var(--s4); } }
</style>
