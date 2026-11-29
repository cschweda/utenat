<script setup lang="ts">
import utenat from '~~/utenat.config'
import { rangeRows, sectionIndex, sectionName, sectionSlug } from '../../../../../core/layout.ts'
import { isPart, parts as partsOf } from '../../../../../core/rehearse.ts'
import { toStored } from '../../../../../core/ranges.ts'
import type { Work } from '../../../../../core/work.ts'
import { passagesFor, savePassage } from '~/storage/repo'

/** Rehearse (docs/UI.md): a scene with your part taken out of it. The part is in the address. */
const route = useRoute()
const libraryId = computed(() => String(route.params.library))
const workSlug = computed(() => String(route.params.work))
const base = computed(() => `/${libraryId.value}/${workSlug.value}`)
const { info: meta, missing } = useWorkInfo(libraryId, workSlug)
const work = shallowRef<Work>()
const failed = ref(false)
watch(base, async () => {
  work.value = undefined
  failed.value = false
  try {
    work.value = await fetchWork(`${libraryId.value}/${workSlug.value}`)
  }
  catch {
    failed.value = true
  }
}, { immediate: true })
const idx = computed(() => (work.value ? sectionIndex(work.value, String(route.params.section)) : -1))
const section = computed(() => work.value?.file.sections[idx.value])
const range = computed<[number, number] | undefined>(() => (section.value ? [section.value[3], section.value[4]] : undefined))
const parts = computed(() => (work.value && range.value ? partsOf(work.value, range.value[0], range.value[1]) : []))
const part = computed(() => {
  const p = typeof route.query.part === 'string' ? route.query.part : ''
  return parts.value.some(x => x.key === p) ? p : parts.value.length === 1 ? parts.value[0]!.key : ''
})
const name = computed(() => (work.value && section.value ? sectionName(work.value, idx.value) : ''))
/** A text of your own that has no scenes. */
const whole = computed(() => !!meta.value?.mine && (work.value?.file.sections.length ?? 0) < 2)
const notFound = computed(() => failed.value || missing.value || (!!work.value && (!section.value || !parts.value.length)))
useHead(() => ({ title: `Rehearse · ${meta.value?.title ?? ''} · ${utenat.site.name}` }))
function choose(key: string) {
  navigateTo({ path: route.path, query: { part: key } }, { replace: true })
}

const r = useRehearsal(libraryId, work, range, part)
const rows = computed(() => (work.value && range.value ? rangeRows(work.value, range.value[0], range.value[1]) : []))
const itemOf = computed(() => {
  const map = new Map<number, number>()
  r.items.value.forEach((it, k) => {
    for (let i = it.from; i <= it.to; i++) map.set(i, k)
  })
  return (i: number) => map.get(i) ?? -1
})
const announce = ref('')
function line() {
  announce.value = r.line()
}
watch(r.step, () => (announce.value = ''))

// Keep the line being said, or waited for, in the middle of what is in view.
const textEl = ref<HTMLElement>()
watch(() => [r.view.value.current, r.state.value], async () => {
  if (r.state.value === 'ready' || r.state.value === 'over') return
  await nextTick()
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  textEl.value?.querySelector('.line.current')?.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' })
})

/** A passage of the whole scene, learned as this part: the one there is, or a new one. */
async function learn() {
  const w = work.value
  const at = range.value
  if (!w || !at || !part.value) return
  const speaker = w.file.speeches.find(s => s[1] >= at[0] && s[2] <= at[1] && isPart(w, s[0], part.value) && w.file.speakers[s[0]]![1] === parts.value.find(p => p.key === part.value)?.label)?.[0]
  const stored = toStored(w, at[0], at[1])
  const had = (await passagesFor(useDb(), w.file.work.id)).find(p => p.from === stored.from && p.to === stored.to && p.speaker === speaker)
  const row = had ?? await savePassage(useDb(), stored, `${parts.value.find(p => p.key === part.value)!.label}, ${name.value}`, speaker)
  await navigateTo(`${base.value}/learn/${row.id}`)
}

