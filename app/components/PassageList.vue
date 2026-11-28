<script setup lang="ts">
import type { PassageSummary } from '~/composables/usePassages'

defineProps<{ passages: PassageSummary[], base: string }>()
const emit = defineEmits<{ go: [] }>()
</script>

<template>
  <ul v-if="passages.length" class="list">
    <li v-for="p in passages" :key="p.row.id">
      <NuxtLink :to="`${base}/learn/${p.row.id}`" class="item" @click="emit('go')">
        <span class="title">{{ p.row.title }}</span>
        <span class="mono">{{ p.span || 'Not found in this edition' }}<template v-if="p.memorized"> · <span class="done">Memorized</span></template></span>
      </NuxtLink>
    </li>
  </ul>
  <p v-else class="empty">Nothing yet. Select some lines and choose Learn this.</p>
</template>

<style scoped>
.list { list-style: none; margin: 10px 0 0; padding: 0; }
.item { display: flex; flex-direction: column; justify-content: center; gap: 2px; min-height: var(--target); padding: 6px 0; border-top: var(--rule-w) solid var(--ru); color: var(--fg); text-decoration: none; }
.item:hover .title { text-decoration: underline; text-underline-offset: 3px; }
.title { font-size: 15px; font-weight: 600; line-height: 1.3; }
.mono { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.done { color: var(--fg); }
.empty { margin: 10px 0 0; font-size: 13px; color: var(--mu); }
</style>
