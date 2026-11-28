<script setup lang="ts">
import utenat from '~~/utenat.config'
import { listTexts, progressFor } from '~/storage/repo'

// The phase 1 library. The plays open once the reader exists (milestone 4).
const library = utenat.libraries.shakespeare
const works = library.works

/** Saved progress per work, read from this browser's storage once the page is open. */
const progress = ref<Record<string, number>>({})
/** Your own texts, from this browser's storage. */
const texts = ref<Awaited<ReturnType<typeof listTexts>>>()
onMounted(async () => {
  const db = useDb()
  texts.value = await listTexts(db)
  const entries = await Promise.all(works.map(async w => [w.slug, (await progressFor(db, `shakespeare/${w.slug}`)).passages] as const))
  progress.value = Object.fromEntries(entries)
})
const caption = (slug: string) => {
  const n = progress.value[slug]
  if (n === undefined) return ''
  return n === 0 ? 'Nothing saved yet' : `${n} ${n === 1 ? 'passage' : 'passages'} saved`
}

useHead({ title: 'Library · Utenat' })
</script>

<template>
  <div class="app">
    <TopBar location="Library" />
    <main class="library">
      <h1 class="label">01 · {{ library.title }}</h1>
      <ol class="works">
        <li v-for="(work, i) in works" :key="work.title" class="work">
          <span class="n">{{ String(i + 1).padStart(2, '0') }}</span>
          <NuxtLink class="title" :to="`/shakespeare/${work.slug}`">{{ work.title }}</NuxtLink>
          <span class="author">{{ work.author }}</span>
          <span class="saved" :data-testid="`progress-${work.slug}`">{{ caption(work.slug) }}</span>
        </li>
      </ol>
      <section aria-labelledby="mine-label">
        <h2 id="mine-label" class="label">02 · {{ utenat.mine.title }}</h2>
        <ol v-if="texts?.length" class="works">
          <li v-for="(t, i) in texts" :key="t.id" class="work">
            <span class="n">{{ String(i + 1).padStart(2, '0') }}</span>
            <NuxtLink class="title" :to="`/mine/${t.id}`">{{ t.title }}</NuxtLink>
            <span class="author">{{ t.author }}</span>
          </li>
        </ol>
        <p v-else-if="texts" class="empty">Anything you want to learn by heart: a monologue, a poem, a speech. It stays in this browser.</p>
        <NuxtLink to="/mine/new" class="addlink">Add a text →</NuxtLink>
      </section>
      <BackupNudge />
      <AddToHomeScreen />
      <p class="tools"><NuxtLink to="/backup">Backup and restore</NuxtLink></p>
      <p class="credit">
        {{ library.credit }}
        <a :href="library.licenseUrl">{{ library.license }}</a>.
      </p>
    </main>
  </div>
</template>

<style scoped>
.app { min-height: 100vh; display: flex; flex-direction: column; }
.library { padding: var(--s10); display: flex; flex-direction: column; gap: var(--s8); max-width: 72rem; }
.label {
  margin: 0; font-family: var(--mono); font-size: var(--fs-label); font-weight: 400;
  color: var(--mu); text-transform: uppercase; letter-spacing: .08em;
}
.works { list-style: none; margin: 0; padding: 0; }
.work {
  display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; align-items: baseline; column-gap: var(--s4);
  padding: var(--s4) 0; border-top: var(--rule-w) solid var(--ru);
}
.work:last-child { border-bottom: var(--rule-w) solid var(--ru); }
.n { font-family: var(--mono); font-size: var(--fs-lineno); color: var(--mu); }
.title { color: var(--fg); text-decoration: none; justify-self: start; }
.title:hover { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 6px; }
.title { font-size: var(--fs-verse); font-weight: 800; font-stretch: 85%; letter-spacing: -.01em; line-height: 1.1; }
.author { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.saved { grid-column: 2 / -1; font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); min-height: 1.3em; }
.empty { margin: var(--s3) 0; color: var(--mu); font-size: 15px; }
.addlink {
  display: inline-flex; align-items: center; min-height: var(--target); margin-top: var(--s4); padding: 0 var(--s4);
  border: var(--rule-w) solid var(--fg); color: var(--fg); text-decoration: none; font-weight: 700;
}
.addlink:hover { background: var(--pn); }
.tools { margin: 0; }
.tools a { color: var(--fg); display: inline-flex; align-items: center; min-height: var(--target); }
.credit { font-size: 13px; color: var(--mu); max-width: 40rem; margin: 0; }
.credit a { color: var(--fg); }
@media (max-width: 600px) {
  .library { padding: var(--s6) var(--s4); }
  .work { grid-template-columns: 28px minmax(0, 1fr); }
  .author { grid-column: 2; }
  .saved { grid-column: 2; }
}
</style>
