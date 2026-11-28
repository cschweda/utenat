<script setup lang="ts">
import { lineLabel } from '../../core/layout.ts'
import { describeMeter, summarizeMeter, summarySentence } from '../../core/meter.ts'
import type { LineMeter } from '../../core/meter.ts'
import { showMarks } from '../../core/scansion.ts'
import type { Work } from '../../core/work.ts'

/** The meter of a line, a speech, a selection, or a whole section: the sum, then each line. */
const props = defineProps<{ work: Work, judged: { lines: number[], meter: LineMeter }[], syllables: (line: number) => { token: number, marks: string }[] | undefined }>()
const open = defineModel<boolean>('open', { required: true })
const phone = useIsPhone()
const UModal = resolveComponent('UModal')
const UDrawer = resolveComponent('UDrawer')
const sum = computed(() => summarySentence(summarizeMeter(props.judged.map(j => j.meter))))
const words = (line: number) => (props.syllables(line) ?? []).map(x => ({ text: props.work.tokens.text[x.token]!, marks: x.marks ? showMarks(x.marks) : '' }))
</script>

<template>
  <component :is="phone ? UDrawer : UModal" v-model:open="open" title="Meter" description="What the lines are in, judged from their stress marks.">
    <template #body>
      <div class="meter">
        <p class="sum">{{ sum }}</p>
        <p class="note">Approximate. The marks come from a pronouncing dictionary and a fitted pattern, and a good reader may hear a line differently. You can change any line's marks from its menu, and its meter follows. <NuxtLink to="/meter" @click="open = false">How meter works</NuxtLink></p>
        <ol class="lines" tabindex="0" aria-label="Lines">
          <li v-for="j in judged" :key="j.lines[0]">
            <p class="what">{{ lineLabel(work, j.lines[0]!) }}<template v-if="j.lines.length > 1">–{{ lineLabel(work, j.lines[j.lines.length - 1]!).split('.').pop() }}, one shared line</template>: {{ describeMeter(j.meter) }}</p>
            <p v-for="l in j.lines" :key="l" class="verse"><template v-for="(w, k) in words(l)" :key="k"><ruby v-if="w.marks">{{ w.text }}<rp>(</rp><rt aria-hidden="true">{{ w.marks }}</rt><rp>)</rp></ruby><template v-else>{{ w.text }}</template>{{ ' ' }}</template></p>
          </li>
        </ol>
      </div>
    </template>
  </component>
</template>

<style scoped>
.meter { display: flex; flex-direction: column; gap: var(--s3); }
.meter p { margin: 0; }
.sum { font-size: 20px; font-weight: 700; line-height: 1.35; }
.note { color: var(--mu); font-size: 14px; line-height: 1.5; }
.note a { color: var(--fg); }
.lines { list-style: none; margin: 0; padding: 0; max-height: 50vh; overflow-y: auto; }
.lines li { padding: 10px 0; border-top: var(--rule-w) solid var(--ru); }
.what { font-family: var(--mono); font-size: 12px; color: var(--mu); line-height: 1.5; }
.verse { font-size: 18px; line-height: 2; }
rt { font-family: var(--mono); font-size: 12px; color: var(--mu); letter-spacing: .3em; }
</style>
