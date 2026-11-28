<script setup lang="ts">
/** A run of verse: its words, each under its stress marks when those are shown. */
defineProps<{ text: string, pieces?: { text: string, marks?: string }[] }>()
</script>

<template>
  <template v-if="pieces"><template v-for="(pc, k) in pieces" :key="k"><ruby v-if="pc.marks">{{ pc.text }}<rp>(</rp><rt aria-hidden="true">{{ pc.marks }}</rt><rp>)</rp></ruby><template v-else>{{ pc.text }}</template></template></template><template v-else>{{ text }}</template>
</template>

<style scoped>
ruby { ruby-position: over; }
rt { font-family: var(--mono); font-size: 13px; font-weight: 400; color: var(--mu); letter-spacing: .3em; }
</style>
