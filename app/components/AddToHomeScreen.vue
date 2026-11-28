<script setup lang="ts">
import { shouldSuggestHomeScreen } from '~/utils/homeScreen'

const show = ref(false)
onMounted(() => {
  const nav = navigator as Navigator & { standalone?: boolean }
  show.value = shouldSuggestHomeScreen({
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints,
    standalone: nav.standalone,
  })
})
</script>

<template>
  <section v-if="show" class="note" aria-labelledby="home-screen-title">
    <div id="home-screen-title" class="label">Add to Home Screen</div>
    <p>
      On an iPhone or iPad, Safari deletes this site's saved progress after seven days without a visit.
      An app on the Home Screen keeps it. Tap Share, then Add to Home Screen.
    </p>
    <p>
      The Home Screen app keeps its own storage, separate from this Safari tab. Start using it from the
      Home Screen, or move your work across with Backup and Restore.
    </p>
  </section>
</template>

<style scoped>
.note { border: var(--rule-w) solid var(--ol); padding: var(--s4) var(--s6); max-width: 40rem; }
.note p { margin: var(--s2) 0 0; }
</style>
