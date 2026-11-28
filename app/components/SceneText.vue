<script setup lang="ts">
import type { Gloss } from '~/composables/useGlosses'
import type { PrintedLine, Row, Segment } from '../../core/layout.ts'

export type MenuTarget =
  | { type: 'line', line: number, el: HTMLElement }
  | { type: 'speech', speech: number, el: HTMLElement }

const props = defineProps<{
  rows: Row[]
  target?: string
  speaking?: ReadonlySet<number>
  trouble?: ReadonlyMap<number, number>
  notes?: ReadonlyMap<number, number>
  /** Stress marks (when shown): a stretch of a verse line as words, each with its marks. */
  pieces?: (from: number, to: number) => { text: string, marks?: string }[]
  /** Notes (when shown): a stretch of text as runs, each with its note if it has one. */
  runs?: (from: number, to: number) => { from: number, to: number, text: string, gloss?: Gloss }[]
}>()

/** The trouble-spot bar's style for a line: one of five steps of --mark, or nothing. */
const heat = (line: number) => {
  const step = props.trouble?.get(line)
  return step ? { background: 'var(--mark)', opacity: `var(--heat-${step})` } : undefined
}
const heatLabel = (line: number) => {
  const step = props.trouble?.get(line)
  return step ? `Trouble spot: ${step} of 5` : undefined
}
const emit = defineEmits<{ menu: [MenuTarget], note: [line: number], gloss: [Gloss] }>()
/** A press opens the note; the end of a drag that selected words does not. */
function openGloss(e: MouseEvent, g: Gloss) {
  const sel = window.getSelection()
  if (sel && !sel.isCollapsed) return
  ;(e.currentTarget as HTMLElement).focus()
  emit('gloss', g)
}
/** How many of your notes start on a line (0 for none). */
const noteCount = (line: number) => props.notes?.get(line) ?? 0

const root = ref<HTMLElement>()

const isFifth = (p: PrintedLine) => /^\d+$/.test(p.anchor) && Number(p.anchor) % 5 === 0
const segKey = (s: Segment) => `${s.from}-${s.to}`

function openLine(e: MouseEvent, p: PrintedLine) {
  emit('menu', { type: 'line', line: p.line, el: e.currentTarget as HTMLElement })
}
function openSpeech(e: MouseEvent, speech: number) {
  emit('menu', { type: 'speech', speech, el: e.currentTarget as HTMLElement })
}

// A shared verse line is stepped: each later share starts where the one before it
// ended. Measured on screen, so it holds at any text size and width.
function stepShares() {
  const el = root.value
  if (!el) return
  for (const row of props.rows) {
    if (row.type !== 'verse' || row.printed.sharePrev < 0) continue
    const text = el.querySelector<HTMLElement>(`[data-line="${row.printed.line}"] .t`)
    const prev = el.querySelector<HTMLElement>(`[data-line="${row.printed.sharePrev}"] .t`)
    if (!text || !prev) continue
    text.style.paddingLeft = '0px'
    const offset = prev.getBoundingClientRect().right - text.getBoundingClientRect().left
    // On a narrow screen the first share can end near the edge; cap the step so the
    // second share still fits, rather than running off the screen.
    const room = text.parentElement!.getBoundingClientRect().width * 0.6
    text.style.paddingLeft = `${Math.min(room, Math.max(0, Math.round(offset)) + 6)}px`
  }
}

/**
 * Prose: printed lines can be short enough for two to begin on one row of a wide screen,
 * which would put their numbers on top of each other. They share the margin side by side.
 */
function spreadNumbers() {
  const el = root.value
  if (!el) return
  for (const box of el.querySelectorAll<HTMLElement>('.prose')) {
    const all = [...box.querySelectorAll<HTMLElement>('.pn')]
    for (const n of all) n.style.left = n.style.minWidth = n.style.width = ''
    const gutter = parseFloat(getComputedStyle(box).paddingLeft) || 0
    const tops = all.map(n => n.offsetTop)
    const tall = all.map(n => n.offsetHeight)
    for (let i = 0; i < all.length;) {
      let j = i + 1
      while (j < all.length && tops[j]! < tops[i]! + tall[i]! - 2) j++
      if (j - i > 1) {
        const w = Math.floor(gutter / (j - i))
        for (let k = i; k < j; k++) Object.assign(all[k]!.style, { left: `${(k - i) * w}px`, minWidth: '0', width: `${w}px` })
      }
      i = j
    }
  }
}
function arrange() {
  stepShares()
  spreadNumbers()
}

