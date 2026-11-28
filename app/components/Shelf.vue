<script setup lang="ts">
/**
 * One numbered section of an internal page, as the library page draws an author: a 2px
 * rule across the page, the name large in a left column (with its number and an optional
 * byline), the content in the right column. Stacks below 900px (docs/UI.md, Internal pages).
 */
defineProps<{ n: string, title: string, byline?: string, id?: string }>()
</script>

<template>
  <section class="shelf" :aria-labelledby="id ? `${id}-h` : undefined" :id="id">
    <header class="who">
      <span class="num">{{ n }}</span>
      <h2 :id="id ? `${id}-h` : undefined" class="name">{{ title }}</h2>
      <p v-if="byline" class="byline">{{ byline }}</p>
    </header>
    <div class="body"><slot /></div>
  </section>
</template>

<style scoped>
.shelf {
  display: grid; grid-template-columns: 17rem minmax(0, 1fr); column-gap: var(--s10);
  padding-top: var(--s6); border-top: 2px solid var(--fg); scroll-margin-top: var(--s6);
}
.who { display: flex; flex-direction: column; gap: 6px; }
.num { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.name { margin: 0; font-size: 36px; font-weight: 800; font-stretch: 85%; letter-spacing: -.03em; line-height: 1; }
.byline { margin: 0; font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.body { display: flex; flex-direction: column; gap: var(--s4); align-items: flex-start; min-width: 0; max-width: 46rem; }
@media (max-width: 899px) {
  .shelf { grid-template-columns: minmax(0, 1fr); row-gap: var(--s4); }
  .name { font-size: 30px; }
}
</style>
