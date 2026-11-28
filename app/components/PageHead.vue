<script setup lang="ts">
/** An internal page's head, in the library page's style: a mono label, the title large, a lead. */
defineProps<{ label: string, title: string }>()
</script>

<template>
  <header class="head">
    <span class="label">{{ label }}</span>
    <h1 class="title">{{ title }}</h1>
    <p v-if="$slots.default" class="lead"><slot /></p>
  </header>
</template>

<style scoped>
.head { display: flex; flex-direction: column; gap: var(--s3); max-width: 56rem; }
.label { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.title { margin: 0; font-size: 64px; font-weight: 800; font-stretch: 85%; letter-spacing: -.03em; line-height: .95; }
.lead { margin: 0; color: var(--mu); font-size: 18px; line-height: 1.5; max-width: 44rem; }
@media (max-width: 600px) { .title { font-size: 42px; } .lead { font-size: 16px; } }
</style>
