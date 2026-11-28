<script setup lang="ts">
import famous from '~~/libraries/shakespeare/famous.json'
import { findLine } from '../../core/famous.ts'
import type { FamousEntry } from '../../core/famous.ts'
import { lineAnchor } from '../../core/layout.ts'
import type { Work } from '../../core/work.ts'

const props = defineProps<{ work: Work, base: string, slug: string }>()
const emit = defineEmits<{ go: [] }>()

/** The famous passages of this play (libraries/shakespeare/famous.json), with their lines found in the text. */
const items = computed(() => {
  const list = (famous as unknown as Record<string, FamousEntry[]>)[props.slug] ?? []
  return list.flatMap((e) => {
    const i = findLine(props.work, e.scene, e.find)
    if (i < 0) return []
    const n = props.work.file.lines[i]![0]
    return [{ ...e, n, to: `${props.base}/${e.scene}#${lineAnchor(n)}` }]
  })
})
</script>

<template>
  <nav v-if="items.length" aria-label="Famous passages">
    <ul class="famous">
      <li v-for="e in items" :key="e.to">
        <NuxtLink :to="e.to" class="item" @click="emit('go')">
          <span class="title">{{ e.title }}</span>
          <span class="mono">{{ e.n }} · {{ e.who }}</span>
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.famous { list-style: none; margin: 10px 0 0; padding: 0; }
.item {
  display: flex; flex-direction: column; justify-content: center; gap: 2px;
  min-height: var(--target); padding: 6px 0; border-top: var(--rule-w) solid var(--ru);
  color: var(--fg); text-decoration: none;
}
.item:hover .title { text-decoration: underline; text-underline-offset: 3px; }
.title { font-size: 15px; font-weight: 600; line-height: 1.3; }
.mono { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
</style>
