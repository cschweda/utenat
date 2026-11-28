<script setup lang="ts">
import { asTheme, otherTheme, themeName, type Theme } from '~/utils/theme'

const colorMode = useColorMode()
const theme = computed<Theme>(() => asTheme(colorMode.value))

function toggleTheme() {
  colorMode.preference = otherTheme(theme.value)
}
</script>

<template>
  <button
    type="button"
    class="theme"
    :aria-label="`Theme: ${themeName[theme]}. Switch to ${themeName[otherTheme(theme)]}`"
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