let observer: ResizeObserver | undefined
onMounted(() => {
  nextTick(arrange)
  observer = new ResizeObserver(() => arrange())
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())
watch(() => [props.rows, props.runs, props.pieces], () => nextTick(arrange))

// Keep the line being read in view, without animation when reduced motion is asked for.
watch(() => props.speaking, (lines) => {
  const first = lines && [...lines][0]
  if (first === undefined) return
  const el = root.value?.querySelector<HTMLElement>(`[data-line="${first}"]`)
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el?.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' })
})
</script>

<template>
  <div ref="root" class="scene">
    <template v-for="row in rows" :key="`${row.type}-${row.from}`">
      <div v-if="row.type === 'speaker' && row.label" class="speaker-row">
        <button
          type="button"
          class="speaker"
          aria-haspopup="menu"
          :aria-label="`${row.label}: speech options`"
          @click="openSpeech($event, row.speech)"
        >
          {{ row.label }}
        </button>
      </div>

      <p v-else-if="row.type === 'stage'" class="sd-row">
        <template v-for="s in row.segments" :key="segKey(s)">
          <span v-if="s.gap" class="gap" role="img" aria-label="a blank the editors left in the text" />
          <template v-else>{{ s.text }}</template>
        </template>
      </p>

      <div
        v-else-if="row.type === 'verse'"
        :id="row.printed.anchor"
        class="line"
        :class="{ turned: row.printed.turned, staged: row.printed.inStage, stanza: row.printed.stanza, target: target === row.printed.anchor, speaking: speaking?.has(row.printed.line) }"
        :style="row.printed.indent ? { '--indent': row.printed.indent } : undefined"
        :data-line="row.printed.line"
      >
        <button
          type="button"
          class="lineno"
          aria-haspopup="menu"
          :aria-label="`Line ${row.printed.anchor}: options`"
          @click="openLine($event, row.printed)"
        >
          {{ row.printed.anchor }}
        </button>
        <div class="heat" :style="heat(row.printed.line)" :role="heatLabel(row.printed.line) ? 'img' : undefined" :aria-label="heatLabel(row.printed.line)" :aria-hidden="heatLabel(row.printed.line) ? undefined : 'true'" />
        <div class="verse">
          <span class="t" :class="{ marked: !!pieces }">
            <template v-for="s in row.printed.segments" :key="segKey(s)">
              <span v-if="s.gap" class="gap" role="img" aria-label="a blank the editors left in the text" />
              <span v-else-if="s.stage" class="sd">{{ s.text }}</span>
              <i v-else-if="s.added" class="added">{{ s.text }}</i>
              <template v-else-if="runs"><template v-for="run in runs(s.from, s.to)" :key="run.from"><span v-if="run.gloss" class="gl" role="button" tabindex="0" aria-haspopup="dialog" @click="openGloss($event, run.gloss)" @keydown.enter.prevent="emit('gloss', run.gloss)" @keydown.space.prevent="emit('gloss', run.gloss)"><RunText :text="run.text" :pieces="pieces?.(run.from, run.to)" /></span><RunText v-else :text="run.text" :pieces="pieces?.(run.from, run.to)" /></template></template>
              <template v-else-if="pieces">
                <template v-for="(pc, k) in pieces(s.from, s.to)" :key="k"><ruby v-if="pc.marks">{{ pc.text }}<rp>(</rp><rt aria-hidden="true">{{ pc.marks }}</rt><rp>)</rp></ruby><template v-else>{{ pc.text }}</template></template>
              </template>
              <template v-else>{{ s.text }}</template>
            </template>
          </span>
          <button v-if="noteCount(row.printed.line)" type="button" class="notemark" :aria-label="`Your ${noteCount(row.printed.line) === 1 ? 'note' : `${noteCount(row.printed.line)} notes`} on line ${row.printed.anchor}`" @click="emit('note', row.printed.line)">note<template v-if="noteCount(row.printed.line) > 1"> {{ noteCount(row.printed.line) }}</template></button>
        </div>
      </div>

      <div v-else-if="row.type === 'prose'" class="prose">
        <p class="ptext">
          <template v-for="(p, k) in row.lines" :key="p.line">
            <template v-if="k > 0">{{ ' ' }}</template>
            <span :id="p.anchor" class="pl" :class="{ target: target === p.anchor, speaking: speaking?.has(p.line) }" :data-line="p.line">
              <button
                type="button"
                class="pn"
                :class="{ quiet: k > 0 && !isFifth(p) }"
                aria-haspopup="menu"
                :aria-label="`Line ${p.anchor}: options`"
                @click="openLine($event, p)"
              >{{ p.anchor }}</button>
              <template v-for="s in p.segments" :key="segKey(s)">
                <span v-if="s.gap" class="gap" role="img" aria-label="a blank the editors left in the text" />
                <span v-else-if="s.stage" class="sd">{{ s.text }}</span>
              <i v-else-if="s.added" class="added">{{ s.text }}</i>
                <template v-else-if="runs"><template v-for="run in runs(s.from, s.to)" :key="run.from"><span v-if="run.gloss" class="gl" role="button" tabindex="0" aria-haspopup="dialog" @click="openGloss($event, run.gloss)" @keydown.enter.prevent="emit('gloss', run.gloss)" @keydown.space.prevent="emit('gloss', run.gloss)">{{ run.text }}</span><template v-else>{{ run.text }}</template></template></template>
                <template v-else>{{ s.text }}</template>
              </template>
              <button v-if="noteCount(p.line)" type="button" class="notemark" :aria-label="`Your ${noteCount(p.line) === 1 ? 'note' : `${noteCount(p.line)} notes`} on line ${p.anchor}`" @click="emit('note', p.line)">note<template v-if="noteCount(p.line) > 1"> {{ noteCount(p.line) }}</template></button>
            </span>
          </template>
        </p>
      </div>
    </template>
  </div>
</template>

<style scoped>
.scene { --lh: calc(1.35 * var(--line-spacing, 1)); }

/* Speaker: 14px, 800, uppercase, tracked (docs/UI.md). The name opens the speech menu. */
.speaker-row { margin: 28px 0 8px; }
.speaker-row:first-child { margin-top: 0; }
.speaker {
  background: none; border: 0; padding: 0; color: var(--fg); cursor: pointer;
  font: inherit; font-size: 14px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase;
  min-height: var(--target);
}
.speaker:hover { text-decoration: underline; text-underline-offset: 4px; }

/* Stage directions: italic, secondary color. */
.sd-row { margin: 12px 0 12px 72px; font-style: italic; color: var(--mu); font-size: calc(18px * var(--text-scale)); line-height: 1.4; }
.sd { font-style: italic; color: var(--mu); }

/* A finger drags down the numbers to highlight lines, so it does not scroll there. */
@media (any-pointer: coarse) { .lineno, .pn { touch-action: pan-x pinch-zoom; -webkit-touch-callout: none; } }

/* Words with a note: a light underline. */
.gl { text-decoration: underline dotted 1px; text-decoration-color: var(--mu); text-underline-offset: 5px; cursor: pointer; }
.gl:hover { text-decoration: underline solid 2px; text-decoration-color: var(--fg); text-underline-offset: 5px; }

/* Words the King James translators added. */
.added { font-style: italic; }

/* Stress marks: drawn above each word (˘ weak, / strong), in the secondary color. */
.t.marked { line-height: calc(var(--lh, 1.35) * 1.6); }
.t ruby { ruby-position: over; }
.t rt { font-family: var(--mono); font-size: 13px; font-weight: 400; color: var(--mu); letter-spacing: .3em; }

/* A line with your notes: a small accent-ruled tag after its words, opening them. */
.notemark {
  margin-left: .5em; padding: 0 6px; vertical-align: .15em; min-height: 24px; min-width: 24px;
  background: transparent; color: var(--fg); border: 0; border-left: 3px solid var(--ac);
  font-family: var(--mono); font-size: 11px; letter-spacing: .04em; text-transform: uppercase; cursor: pointer; text-indent: 0;
}
.notemark:hover { background: var(--pn); }

/* Verse: one ruled row per line: [number 44px] [trouble bar 12px] [text]. */
.line {
  display: grid; grid-template-columns: 44px 12px minmax(0, 1fr); column-gap: var(--s4); align-items: start;
  padding: 6px 0; border-top: var(--rule-w) solid var(--ru);
}
.lineno {
  background: none; border: 0; padding: 0; cursor: pointer; text-align: left;
  font-family: var(--mono); font-size: var(--fs-lineno); color: var(--mu);
  min-height: var(--target); min-width: 44px;
}
.lineno:hover { color: var(--fg); }
.heat { width: 12px; align-self: stretch; }
.verse {
  font-size: var(--fs-verse); line-height: var(--lh); font-weight: 500; letter-spacing: -.01em;
  padding: 4px 0 0 1.5em; text-indent: -1.5em; /* a wrapped line hangs */
}
.turned .verse { text-align: right; }
/* Poems: the source's indentation and stanza breaks. */
.verse { margin-left: calc(var(--indent, 0) * 1.25em); }
.line.stanza { margin-top: 20px; }
.staged .verse { font-style: italic; color: var(--mu); }
.target { background: var(--pn); }
/* The line being read aloud: the panel color, with the bar beside it filled. */
.line.speaking { background: var(--pn); }
.line.speaking .heat { background: var(--mark) !important; opacity: 1 !important; outline: 1px solid var(--ac-outline); outline-offset: -1px; }
.pl.speaking { background: var(--pn); box-shadow: 0 0 0 4px var(--pn); }

/* Prose: a paragraph; numbers sit in the margin every fifth line. */
.prose { position: relative; padding: 10px 0 10px 72px; border-top: var(--rule-w) solid var(--ru); }
.ptext { margin: 0; font-size: var(--fs-verse); line-height: calc(1.45 * var(--line-spacing, 1)); font-weight: 500; letter-spacing: -.01em; }
.pn {
  position: absolute; left: 0; /* top is left to the browser: the row where the line begins */
  background: none; border: 0; padding: 0; cursor: pointer; text-align: left; text-indent: 0;
  font-family: var(--mono); font-size: var(--fs-lineno); font-weight: 400; letter-spacing: 0; color: var(--mu);
  min-width: 44px; min-height: 1.4em; line-height: inherit;
}
.pn.quiet { opacity: 0; }
.pn, .lineno, .speaker { user-select: none; } /* selecting text leaves numbers and speaker names out */
.pn.quiet:focus-visible, .pn:hover { opacity: 1; color: var(--fg); }

/* An editorial blank: an open box where a word is missing. */
.gap { display: inline-block; width: 2.2em; height: .9em; border: var(--rule-w) solid var(--ol); vertical-align: -.05em; }

@media (max-width: 899px) {
  .verse { margin-left: calc(var(--indent, 0) * .75em); }
  .line.stanza { margin-top: 14px; }
  .line { grid-template-columns: 22px 8px minmax(0, 1fr); column-gap: 10px; padding: 9px 0; }
  .lineno { font-size: 12px; min-width: 22px; }
  .verse { font-size: calc(19px * var(--text-scale)); line-height: calc(1.4 * var(--line-spacing, 1)); padding-left: 1em; text-indent: -1em; }
  .prose { padding-left: 40px; }
  .ptext { font-size: calc(19px * var(--text-scale)); }
  .pn { font-size: 12px; min-width: 32px; }
  .sd-row { margin-left: 40px; font-size: calc(16px * var(--text-scale)); }
}
</style>
