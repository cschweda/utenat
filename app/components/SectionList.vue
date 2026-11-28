<script setup lang="ts">
import { sectionSlug } from '../../core/layout.ts'
import type { Work } from '../../core/work.ts'

/** A work's sections by title, grouped under its parts when it has them: Paradise Lost's books, Donne's poems. */
const props = defineProps<{ work: Work, current: number, base: string }>()
const emit = defineEmits<{ go: [] }>()

const groups = computed(() => {
  const { sections, sectionTitles = [], partTitles = [] } = props.work.file
  const out: { title: string, items: { title: string, to: string, index: number }[] }[] = []
  sections.forEach((s, index) => {
    const title = partTitles[s[1] - 1] ?? ''
    let g = out[out.length - 1]
    if (!g || g.title !== title) out.push(g = { title, items: [] })
    g.items.push({ title: sectionTitles[index] ?? s[0], to: `${props.base}/${sectionSlug(s[0])}`, index })
  })
  return out
})
</script>

<template>
  <nav aria-label="Contents" class="contents">
    <section v-for="g in groups" :key="g.title" class="group">
      <h2 v-if="g.title" class="part">{{ g.title }}</h2>
      <ol>
        <li v-for="it in g.items" :key="it.to">
          <NuxtLink :to="it.to" class="item" :aria-current="it.index === current ? 'page' : undefined" @click="emit('go')">{{ it.title }}</NuxtLink>
        </li>
      </ol>
    </section>
  </nav>
</template>

<style scoped>
.contents { margin-top: 10px; display: flex; flex-direction: column; gap: var(--s4); max-width: 18rem; }
.part { margin: 0 0 4px; font-family: var(--mono); font-size: 12px; font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
ol { list-style: none; margin: 0; padding: 0; }
.item {
  display: flex; align-items: center; min-height: var(--target); padding: 4px 0 4px 10px;
  border-top: var(--rule-w) solid var(--ru); border-left: 3px solid transparent;
  color: var(--fg); text-decoration: none; font-size: 15px; line-height: 1.25;
}
.item:hover { border-left-color: var(--ol); }
.item[aria-current="page"] { border-left-color: var(--ac); font-weight: 700; }
</style>
