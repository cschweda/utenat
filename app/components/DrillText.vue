<script setup lang="ts">
import type { DrillMode, DrillState, HideLevel, View } from '../../core/drill.ts'
import { tokenView } from '../../core/drill.ts'
import type { Row } from '../../core/layout.ts'
import type { Work } from '../../core/work.ts'

const props = defineProps<{
  work: Work
  rows: Row[]
  state: DrillState
  mode: DrillMode
  level: HideLevel
  /** Drill item index for each token index, -1 outside every unit. */
  itemOf: (i: number) => number
  trouble?: ReadonlyMap<number, number>
}>()

interface Tok { i: number, view: View, text: string, cursor?: boolean }

/** The tokens of tokens a..b with how each shows; a cursor after the revealed words of the unit being said (Recite). */
function toks(a: number, b: number): Tok[] {
  const out: Tok[] = []
  const cur = props.state.items[props.state.current]
  for (let i = a; i <= b; i++) {
    const item = props.itemOf(i)
    const view = tokenView(props.work, props.state, props.mode, props.level, item, i)
    // Recite leaves a hidden line empty (the mockup): no boxes, only the cursor.
    out.push({ i, view: props.mode !== 'hide' && view.show === 'hidden' ? { show: 'none' } : view, text: props.work.tokens.text[i]! })
  }
  if (props.mode !== 'hide' && cur && props.state.phase === 'saying' && cur.from >= a && cur.from <= b) {
    // The cursor sits after the last token shown so far in the current unit.
    let at = -1
    out.forEach((t, k) => {
      if (t.i >= cur.from && t.i <= cur.to && t.view.show === 'text') at = k
    })
    const k = at >= 0 ? at : out.findIndex(t => t.i >= cur.from)
    if (k >= 0) out.splice(at >= 0 ? k + 1 : k, 0, { i: -1, view: { show: 'none' }, text: '', cursor: true })
  }
  return out
}

/** Line rows hold the current unit: the one the cursor or Check is on. */
const currentLines = computed(() => {
  const cur = props.state.items[props.state.current]
  if (!cur || props.state.phase === 'done') return new Set<number>()
  const out = new Set<number>()
  for (let i = props.work.lineAt(cur.from); i >= 0 && i < props.work.file.lines.length && props.work.file.lines[i]![3] <= cur.to; i++) out.add(i)
  return out
})

const heat = (line: number) => {
  const step = props.trouble?.get(line)
  return step ? { background: 'var(--mark)', opacity: `var(--heat-${step})` } : undefined
}
</script>

<template>
  <div class="drill">
    <template v-for="row in rows" :key="`${row.type}-${row.from}`">
      <div v-if="row.type === 'speaker' && row.label" class="speaker">{{ row.label }}</div>

      <p v-else-if="row.type === 'stage'" class="sd-row">
        <template v-for="s in row.segments" :key="`${s.from}`">{{ s.text }}</template>
      </p>

      <template v-else-if="row.type === 'verse' || row.type === 'prose'">
        <div
          v-for="p in (row.type === 'verse' ? [row.printed] : row.lines)"
          :key="p.line"
          class="line"
          :class="{ current: currentLines.has(p.line), prose: row.type === 'prose', turned: p.turned, stanza: p.stanza }"
          :style="p.indent ? { '--indent': p.indent } : undefined"
        >
          <span class="lineno">{{ p.anchor }}</span>
          <div class="heat" :style="heat(p.line)" aria-hidden="true" />
          <div class="verse">
            <template v-for="t in toks(work.file.lines[p.line]![3], work.file.lines[p.line]![4])" :key="t.i + (t.cursor ? 'c' : '')">
              <span v-if="t.cursor" class="cursor" role="img" aria-label="your line" />
              <template v-else-if="t.view.show === 'text'">{{ t.text }}</template>
              <span v-else-if="t.view.show === 'muted'" class="mu">{{ t.text }}</span>
              <span v-else-if="t.view.show === 'hidden'" class="hw" aria-hidden="true" :style="{ width: `${t.view.width * 0.55}em` }" />
              <span v-else-if="t.view.show === 'initial'" class="iw" aria-hidden="true">{{ t.view.letter }}<span class="hw" :style="{ width: `${t.view.width * 0.55}em` }" /></span>
            </template>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped>
.drill { --lh: calc(1.35 * var(--line-spacing, 1)); }
.speaker { margin: 24px 0 6px; font-size: 14px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--mu); }
.speaker:first-child { margin-top: 0; }
.sd-row { margin: 10px 0 10px 72px; font-style: italic; color: var(--mu); font-size: calc(18px * var(--text-scale)); line-height: 1.4; }
.line {
  display: grid; grid-template-columns: 44px 12px minmax(0, 1fr); column-gap: var(--s4); align-items: start;
  min-height: 52px; padding: 6px 0; border-top: var(--rule-w) solid var(--ru);
}
.line.current { background: var(--pn); }
.lineno { font-family: var(--mono); font-size: var(--fs-lineno); color: var(--mu); padding-top: 10px; }
.heat { width: 12px; align-self: stretch; }
.verse { font-size: var(--fs-verse); line-height: var(--lh); font-weight: 500; letter-spacing: -.01em; padding: 4px 0 0 1.5em; text-indent: -1.5em; }
.turned .verse { text-align: right; }
.verse { margin-left: calc(var(--indent, 0) * 1.25em); }
.line.stanza { margin-top: 20px; }
.prose .verse { font-size: calc(22px * var(--text-scale)); }
.mu { color: var(--mu); }
/* A hidden word: an empty box about its width. Withheld from screen readers. */
.hw { display: inline-block; height: .9em; margin-right: .2em; border-bottom: 2px solid var(--ol); vertical-align: -.1em; text-indent: 0; }
.iw { white-space: nowrap; }
.iw .hw { margin-left: 1px; }
.cursor { display: inline-block; width: 10px; height: 1em; background: var(--fg); vertical-align: -.15em; margin-left: 2px; }

@media (max-width: 899px) {
  .verse { margin-left: calc(var(--indent, 0) * .75em); }
  .line.stanza { margin-top: 14px; }
  .line { grid-template-columns: 22px 8px minmax(0, 1fr); column-gap: 10px; }
  .lineno { font-size: 12px; }
  .verse { font-size: calc(18px * var(--text-scale)); padding-left: 1em; text-indent: -1em; }
  .prose .verse { font-size: calc(17px * var(--text-scale)); }
  .sd-row { margin-left: 40px; font-size: calc(15px * var(--text-scale)); }
}
@media (prefers-reduced-motion: no-preference) {
  .cursor { animation: blink 1.1s steps(1) infinite; }
}
@keyframes blink { 50% { opacity: 0; } }
</style>
