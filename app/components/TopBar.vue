<script setup lang="ts">
defineProps<{ location?: string }>()
</script>

<template>
  <header class="topbar">
    <NuxtLink to="/" class="wordmark">
      <span class="mark" aria-hidden="true" />utenat
    </NuxtLink>
    <nav v-if="location" class="where" aria-label="Location">{{ location }}</nav>
    <span v-else class="where" />
    <NuxtLink to="/settings" class="settings">Settings</NuxtLink>
    <ThemeButton />
  </header>
</template>

<style scoped>
.topbar {
  display: flex; flex-wrap: wrap; align-items: center; gap: var(--s6);
  padding: 20px var(--s10);
  border-bottom: var(--rule-w) solid var(--ru);
}
.wordmark {
  font-weight: 800; font-size: 22px; letter-spacing: -.02em; font-stretch: 112%;
  color: var(--fg); text-decoration: none;
  min-height: var(--target); display: inline-flex; align-items: center;
}
/* The mark: the scene grid's current-scene square, the app's "you are here", filled with
   the accent and outlined in --fg as in the mockups, so it holds in both themes. */
.mark { display: inline-block; width: 18px; height: 18px; margin-right: 10px; background: var(--ac); outline: 2px solid var(--fg); outline-offset: -2px; }
.settings { color: var(--fg); font-family: var(--mono); font-size: 13px; min-height: var(--target); display: inline-flex; align-items: center; text-underline-offset: 4px; }
.settings.router-link-active { text-decoration: underline; text-decoration-thickness: 2px; }
.where { flex-grow: 1; font-family: var(--mono); font-size: 13px; color: var(--mu); }
@media (max-width: 600px) {
  .topbar { padding: var(--s3) var(--s4); gap: var(--s3); }
}
</style>
