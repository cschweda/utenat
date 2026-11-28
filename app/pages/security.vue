<script setup lang="ts">
import utenat from '~~/utenat.config'
import record from '~~/security/audits.json'
import type { Audit } from '../../core/audits.ts'
import { tally } from '../../core/audits.ts'

useHead({ title: `Security · ${utenat.site.name}` })

const REPO = 'https://github.com/cschweda/utenat'
const audits = (record as { audits: Audit[] }).audits
const [latest, ...older] = audits
const providers = Object.values(utenat.meaning.providers)
const when = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
</script>

<template>
  <div class="app">
    <TopBar location="Security" />
    <main class="page">
      <PageHead label="Utenat · Security" title="Security">How your API key and your work are kept, what leaves your browser and when, and every security audit of Utenat with what was done about each finding.</PageHead>

      <Shelf id="your-api-key" n="01" title="Your API key" byline="Kept by your browser, used only by you">
        <p>If you use Modern meaning, you give Utenat an API key from {{ providers.map(p => p.name).join(' or ') }}. This is how it is kept:</p>
        <ul class="points">
          <li><strong>It stays in your browser, on your device.</strong> It is saved in this browser's own storage for utenat.com, which only pages from utenat.com in this browser can read. Another person, another browser, or another device never has it.</li>
          <li><strong>Utenat never receives it.</strong> Utenat has no server code and no accounts: it is a set of files your browser downloads. There is nowhere on our side for a key to go, and no request to utenat.com ever carries it.</li>
          <li><strong>It goes only to your provider,</strong> over HTTPS, and only when you ask for a meaning. The site's security policy lets the browser contact this site and the providers' API addresses ({{ providers.map(p => p.api.replace('https://', '')).join(', ') }}) and nowhere else, so the page could not send it elsewhere even if it tried.</li>
          <li><strong>It is never in a backup file.</strong> Backups hold your texts and progress; keys are stored apart from them, and a test checks that a backup never contains one.</li>
          <li><strong>It is not shown again.</strong> Settings shows only its last four characters, so you can tell keys apart.</li>
          <li><strong>You can make it forget.</strong> Remove the key in Settings at any time, or untick "Remember it on this device" so it is forgotten when the browser closes.</li>
          <li><strong>HTTPS only.</strong> The site is served only over HTTPS and tells browsers to refuse plain HTTP for it.</li>
        </ul>
        <p>What no web page can protect against, so it is fair to say plainly: anyone who can use <em>your browser</em> (a shared or borrowed computer where the key was remembered), and harmful software or browser extensions on <em>your device</em>, which can read what any page stores. So:</p>
        <ul class="points">
          <li>Make a key just for Utenat, so you can revoke it alone.</li>
          <li>Set a monthly spending limit with your provider: then a key can never cost more than that, whatever happens to it.</li>
          <li>On a shared computer, do not tick "Remember it on this device", or remove the key when you are done.</li>
        </ul>
        <p class="links">Your provider's pages: <template v-for="(p, i) in providers" :key="p.name"><span v-if="i"> · </span>{{ p.name }}: <a :href="p.keyUrl" target="_blank" rel="noopener noreferrer">keys</a>, <a :href="p.limitsUrl" target="_blank" rel="noopener noreferrer">spending limits</a></template></p>
      </Shelf>

      <Shelf id="what-leaves" n="02" title="What leaves your browser" byline="Only what you ask for">
        <ul class="points">
          <li><strong>Your texts, passages, notes, recordings, saved questions, and progress</strong> never leave your browser, except in a backup file you download yourself.</li>
          <li><strong>Modern meaning</strong> sends the words you selected and a few lines around them to your chosen provider, with your key, when you press it. Your own pasted texts are never sent unless you allow it in Settings.</li>
          <li><strong>Say it</strong> uses your device's voices. A voice computed on a vendor's servers is used only if you switch online voices on, and for your own texts only with a second opt-in.</li>
          <li><strong>No analytics, no trackers, no cookies.</strong> utenat.com keeps no access log of your visits.</li>
          <li><strong>The debug log</strong> (Logs, at the foot of every page) stays in your browser. Errors from your AI provider are always kept there so their cause is easy to find; the rest only if you switch it on. It never holds an API key or any of your text, and leaves your browser only if you download it.</li>
        </ul>
      </Shelf>

      <Shelf id="audits" n="03" title="Audits" :byline="`${audits.length} on record; every finding and its fix`">
        <article v-if="latest" class="audit" aria-labelledby="latest-h">
          <h3 id="latest-h" class="atitle">Latest: {{ latest.title }}</h3>
          <AuditBody :audit="latest" :repo="REPO" :when="when(latest.date)" />
        </article>
        <details v-for="a in older" :key="a.id" class="older">
          <summary><span class="stitle">{{ a.title }}</span> <span class="mono">{{ when(a.date) }} · {{ tally(a) }}</span></summary>
          <AuditBody :audit="a" :repo="REPO" :when="when(a.date)" />
        </details>
      </Shelf>

      <Shelf id="report" n="04" title="Report a problem" byline="Privately, please, for anything exploitable">
        <p>If you find a security problem, please report it privately through <a :href="`${REPO}/security/advisories/new`" target="_blank" rel="noopener noreferrer">GitHub's security advisories</a> for the project, or as an <a :href="`${REPO}/issues`" target="_blank" rel="noopener noreferrer">issue</a> if it is not sensitive. Each report is recorded here as a finding with what was done about it.</p>
      </Shelf>

      <NuxtLink to="/" class="back">← Back to the library</NuxtLink>
    </main>
  </div>
</template>

<style scoped>
.app { flex: 1 0 auto; display: flex; flex-direction: column; }
.page { padding: var(--s10); max-width: 80rem; display: flex; flex-direction: column; gap: var(--s10); }
.page p { margin: 0; line-height: 1.55; }
.points { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: 10px; line-height: 1.55; }
.points strong, .page em { color: var(--fg); }
a { color: var(--fg); }
.links { font-size: 14px; color: var(--mu); }
.mono { font-family: var(--mono); font-size: 12px; color: var(--mu); }
.audit { width: 100%; display: flex; flex-direction: column; gap: var(--s3); }
.atitle { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -.02em; }
.older { width: 100%; border-top: var(--rule-w) solid var(--ru); padding-top: var(--s3); }
.older summary { cursor: pointer; min-height: var(--target); display: flex; align-items: center; gap: var(--s3); flex-wrap: wrap; }
.stitle { font-weight: 800; font-size: 18px; }
.older[open] summary { margin-bottom: var(--s3); }
.back { color: var(--fg); min-height: var(--target); display: inline-flex; align-items: center; }
@media (max-width: 600px) { .page { padding: var(--s6) var(--s4); } }
</style>
