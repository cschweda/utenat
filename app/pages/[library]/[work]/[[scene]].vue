<script setup lang="ts">
import utenat from '~~/utenat.config'
import { sectionIndex, sectionRows, sectionSlug } from '../../../../core/layout.ts'
import type { Work } from '../../../../core/work.ts'
import type { MenuTarget } from '~/components/SceneText.vue'

const route = useRoute()
const libraryId = computed(() => String(route.params.library))
const workSlug = computed(() => String(route.params.work))
const workId = computed(() => `${libraryId.value}/${workSlug.value}`)
const library = computed(() => (utenat.libraries as Record<string, (typeof utenat.libraries)['shakespeare']>)[libraryId.value])
const meta = computed(() => library.value?.works.find(w => w.slug === workSlug.value))
const base = computed(() => `/${libraryId.value}/${workSlug.value}`)

const work = shallowRef<Work>()
const failed = ref(false)

watch(workId, async (id) => {
  work.value = undefined
  failed.value = false
  if (!meta.value) {
    failed.value = true
    return
  }
  try {
    work.value = await fetchWork(id)
  }
  catch {
    failed.value = true
  }
}, { immediate: true })

const sectionIdx = computed(() => {
  if (!work.value) return -1
  const slug = route.params.scene ? String(route.params.scene) : sectionSlug(work.value.file.sections[0]![0])
  return sectionIndex(work.value, slug)
})
const section = computed(() => (work.value && sectionIdx.value >= 0 ? work.value.file.sections[sectionIdx.value] : undefined))
const rows = computed(() => (work.value && sectionIdx.value >= 0 ? sectionRows(work.value, sectionIdx.value) : []))
const notFound = computed(() => failed.value || (!!work.value && sectionIdx.value < 0))

const sceneName = computed(() => {
  const s = section.value
  if (!s) return ''
  return s[2] === 0 ? s[0] : `Act ${s[1]}, Scene ${s[2]}`
})
const numeral = computed(() => section.value?.[0] === 'Epilogue' ? 'Epi.' : section.value?.[0] === 'Prologue' ? 'Pro.' : section.value?.[0] ?? '')
const neighbor = (d: -1 | 1) => {
  const s = work.value?.file.sections[sectionIdx.value + d]
  return s ? { label: s[0], to: `${base.value}/${sectionSlug(s[0])}` } : undefined
}
const prev = computed(() => neighbor(-1))
const next = computed(() => neighbor(1))

useHead(() => ({ title: meta.value ? `${meta.value.title}${section.value ? ` ${section.value[0]}` : ''} · ${utenat.site.name}` : utenat.site.name }))