function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || r.state.value === 'ready' || r.state.value === 'over') return
  if ((e.target as HTMLElement).closest('input, textarea, select, [role="dialog"], [contenteditable]')) return
  const k = e.key.toLowerCase()
  if (k === ' ' || k === 'pagedown' || k === 'arrowright') {
    e.preventDefault()
    if (r.state.value === 'paused') r.resume()
    else r.done()
  }
  else if (k === 'l') line()
  else if (k === 'b' || k === 'arrowleft' || k === 'pageup') {
    e.preventDefault()
    r.back()
  }
  else if (k === 'escape') r.pause()
}
// A focused button would also act on Space when the key comes up; stop that, the key is ours.
function onKeyUp(e: KeyboardEvent) {
  if (e.key === ' ' && r.state.value !== 'ready' && r.state.value !== 'over' && !(e.target as HTMLElement).closest('input, textarea, select, [role="dialog"]')) e.preventDefault()
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKeyUp)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('keyup', onKeyUp)
})
const phone = useIsPhone()
const voiceOpen = ref(false)
const { textScale, lineSpacing } = useReaderSettings()
const styleVars = computed(() => ({ '--text-scale': String(textScale.value), '--line-spacing': String(lineSpacing.value) }))
const sceneLink = computed(() => (section.value ? `${base.value}/${sectionSlug(section.value[0])}` : base.value))
</script>

<template>
  <div class="app" :style="styleVars">
    <TopBar :location="notFound ? 'Not found' : meta ? `${meta.title} / ${whole ? '' : `${meta.mine ? name : section?.[0] ?? ''} / `}Rehearse` : ''" />
    <main v-if="notFound" class="missing">
      <h1 class="label">Not found</h1>
      <p>There is no scene to rehearse here. <NuxtLink :to="base">Back to {{ meta?.title ?? 'the library' }}</NuxtLink>.</p>
    </main>
    <div v-else class="cols">
      <main ref="textEl" class="text" :aria-busy="!work">
        <h1 class="title">{{ meta?.title }} <span class="mono">{{ whole ? '' : name }}</span></h1>
        <NuxtLink :to="sceneLink" class="back">← Back to the text</NuxtLink>
        <p v-if="!work" class="mono">Loading…</p>
        <template v-else-if="part">
          <p class="mono hint">Your lines are hidden until you say them.</p>
          <DrillText :work="work" :rows="rows" :state="r.view.value" mode="recite" :level="3" :item-of="itemOf" />
        </template>
        <div class="sr-only" aria-live="polite">{{ announce }}</div>
      </main>
      <aside class="panel" aria-label="Rehearse controls">
        <RehearsePanel v-if="work" :r="r" :parts="parts" :part="part" :phone="phone" @part="choose" @voice="voiceOpen = true" @line="line" @learn="learn" />
      </aside>
    </div>
    <UModal v-if="!phone" v-model:open="voiceOpen" title="Voice" description="Choose the voices and speed.">
      <template #body><VoicePicker :library="libraryId" /></template>
    </UModal>
    <UDrawer v-else v-model:open="voiceOpen" title="Voice" description="Choose the voices and speed.">
      <template #content><div class="sheet"><VoicePicker :library="libraryId" /></div></template>
    </UDrawer>
  </div>
</template>

<style scoped>
.app { flex: 1 0 auto; display: flex; flex-direction: column; }
.cols { display: flex; flex-grow: 1; }
.text { flex: 1 1 auto; min-width: 0; padding: var(--s10); max-width: 64rem; }
.title { margin: 0; font-size: 30px; font-weight: 800; letter-spacing: -.02em; line-height: 1.15; }
.mono { font-family: var(--mono); font-size: var(--fs-label); font-weight: 400; letter-spacing: 0; color: var(--mu); }
.back { display: inline-flex; align-items: center; min-height: var(--target); color: var(--fg); font-size: 14px; }
.hint { margin: 0 0 var(--s4); }
.label { margin: 0; font-family: var(--mono); font-size: var(--fs-label); font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.panel { flex: 0 0 var(--panel-w); align-self: flex-start; position: sticky; top: 0; min-height: 100vh; padding: var(--s10); background: var(--pn); border-left: var(--rule-w) solid var(--ru); margin-left: auto; }
.missing { padding: var(--s10); }
.missing a { color: var(--fg); }
.sheet { padding: var(--s4) var(--s4) var(--s8); max-height: 85vh; overflow-y: auto; }
@media (max-width: 899px) {
  .cols { flex-direction: column; }
  .text { padding: var(--s4); }
  .panel { position: sticky; top: auto; bottom: 0; align-self: stretch; flex: none; min-height: 0; padding: 0; margin: auto 0 0; border-left: 0; border-top: var(--rule-w) solid var(--ru); }
}
</style>
