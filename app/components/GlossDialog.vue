<script setup lang="ts">
import type { NotesFile } from '../../scripts/yale.ts'
import type { Gloss } from '~/composables/useGlosses'
import { lineLabel } from '../../core/layout.ts'
import type { Work } from '../../core/work.ts'

/** A note from the Yale Shakespeare, or every note on a line or speech. */
const props = defineProps<{ work: Work, glosses: Gloss[], source: NotesFile['source'] }>()
const open = defineModel<boolean>('open', { required: true })
const phone = useIsPhone()
const UModal = resolveComponent('UModal')
const UDrawer = resolveComponent('UDrawer')
const shown = (g: Gloss) => props.work.text(g.from, g.to)
</script>

<template>
  <component :is="phone ? UDrawer : UModal" v-model:open="open" :title="glosses.length > 1 ? 'Notes' : 'Note'" description="An editor’s note on these words.">
    <template #body>
      <div class="notes">
        <dl class="list" :tabindex="glosses.length > 3 ? 0 : undefined" aria-label="Notes">
          <div v-for="g in glosses" :key="`${g.from}-${g.to}`">
            <dt><span class="mono">{{ lineLabel(work, work.lineAt(g.from)) }}</span> {{ shown(g) }}</dt>
            <dd v-if="g.text" class="gloss">{{ g.text }}</dd>
            <dd v-if="g.note" class="long">{{ g.note }}</dd>
          </div>
        </dl>
        <p class="mono credit"><cite>{{ source.title }}</cite>, edited by {{ source.editor }} (Yale, {{ source.year }}), as transcribed at <a :href="source.url" target="_blank" rel="noopener noreferrer">Wikisource</a>, <a :href="source.licenseUrl" target="_blank" rel="noopener noreferrer">{{ source.license }}</a>; converted for Utenat. An editor’s view from {{ source.year }}: some readings have changed since.</p>
        <p v-if="source.usOnly" class="mono credit">In the public domain in the United States; these notes may still be under copyright in other countries, including the United Kingdom and the European Union.</p>
      </div>
    </template>
  </component>
</template>

<style scoped>
.notes { display: flex; flex-direction: column; gap: var(--s3); }
.list { margin: 0; max-height: 55vh; overflow-y: auto; }
.list > div + div { margin-top: var(--s3); padding-top: var(--s3); border-top: var(--rule-w) solid var(--ru); }
dt { font-size: 20px; font-weight: 800; overflow-wrap: anywhere; }
dd { margin: 6px 0 0; line-height: 1.5; overflow-wrap: anywhere; }
.gloss { font-size: 18px; }
.mono { font-family: var(--mono); font-size: 12px; font-weight: 400; color: var(--mu); line-height: 1.5; }
.credit { margin: 0; }
.credit a { color: var(--fg); }
</style>
