<script setup lang="ts">
import utenat from '~~/utenat.config'
import type { Chunk } from '../../core/speech.ts'
import type { Work } from '../../core/work.ts'

/**
 * Select-and-listen (utenat.config.ts, voice.sayOnSelect): selecting words in the scene
 * reads exactly them once; this bar, by the selection, repeats them on demand.
 */
const props = defineProps<{ root?: HTMLElement, work?: Work, library: string, meter?: boolean, lexicon?: boolean }>()
const emit = defineEmits<{ learn: [], meaning: [parts: { line: number, text: string }[]], note: [parts: { line: number, text: string }[]], meter: [lines: number[]], look: [text: string] }>()
const meaning = useMeaning()
const sayIt = useSayIt(computed(() => props.library))
const last = shallowRef<Chunk[]>([])
const bar = ref<HTMLElement>()
const pos = ref<{ top: number, left: number }>()

function onSelected() {
  if (!props.root || !props.work) return
  const cs = selectionChunks(props.root, props.work, sayIt.respell)
  if (!cs.length) return
  last.value = cs
  if (sayIt.sayOnSelect.value) sayIt.play(cs)
  place()
  requestAnimationFrame(place) // again after reading scrolls the line into view
}

/** Puts the bar just above the selection, where it is now on screen. */
function place() {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || !sel.rangeCount || !last.value.length) {
    pos.value = undefined
    return
  }
  const r = sel.getRangeAt(0).getBoundingClientRect()
  // Above the selection, wholly on screen, by the bar's own size (it wraps on a phone).
  const w = bar.value?.offsetWidth ?? 0
  const h = bar.value?.offsetHeight ?? 48
  const above = r.top - h - 8
  pos.value = {
    top: above >= 8 ? above : Math.min(window.innerHeight - h - 8, r.bottom + 8),
    left: Math.max(8, Math.min(window.innerWidth - w - 8, r.left)),
  }
  // Measured again once drawn: its size is not known before it first appears.
  if (!bar.value) nextTick(() => bar.value && place())
}

let timer: ReturnType<typeof setTimeout> | undefined
function scheduled() {
  clearTimeout(timer)
  timer = setTimeout(onSelected, 250) // after a drag, or a phone's selection handles, settle
}
/** Only a gesture that ends in the scene text counts: releasing Play or Learn this is not a selection. */
function onPointerUp(e: PointerEvent) {
  if (props.root && e.target instanceof Node && props.root.contains(e.target)) scheduled()
}
function onKeyUp(e: KeyboardEvent) {
  if (e.shiftKey) scheduled() // a selection made with Shift and the arrow keys
}
function onSelectionChange() {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed) pos.value = undefined
}
function onScroll() {
  if (pos.value) place()
}
onMounted(() => {
  document.addEventListener('pointerup', onPointerUp)
  document.addEventListener('keyup', onKeyUp)
  document.addEventListener('selectionchange', onSelectionChange)
  window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerup', onPointerUp)
  document.removeEventListener('keyup', onKeyUp)
  clearTimeout(timer)
  document.removeEventListener('selectionchange', onSelectionChange)
  window.removeEventListener('scroll', onScroll)
})

const preview = computed(() => {
  const t = last.value.map(c => c.text).join(' ')
  return t.length > 40 ? `${t.slice(0, 40)}…` : t
})
</script>

<template>
  <div v-if="pos && last.length" ref="bar" class="selbar" role="toolbar" aria-label="Selection" :style="{ top: `${pos.top}px`, left: `${pos.left}px` }">
    <button type="button" class="b" @pointerdown.prevent @click="sayIt.play(last)">Listen again<span class="sr-only">: {{ preview }}</span></button>
    <button v-if="meaning.on.value" type="button" class="b" @pointerdown.prevent @click="emit('meaning', last.map(c => ({ line: c.lines[0]!, text: c.text })))">{{ utenat.meaning.label }}</button>
    <button type="button" class="b" @pointerdown.prevent @click="emit('note', last.map(c => ({ line: c.lines[0]!, text: c.text })))">Note</button>
    <button v-if="lexicon" type="button" class="b" @pointerdown.prevent @click="emit('look', last.map(c => c.text).join(' '))">Look up</button>
    <button v-if="meter" type="button" class="b" @pointerdown.prevent @click="emit('meter', last.flatMap(c => c.lines))">Meter</button>
    <button type="button" class="b learn" @pointerdown.prevent @click="emit('learn')">Learn this</button>
  </div>
</template>

<style scoped>
.selbar { position: fixed; z-index: 50; display: flex; gap: 0; background: var(--pn); border: var(--rule-w) solid var(--ol); }
@media (max-width: 599px) { .selbar { max-width: calc(100vw - 16px); flex-wrap: wrap; } }
.b { min-height: var(--target); padding: 0 var(--s4); background: transparent; color: var(--fg); border: 0; font: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
.b + .b { border-left: var(--rule-w) solid var(--ru); }
.b:hover { background: var(--bg); }
.learn { background: var(--ac); color: var(--ai); }
.learn:hover { background: var(--ac); }
</style>
