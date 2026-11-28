<script setup lang="ts">
import utenat from '~~/utenat.config'

/**
 * The bottom bar on every page: the source repository, the changelog, the version that
 * is running (from the deployed version.json: version and commit), and the logs.
 */
const version = ref<{ version: string, commit?: string }>({ version: useRuntimeConfig().public.appVersion as string })
onMounted(async () => {
  try {
    const v = await $fetch<{ version: string, commit: string }>('/version.json', { cache: 'no-store' })
    if (v?.version) version.value = v
  }
  catch { /* not deployed (local build): the package version stands */ }
})
const short = computed(() => version.value.commit?.slice(0, 7))
</script>

<template>
  <footer class="foot">
    <nav aria-label="About Utenat" class="links">
      <a :href="utenat.site.repo" target="_blank" rel="noopener noreferrer">GitHub</a>
      <a :href="utenat.site.changelog" target="_blank" rel="noopener noreferrer">Changelog</a>
      <NuxtLink to="/logs">Logs</NuxtLink>
    </nav>
    <p class="version">
      v{{ version.version }}<template v-if="short"> · <a :href="`${utenat.site.repo}/commit/${version.commit}`" target="_blank" rel="noopener noreferrer" :aria-label="`Commit ${short}`">{{ short }}</a></template>
    </p>
  </footer>
</template>

<style scoped>
.foot {
  margin-top: auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--s3) var(--s6);
  padding: var(--s4) var(--s10); border-top: 2px solid var(--fg);
  font-family: var(--mono); font-size: 13px;
}
.links { display: flex; flex-wrap: wrap; gap: var(--s6); }
.links a, .version a { color: var(--fg); min-height: var(--target); display: inline-flex; align-items: center; text-underline-offset: 4px; }
.links a.router-link-active { text-decoration-thickness: 2px; }
.version { margin: 0; color: var(--mu); display: inline-flex; align-items: center; gap: 4px; }
@media (max-width: 600px) { .foot { padding: var(--s3) var(--s4); } }
@media (max-width: 899px) { .foot { padding-bottom: calc(var(--s4) + 88px); } } /* clear of the phone's Say it strip */
</style>
