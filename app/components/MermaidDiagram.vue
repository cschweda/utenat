<script setup lang="ts">
/**
 * A diagram drawn by Mermaid from fixed source text in this page (never user input), in
 * the site's colors and type, redrawn when the theme changes. Mermaid is loaded only on
 * the page that shows a diagram. `label` describes the diagram for screen readers.
 */
const props = defineProps<{ code: string, label: string }>()
const host = ref<HTMLElement>()
const svg = ref('')
const failed = ref(false)
let seq = 0

async function draw() {
  try {
    const { default: mermaid } = await import('mermaid')
    const css = getComputedStyle(document.documentElement)
    const v = (n: string) => css.getPropertyValue(n).trim()
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      fontFamily: getComputedStyle(document.body).fontFamily,
      themeVariables: {
        background: v('--bg'),
        primaryColor: v('--bg'),
        primaryTextColor: v('--fg'),
        primaryBorderColor: v('--fg'),
        secondaryColor: v('--pn'),
        tertiaryColor: v('--pn'),
        lineColor: v('--mu'),
        textColor: v('--fg'),
        mainBkg: v('--bg'),
        nodeBorder: v('--fg'),
        clusterBkg: v('--pn'),
        clusterBorder: v('--ru'),
        actorBkg: v('--bg'),
        actorBorder: v('--fg'),
        actorTextColor: v('--fg'),
        signalColor: v('--fg'),
        signalTextColor: v('--fg'),
        noteBkgColor: v('--ac'),
        noteTextColor: v('--ai'),
        noteBorderColor: v('--ac'),
        fontSize: '15px',
      },
    })
    const { svg: out } = await mermaid.render(`mmd-${Math.random().toString(36).slice(2)}-${seq++}`, props.code)
    svg.value = out
  }
  catch {
    failed.value = true
  }
}

let observer: MutationObserver | undefined
onMounted(() => {
  draw()
  observer = new MutationObserver(() => draw())
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] })
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <figure class="diagram">
    <!-- The SVG comes from Mermaid in strict mode, from fixed source text in this page. -->
    <div v-if="svg" ref="host" class="svg" role="img" :aria-label="label" v-html="svg" />
    <pre v-else-if="failed" class="fallback">{{ code }}</pre>
    <p v-else class="loading">Drawing the diagram…</p>
    <figcaption>{{ label }}</figcaption>
  </figure>
</template>

<style scoped>
.diagram { margin: 0; width: 100%; display: flex; flex-direction: column; gap: var(--s3); }
.svg { width: 100%; overflow-x: auto; padding: var(--s4); border: var(--rule-w) solid var(--ru); background: var(--bg); }
.svg :deep(svg) { max-width: 100%; height: auto; display: block; margin: 0 auto; }
figcaption { font-family: var(--mono); font-size: 12px; color: var(--mu); line-height: 1.5; }
.fallback { margin: 0; padding: var(--s3); border: var(--rule-w) solid var(--ru); font-family: var(--mono); font-size: 12px; white-space: pre-wrap; }
.loading { margin: 0; font-family: var(--mono); font-size: 12px; color: var(--mu); }
</style>
