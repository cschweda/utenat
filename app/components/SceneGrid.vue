<script setup lang="ts">
import type { Section } from '../../core/schema.ts'
import { sectionNameOf, sectionSlug } from '../../core/layout.ts'

const props = defineProps<{ sections: readonly Section[], current: number, base: string }>()

/** One row per act, one square per scene; a prologue or epilogue sits in its act's row. */
const acts = computed(() => {
  const rows = new Map<number, { section: Section, index: number }[]>()
  props.sections.forEach((section, index) => {
    const row = rows.get(section[1]) ?? []
    row.push({ section, index })
    rows.set(section[1], row)
  })
  return [...rows.entries()]
})

const name = (s: Section) => (/^\d+\.\d+$/.test(s[0]) ? `Act ${s[1]}, scene ${s[2]}` : sectionNameOf(s))
/** Act 0 is what comes before the play: a prologue or an induction. */
</script>

<template>
  <nav class="acts" aria-label="Scenes">
    <div v-for="[act, scenes] in acts" :key="act" class="act">
      <span aria-hidden="true">{{ act || '–' }}</span>
      <NuxtLink
        v-for="{ section, index } in scenes"
        :key="section[0]"
        :to="`${base}/${sectionSlug(section[0])}`"
        class="scene"
        :aria-label="name(section)"
        :aria-current="index === current ? 'page' : undefined"
      />
    </div>
  </nav>
</template>

<style scoped>
.acts { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
/* One row per act. The rail has a fixed width (no layout shift), so a long act wraps rather than squeezing its squares. */
.act { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 0; }
.act > span { font-family: var(--mono); font-size: 12px; width: 16px; margin-right: 10px; color: var(--mu); }
.scene { flex: none; width: 24px; height: 24px; display: block; border: var(--rule-w) solid var(--ol); margin-right: 4px; }
.scene:hover { border-color: var(--fg); }
.scene[aria-current="page"] { background: var(--ac); outline: 2px solid var(--fg); outline-offset: -2px; }
</style>
