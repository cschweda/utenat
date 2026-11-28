<script setup lang="ts">
import { backupDue } from '~/storage/backup'

/** Suggests a backup after meaningful work (utenat.config.ts, backup). Checked when shown. */
const props = defineProps<{ check?: number }>()
const due = ref(false)
const newResults = ref(0)
async function refresh() {
  const r = await backupDue(useDb())
  due.value = r.due
  newResults.value = r.newResults
}
onMounted(refresh)
watch(() => props.check, refresh)
</script>

<template>
  <aside v-if="due" class="nudge" aria-label="Backup">
    <p>
      <template v-if="newResults > 0">{{ newResults }} drill {{ newResults === 1 ? 'result is' : 'results are' }} not in a backup yet.</template>
      <template v-else>Your work is not in a backup yet.</template>
      It lives only in this browser.
    </p>
    <NuxtLink to="/backup" class="go">Back up now →</NuxtLink>
  </aside>
</template>

<style scoped>
.nudge { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s3) var(--s4); border: var(--rule-w) solid var(--ol); padding: var(--s3) var(--s4); }
.nudge p { margin: 0; flex: 1 1 16rem; font-size: 15px; }
.go { min-height: var(--target); display: inline-flex; align-items: center; color: var(--fg); font-weight: 700; }
</style>
