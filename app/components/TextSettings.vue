<script setup lang="ts">
const { textScale, lineSpacing, ranges, step, stressMarks, setStressMarks, scholarlyNotes, setScholarlyNotes } = useReaderSettings()
const pct = (v: number) => `${Math.round(v * 100)}%`
</script>

<template>
  <div class="settings">
    <div class="row" role="group" aria-label="Text size">
      <span class="name">Size</span>
      <button type="button" class="btn" :disabled="textScale <= ranges.textScale.min" @click="step('textScale', -1)">A−<span class="sr-only"> smaller text</span></button>
      <output class="val" aria-live="polite">{{ pct(textScale) }}</output>
      <button type="button" class="btn" :disabled="textScale >= ranges.textScale.max" @click="step('textScale', 1)">A+<span class="sr-only"> larger text</span></button>
    </div>
    <div class="row" role="group" aria-label="Line spacing">
      <span class="name">Spacing</span>
      <button type="button" class="btn" :disabled="lineSpacing <= ranges.lineSpacing.min" @click="step('lineSpacing', -1)">−<span class="sr-only"> tighter line spacing</span></button>
      <output class="val" aria-live="polite">{{ pct(lineSpacing) }}</output>
      <button type="button" class="btn" :disabled="lineSpacing >= ranges.lineSpacing.max" @click="step('lineSpacing', 1)">+<span class="sr-only"> looser line spacing</span></button>
    </div>
    <label class="stress">
      <input type="checkbox" :checked="stressMarks" @change="setStressMarks(($event.target as HTMLInputElement).checked)">
      <span>Stress marks over verse <span class="approx">(˘ weak, / strong; approximate)</span></span>
    </label>
    <label class="stress">
      <input type="checkbox" :checked="scholarlyNotes" @change="setScholarlyNotes(($event.target as HTMLInputElement).checked)">
      <span>Notes on the words <span class="approx">(Shakespeare, where there are some)</span></span>
    </label>
  </div>
</template>

<style scoped>
.settings { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
.row { display: grid; grid-template-columns: 72px var(--target) 56px var(--target); align-items: center; gap: 6px; }
.name, .val { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.val { text-align: center; color: var(--fg); }
.btn {
  min-height: var(--target); background: transparent; color: var(--fg);
  border: var(--rule-w) solid var(--ru); border-radius: var(--radius); font-size: 14px; cursor: pointer;
}
.btn:hover:not(:disabled) { border-color: var(--fg); }
.btn:disabled { color: var(--mu); cursor: default; }
.stress { display: flex; align-items: center; gap: 10px; min-height: var(--target); cursor: pointer; font-size: 14px; }
.stress input { width: 20px; height: 20px; accent-color: var(--ac); }
.approx { color: var(--mu); font-family: var(--mono); font-size: 12px; }
</style>
