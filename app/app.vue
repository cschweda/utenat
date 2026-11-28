<script setup lang="ts">
import { themeColor, type Theme } from '~/utils/theme'

const colorMode = useColorMode()
const theme = computed<Theme>(() => (colorMode.value === 'light' ? 'light' : 'dark'))

// One theme-color tag that follows the app's own theme, which the user sets in the app.
useHead({ meta: [{ name: 'theme-color', content: () => themeColor[theme.value] }] })
</script>

<template>
  <UApp>
    <NuxtPage />
  </UApp>
</template>
