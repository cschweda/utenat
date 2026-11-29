<script setup lang="ts">
import utenat from '~~/utenat.config'

useHead({ title: `Add a text · ${utenat.site.name}` })
</script>

<template>
  <div class="app">
    <TopBar :location="`${utenat.mine.title} / Add a text`" />
    <main class="page">
      <PageHead :label="`Utenat · ${utenat.mine.title}`" title="Add a text">A monologue, a poem, a scene: paste it in or choose a plain text file. It gets the same reader, Say it, and drills as a play. It stays in this browser and in your backup files, and is never sent anywhere.</PageHead>
      <Shelf id="text" n="01" title="Your text" byline="Kept exactly: every word, mark, and line break">
        <TextForm />
      </Shelf>
    </main>
  </div>
</template>

<style scoped>
.app { flex: 1 0 auto; display: flex; flex-direction: column; }
.page { padding: var(--s10); max-width: 80rem; display: flex; flex-direction: column; gap: var(--s10); }
@media (max-width: 600px) { .page { padding: var(--s6) var(--s4); } }
</style>
