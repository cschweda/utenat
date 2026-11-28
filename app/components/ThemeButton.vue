<script setup lang="ts">
import { otherTheme, type Theme } from '~/utils/theme'

const colorMode = useColorMode()
const theme = computed<Theme>(() => (colorMode.value === 'light' ? 'light' : 'dark'))

function toggleTheme() {
  colorMode.preference = otherTheme(theme.value)
}
</script>

<template>
  <button
    type="button"
    class="theme"
    :aria-label="`Theme: ${theme}. Switch to ${otherTheme(theme)}`"
    @click="toggleTheme"
  >
    Theme
  </button>
</template>

<style scoped>
.theme {
  min-height: var(--target); padding: 0 var(--s4);
  background: transparent; color: var(--mu);
  border: var(--rule-w) solid var(--ru); border-radius: var(--radius);
  font-family: var(--mono); font-size: var(--fs-label); cursor: pointer;
}
.theme:hover { color: var(--fg); }
</style>
