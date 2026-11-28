<script setup lang="ts">
defineProps<{ location?: string }>()

/** The site's pages, in the order the bar shows them. */
const links = [
  { to: '/meter', label: 'Meter' },
  { to: '/security', label: 'Security' },
  { to: '/technical', label: 'Technical' },
  { to: '/settings', label: 'Settings' },
]

// Below 760px the links and the theme button fold into a menu (docs/UI.md, Top bar).
const open = ref(false)
const route = useRoute()
watch(() => route.fullPath, () => (open.value = false))
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    open.value = false
    document.getElementById('menu-button')?.focus()
  }
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <header class="topbar">
    <NuxtLink to="/" class="wordmark">
      <span class="mark" aria-hidden="true" />utenat
    </NuxtLink>
    <nav v-if="location" class="where" aria-label="Location">{{ location }}</nav>
    <span v-else class="where" />

    <nav class="site wide" aria-label="Site">
      <NuxtLink v-for="l in links" :key="l.to" :to="l.to" class="navlink">{{ l.label }}</NuxtLink>
      <ThemeButton />
    </nav>

    <button
      id="menu-button"
      type="button"
      class="menu-button narrow"
      :aria-expanded="open"
      aria-controls="site-menu"
      @click="open = !open"
    >
      <span class="bars" aria-hidden="true"><i /><i /><i /></span>
      <span>{{ open ? 'Close' : 'Menu' }}</span>
    </button>
    <nav v-show="open" id="site-menu" class="menu narrow" aria-label="Site">
      <NuxtLink v-for="l in links" :key="l.to" :to="l.to" class="menulink">{{ l.label }}</NuxtLink>
      <div class="menutheme"><ThemeButton /></div>
    </nav>
  </header>
</template>

<style scoped>
.topbar {
  position: relative;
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
.where { flex-grow: 1; font-family: var(--mono); font-size: 13px; color: var(--mu); }
.site { display: flex; align-items: center; gap: var(--s6); }
.navlink { color: var(--fg); font-family: var(--mono); font-size: 13px; min-height: var(--target); display: inline-flex; align-items: center; text-underline-offset: 4px; }
.navlink.router-link-active { text-decoration: underline; text-decoration-thickness: 2px; }

.menu-button {
  display: inline-flex; align-items: center; gap: 10px; min-height: var(--target); padding: 0 14px;
  background: transparent; color: var(--fg); border: var(--rule-w) solid var(--ol);
  font-family: var(--mono); font-size: 13px; cursor: pointer;
}
.bars { display: inline-flex; flex-direction: column; gap: 4px; }
.bars i { display: block; width: 18px; height: 2px; background: var(--fg); }
.menu {
  position: absolute; z-index: 60; top: 100%; left: 0; right: 0;
  display: flex; flex-direction: column; padding: var(--s2) var(--s4) var(--s4);
  background: var(--bg); border-bottom: 2px solid var(--fg);
}
.menulink {
  display: flex; align-items: center; min-height: 56px; border-top: var(--rule-w) solid var(--ru);
  color: var(--fg); text-decoration: none; font-size: 24px; font-weight: 800; letter-spacing: -.02em;
}
.menulink.router-link-active { border-left: 3px solid var(--ac); padding-left: 10px; }
.menutheme { border-top: var(--rule-w) solid var(--ru); padding-top: var(--s3); }

.narrow { display: none; }
@media (max-width: 759px) {
  .wide { display: none; }
  .menu-button.narrow { display: inline-flex; }
  .menu.narrow { display: flex; }
  .menu.narrow[style*="display: none"] { display: none; }
}
@media (max-width: 600px) {
  .topbar { padding: var(--s3) var(--s4); gap: var(--s3); }
}
</style>
