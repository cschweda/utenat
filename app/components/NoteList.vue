<script setup lang="ts">
/** Your notes on a work, in reading order: each opens its note. */
defineProps<{ items: { id: string, line: number, label: string, text: string }[] }>()
const emit = defineEmits<{ open: [line: number] }>()
</script>

<template>
  <ul class="notes">
    <li v-for="it in items" :key="it.id">
      <button type="button" class="item" @click="emit('open', it.line)">
        <span class="mono">{{ it.label }}</span>
        <span class="text">{{ it.text }}</span>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.notes { list-style: none; margin: 10px 0 0; padding: 0; }
.item {
  width: 100%; display: flex; flex-direction: column; gap: 2px; align-items: flex-start; text-align: left;
  min-height: var(--target); padding: 6px 0 6px 10px; background: none; color: var(--fg); cursor: pointer;
  border: 0; border-top: var(--rule-w) solid var(--ru); border-left: 3px solid var(--ac); font: inherit;
}
.item:hover { background: var(--pn); }
.mono { font-family: var(--mono); font-size: 12px; color: var(--mu); }
.text { font-size: 14px; line-height: 1.35; overflow-wrap: anywhere; }
</style>
