<script setup lang="ts">
import { asTheme, themeColor, type Theme } from '~/utils/theme'

const colorMode = useColorMode()
const theme = computed<Theme>(() => asTheme(colorMode.value))

// One theme-color tag that follows the app's own theme, which the user sets in the app.
useHead({ meta: [{ name: 'theme-color', content: () => themeColor[theme.value] }] })
</script>

<template>
  <UApp>
    <div class="shell">
      <NuxtPage />
      <SiteFooter />
    </div>
  </UApp>
</template>

<style scoped>
/* The page, then the bottom bar: the bar sits at the foot of a short page. */
.shell { min-height: 100vh; display: flex; flex-direction: column; }
</style>
