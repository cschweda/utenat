<script setup lang="ts">
import { libraries as librariesOnSite } from '~/libraries'
import utenat from '~~/utenat.config'
import { listTexts, progressFor } from '~/storage/repo'

// Every library in utenat.config.ts, in its order, then your own texts.
const libraries = librariesOnSite().map(([id, l]) => ({
  id,
  title: l.title,
  byline: l.byline,
  credit: l.credit,
  license: l.license,
  licenseUrl: l.licenseUrl,
  compact: 'compact' in l,
  groups: grouped((l.works as readonly { slug: string, title: string, author: string, group?: string }[]).map(w => ({ ...w, key: `${id}/${w.slug}` }))),
}))
/** A library's works under their headings (utenat.config.ts, group), numbered straight through. */
function grouped<W extends { group?: string }>(works: readonly W[]): { title: string, works: (W & { n: number })[] }[] {
  const out: { title: string, works: (W & { n: number })[] }[] = []
  works.forEach((w, n) => {
    const title = w.group ?? ''
    if (out.at(-1)?.title !== title) out.push({ title, works: [] })
    out.at(-1)!.works.push({ ...w, n })
  })
  return out
}
const works = libraries.flatMap(l => l.groups.flatMap(g => g.works))
const num = (i: number) => String(i + 1).padStart(2, '0')

/** Saved progress per work, read from this browser's storage once the page is open. */
const progress = ref<Record<string, number>>({})
/** Your own texts, from this browser's storage. */
const texts = ref<Awaited<ReturnType<typeof listTexts>>>()
onMounted(async () => {
  const db = useDb()
  texts.value = await listTexts(db)
  const entries = await Promise.all(works.map(async w => [w.key, (await progressFor(db, w.key)).passages] as const))
  progress.value = Object.fromEntries(entries)
})
const caption = (key: string) => {
  const n = progress.value[key]
  if (n === undefined) return ''
  return n === 0 ? 'Nothing saved yet' : `${n} ${n === 1 ? 'passage' : 'passages'} saved`
}

const textFiles = useTextExport()

useHead({ title: 'Library · Utenat' })
</script>

<template>
  <div class="app">
    <TopBar location="Library" />
    <main class="library">
      <h1 class="sr-only">Library</h1>
      <section v-for="(lib, k) in libraries" :key="lib.id" class="shelf" :aria-labelledby="`lib-${lib.id}`">
        <header class="who">
          <span class="label">{{ num(k) }}</span>
          <h2 :id="`lib-${lib.id}`" class="name">{{ lib.title }}</h2>
          <p class="byline">{{ lib.byline }}</p>
        </header>
        <div class="groups" :class="{ compact: lib.compact }">
          <div v-for="g in lib.groups" :key="g.title" class="group">
            <h3 v-if="g.title" class="gname">{{ g.title }}</h3>
            <ol class="works">
              <li v-for="work in g.works" :key="work.key" class="work">
                <span class="n">{{ num(work.n) }}</span>
                <NuxtLink class="title" :to="`/${work.key}`">{{ work.title }}</NuxtLink>
                <span class="saved" :data-testid="`progress-${work.slug}`">{{ lib.compact && !progress[work.key] ? '' : caption(work.key) }}</span>
              </li>
            </ol>
          </div>
        </div>
      </section>
      <section class="shelf" aria-labelledby="mine-label">
        <header class="who">
          <span class="label">{{ num(libraries.length) }}</span>
          <h2 id="mine-label" class="name">{{ utenat.mine.title }}</h2>
          <p class="byline">Pasted or uploaded; kept in this browser</p>
        </header>
        <div>
        <ol v-if="texts?.length" class="works">
          <li v-for="(t, i) in texts" :key="t.id" class="work">
            <span class="n">{{ String(i + 1).padStart(2, '0') }}</span>
            <NuxtLink class="title" :to="`/mine/${t.id}`">{{ t.title }}</NuxtLink>
            <span class="saved">{{ t.author }}</span>
          </li>
        </ol>
        <p v-else-if="texts" class="empty">Anything you want to learn by heart: a monologue, a poem, a speech. It stays in this browser.</p>
        <p class="mine-actions">
          <NuxtLink to="/mine/new" class="addlink">Add a text →</NuxtLink>
          <button v-if="texts?.length" type="button" class="addlink" @click="textFiles.all()">Save all as files (.zip)</button>
        </p>
        <p class="saved" role="status">{{ textFiles.said.value }}</p>
        </div>
      </section>
      <BackupNudge />
      <AddToHomeScreen />
      <p class="tools"><NuxtLink to="/backup">Backup and restore</NuxtLink></p>
      <p v-for="lib in libraries" :key="lib.id" class="credit">
        {{ lib.credit }}
        <a :href="lib.licenseUrl">{{ lib.license }}</a>.
      </p>
    </main>
  </div>