// Open a /…/1.7#64 link at line 64, once the scene is drawn.
const target = computed(() => decodeURIComponent(route.hash.replace(/^#/, '')))
watch([rows, target], async () => {
  if (!rows.value.length) return
  await nextTick()
  if (target.value) document.getElementById(target.value)?.scrollIntoView({ block: 'center' })
  else window.scrollTo({ top: 0 })
}, { flush: 'post' })

// ---- Text settings ----------------------------------------------------------------
const { textScale, lineSpacing } = useReaderSettings()
const styleVars = computed(() => ({ '--text-scale': String(textScale.value), '--line-spacing': String(lineSpacing.value) }))

// ---- The line and speech menu: a popover on desktop, a sheet on the phone ------------
const phone = useIsPhone()
const menu = ref<MenuTarget>()
const menuOpen = ref(false)
const sheetOpen = ref(false)
const scenesOpen = ref(false)
let opener: HTMLElement | undefined

function openMenu(t: MenuTarget) {
  opener = t.el
  menu.value = t
  if (phone.value) sheetOpen.value = true
  else menuOpen.value = true
}
function closeMenu() {
  menuOpen.value = false
  sheetOpen.value = false
}
watch([menuOpen, sheetOpen], ([a, b]) => {
  if (!a && !b) nextTick(() => opener?.focus())
})
const reference = computed(() => (menu.value ? menu.value.el : undefined))

const toast = useToast()
const menuTitle = computed(() => {
  const t = menu.value
  const w = work.value
  if (!t || !w) return ''
  if (t.type === 'line') return `Line ${w.file.lines[t.line]![0]}`
  return `${w.file.speakers[w.file.speeches[t.speech]![0]]![1] || 'Speech'}, speech`
})
function textFor(t: MenuTarget): string {
  const w = work.value!
  if (t.type === 'line') {
    const l = w.file.lines[t.line]!
    return w.text(l[3], l[4])
  }
  const [, from, to] = w.file.speeches[t.speech]!
  return w.file.lines.filter(l => l[3] >= from && l[4] <= to).map(l => w.text(l[3], l[4])).join('\n')
}
function linkFor(t: MenuTarget): string {
  const w = work.value!
  const at = t.type === 'line' ? w.file.lines[t.line]! : w.file.lines.find(l => l[3] >= w.file.speeches[t.speech]![1])!
  const anchor = at[0].slice(at[0].lastIndexOf('.') + 1)
  return `${location.origin}${base.value}/${sectionSlug(section.value![0])}#${anchor}`
}
async function copy(what: 'text' | 'link') {
  const t = menu.value
  if (!t) return
  closeMenu()
  try {
    await navigator.clipboard.writeText(what === 'text' ? textFor(t) : linkFor(t))
    toast.add({ title: what === 'text' ? 'Text copied' : 'Link copied', duration: 2500 })
  }
  catch {
    toast.add({ title: 'Could not copy', description: 'This browser did not allow it.', duration: 4000 })
  }
}
const menuItems = computed(() => {
  const what = menu.value?.type === 'speech' ? 'speech' : 'line'
  return [
    { label: `Copy this ${what}`, action: () => copy('text') },
    { label: `Copy a link to this ${what}`, action: () => copy('link') },
  ]
})
</script>

<template>
  <div class="app" :style="styleVars">
    <!-- Desktop top bar -->
    <TopBar class="desk-only" :location="meta ? `${library?.title} / ${meta.title}${section ? ` / ${section[0]}` : ''}` : 'Not found'" />

    <!-- Phone top bar: the scene numeral opens the scene sheet -->
    <header class="phonebar phone-only">
      <button v-if="section" type="button" class="pnum" @click="scenesOpen = true">{{ numeral }}<span class="sr-only">, {{ sceneName }}. Choose a scene</span></button>
      <div class="ptitle">
        <NuxtLink to="/" class="pplay">{{ meta?.title ?? 'utenat' }}</NuxtLink>
        <div class="mono">{{ sceneName }}</div>
      </div>
      <ThemeButton />
    </header>

    <main v-if="notFound" class="missing">
      <h1 class="label">Not found</h1>
      <p>There is no such play or scene. <NuxtLink to="/">Back to the library</NuxtLink>.</p>
    </main>

    <div v-else class="cols">
      <aside class="rail desk-only" aria-label="Scene and settings">
        <div>
          <div class="label">{{ section && section[2] === 0 ? 'Part' : 'Act · Scene' }}</div>
          <div class="numeral" aria-hidden="true">{{ numeral }}</div>
        </div>
        <div v-if="work">
          <div class="label">The play, by scene</div>
          <SceneGrid :sections="work.file.sections" :current="sectionIdx" :base="base" />
        </div>
        <div>
          <div class="label">Text</div>
          <TextSettings />
        </div>
      </aside>

      <main class="text" :aria-busy="!work">
        <h1 class="sr-only">{{ meta?.title }}, {{ sceneName }}</h1>
        <p v-if="!work" class="mono loading">Loading {{ meta?.title }}…</p>
        <SceneText v-else :rows="rows" :target="target" @menu="openMenu" />

        <nav v-if="work" class="pager" aria-label="Scenes before and after">
          <NuxtLink v-if="prev" :to="prev.to" class="pg">← {{ prev.label }}</NuxtLink>
          <span v-else />
          <NuxtLink v-if="next" :to="next.to" class="pg">{{ next.label }} →</NuxtLink>
        </nav>
        <p v-if="work && library" class="credit">{{ library.credit }} <a :href="library.licenseUrl">{{ library.license }}</a>.</p>
      </main>
    </div>

    <!-- Desktop: one menu for the whole scene, anchored to the line number or speaker activated -->
    <UPopover v-model:open="menuOpen" :reference="reference" :content="{ side: 'right', align: 'start', sideOffset: 8 }">
      <template #content>
        <div class="menu" role="menu" :aria-label="menuTitle">
          <div class="label menu-title">{{ menuTitle }}</div>
          <button v-for="item in menuItems" :key="item.label" type="button" role="menuitem" class="mi" @click="item.action()">{{ item.label }}</button>
        </div>
      </template>
    </UPopover>

    <!-- Phone: the same menu as a sheet from the bottom -->
    <UDrawer v-model:open="sheetOpen" :title="menuTitle" :description="'Actions for ' + menuTitle">
      <template #content>
        <div class="sheet" role="menu" :aria-label="menuTitle">
          <div class="label menu-title">{{ menuTitle }}</div>
          <button v-for="item in menuItems" :key="item.label" type="button" role="menuitem" class="mi" @click="item.action()">{{ item.label }}</button>
        </div>
      </template>
    </UDrawer>

    <!-- Phone: the scene grid and text settings, from the numeral -->
    <UDrawer v-model:open="scenesOpen" title="Scenes" description="Choose a scene, or change the text size.">
      <template #content>
        <div class="sheet">
          <div class="label">The play, by scene</div>
          <SceneGrid v-if="work" :sections="work.file.sections" :current="sectionIdx" :base="base" @click="scenesOpen = false" />
          <div class="label sheet-gap">Text</div>
          <TextSettings />
        </div>
      </template>
    </UDrawer>
  </div>
</template>

<style scoped>
.app { min-height: 100vh; display: flex; flex-direction: column; }
.cols { display: flex; flex-grow: 1; }
.rail { flex: 0 0 auto; min-width: var(--rail-w); padding: var(--s10) var(--s8); border-right: var(--rule-w) solid var(--ru); display: flex; flex-direction: column; gap: var(--s8); }
.text { flex: 1 1 auto; min-width: 0; padding: var(--s10); max-width: 64rem; }
.label { margin: 0; font-family: var(--mono); font-size: var(--fs-label); font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.mono { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.numeral { font-size: var(--fs-numeral); line-height: .9; font-weight: 800; font-stretch: 80%; letter-spacing: -.04em; margin-top: var(--s2); }
.loading { padding: var(--s8) 0; }
.pager { display: flex; justify-content: space-between; margin-top: var(--s8); padding-top: var(--s4); border-top: var(--rule-w) solid var(--ru); }
.pg { font-family: var(--mono); font-size: 14px; color: var(--fg); text-decoration: none; min-height: var(--target); display: inline-flex; align-items: center; padding: 0 var(--s3); border: var(--rule-w) solid var(--ru); }
.pg:hover { border-color: var(--fg); }
.credit { font-size: 13px; color: var(--mu); margin: var(--s8) 0 0; max-width: 40rem; }
.credit a { color: var(--fg); }
.missing { padding: var(--s10); }
.missing a { color: var(--fg); }

.menu { min-width: 240px; padding: var(--s2) 0; background: var(--pn); border: var(--rule-w) solid var(--ol); }
.menu-title { padding: var(--s2) var(--s4); }
.mi {
  display: block; width: 100%; text-align: left; min-height: var(--target); padding: 0 var(--s4);
  background: none; border: 0; color: var(--fg); font: inherit; font-size: 15px; cursor: pointer;
}
.mi:hover, .mi:focus-visible { background: var(--ac); color: var(--ai); outline: none; }
.sheet { padding: var(--s4) var(--s4) var(--s8); }
.sheet .mi { border-top: var(--rule-w) solid var(--ru); min-height: 56px; }
.sheet-gap { margin-top: var(--s6); }

.phonebar { display: none; align-items: center; gap: var(--s3); padding: var(--s3) var(--s4); border-bottom: var(--rule-w) solid var(--ru); }
.pnum { background: none; border: 0; padding: 0; color: var(--fg); cursor: pointer; font-size: 44px; line-height: .9; font-weight: 800; font-stretch: 80%; letter-spacing: -.04em; min-height: var(--target); }
.ptitle { flex-grow: 1; min-width: 0; }
.pplay { display: block; font-size: 14px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--fg); text-decoration: none; }

@media (max-width: 899px) {
  .desk-only { display: none !important; }
  .phonebar { display: flex; }
  .text { padding: var(--s2) var(--s4) var(--s8); }
}
@media (min-width: 900px) {
  .phone-only { display: none !important; }
}
</style>