</template>

<style scoped>
.app { flex: 1 0 auto; display: flex; flex-direction: column; }
.library { padding: var(--s10); display: flex; flex-direction: column; gap: var(--s8); max-width: 80rem; }
/* One shelf per author: a heavy rule, the name large on the left, the works on the right (docs/UI.md, Library). */
.shelf {
  display: grid; grid-template-columns: 17rem minmax(0, 1fr); column-gap: var(--s10);
  padding-top: var(--s6); border-top: 2px solid var(--fg); margin-bottom: var(--s6);
}
.who { display: flex; flex-direction: column; gap: 6px; }
.name { margin: 0; font-size: 44px; font-weight: 800; font-stretch: 85%; letter-spacing: -.03em; line-height: 1; }
.byline { margin: 0; font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.label {
  margin: 0; font-family: var(--mono); font-size: var(--fs-label); font-weight: 400;
  color: var(--mu); text-transform: uppercase; letter-spacing: .08em;
}
.groups { display: flex; flex-direction: column; gap: var(--s8); }
.gname { margin: 0 0 var(--s3); font-size: 20px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
/* A library of many short works (the Bible's books): columns, smaller titles, and a caption only when something is saved. */
.compact .works { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); column-gap: var(--s6); }
.compact .work { grid-template-columns: 32px minmax(0, 1fr); padding: 0; border-bottom: 0; }
.compact .title { font-size: 18px; display: inline-flex; align-items: center; min-height: var(--target); }
.compact .saved { min-height: 0; }
.works { list-style: none; margin: 0; padding: 0; }
.work {
  display: grid; grid-template-columns: 44px minmax(0, 1fr); align-items: baseline; column-gap: var(--s4);
  padding: var(--s4) 0; border-bottom: var(--rule-w) solid var(--ru);
}
.work:first-child { padding-top: 4px; }
.n { font-family: var(--mono); font-size: var(--fs-lineno); color: var(--mu); }
.title { color: var(--fg); text-decoration: none; justify-self: start; }
.title:hover { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 6px; }
.title { font-size: var(--fs-verse); font-weight: 800; font-stretch: 85%; letter-spacing: -.01em; line-height: 1.1; }
.saved { grid-column: 2; font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); min-height: 1.3em; }
.empty { margin: var(--s3) 0; color: var(--mu); font-size: 15px; }
.mine-actions { display: flex; flex-wrap: wrap; gap: 0 var(--s4); margin: 0; }
.addlink {
  display: inline-flex; align-items: center; min-height: var(--target); margin-top: var(--s4); padding: 0 var(--s4);
  border: var(--rule-w) solid var(--fg); color: var(--fg); text-decoration: none; font-weight: 700;
}
button.addlink { background: transparent; font: inherit; font-weight: 700; cursor: pointer; }
.addlink:hover { background: var(--pn); }
.tools { margin: 0; }
.tools a { color: var(--fg); display: inline-flex; align-items: center; min-height: var(--target); }
.credit { font-size: 13px; color: var(--mu); max-width: 40rem; margin: 0; }
.credit a { color: var(--fg); }
@media (max-width: 899px) {
  .shelf { grid-template-columns: minmax(0, 1fr); row-gap: var(--s4); }
  .name { font-size: 36px; }
}
@media (max-width: 600px) {
  .library { padding: var(--s6) var(--s4); }
  .work { grid-template-columns: 28px minmax(0, 1fr); }
}
</style>
