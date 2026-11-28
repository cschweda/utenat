<script setup lang="ts">
import utenat from '~~/utenat.config'

useHead({ title: `Technical details · ${utenat.site.name}` })

const providers = Object.values(utenat.meaning.providers)
const boxes = utenat.drills.reviewIntervalsDays

const architecture = `flowchart LR
  subgraph device["Your device"]
    app["The Utenat app, running in your browser"]
    idb[("IndexedDB: your texts, passages, progress, settings")]
    ls[("localStorage: your API keys and consents")]
    app --- idb
    app --- ls
  end
  site["utenat.com: nginx serving static files only"]
  ai["Anthropic or OpenAI API"]
  app -- "HTTPS: the app and the texts" --> site
  app -. "only when you ask for a meaning, with your key" .-> ai`

const texts = `flowchart LR
  folger["Folger XML: Shakespeare"] --> cf["convert-folger.ts"]
  gut["Project Gutenberg: Donne, Milton"] --> cp["convert-poems.ts"]
  ws["Wikisource: Blake, Milton's Arguments"] --> cp
  ids[("Committed word-id maps")] <--> cp
  cf --> lib["libraries/*.json: every word with a stable id"]
  cp --> lib
  lib --> data["/data/name.hash.json, cached for a year"]`

const deploy = `flowchart TD
  push["git push to main"] --> gh["GitHub"]
  gh --> forge["Laravel Forge deploy hook"]
  forge --> rb["rebuild.sh on the droplet"]
  rb --> build["pnpm install, nuxt generate, script hashes"]
  build --> rel["A new release directory"]
  rel --> check{"Smoke check on 127.0.0.1"}
  check -- "fails" --> stop["Marked failed; the live site is untouched"]
  check -- "passes" --> live["Switch the live symlink in one step"]
  live --> pub{"Public check: version and security headers"}
  pub -- "fails" --> warn["Deploy reported as failed"]
  pub -- "passes" --> done["Live"]`

const meaning = `sequenceDiagram
  actor You
  participant App as Utenat, in your browser
  participant P as Your provider
  You->>App: Select words, press Modern meaning
  App->>App: On? Key saved? Your own text allowed?
  alt No key, or not allowed
    App-->>You: Says why, links to Settings. Nothing is sent.
  else Ready
    App->>P: The selected words and some context, with your key
    P-->>App: The meaning, and the tokens used
    App->>App: Adds the approximate cost to your usage count
    App-->>You: The meaning, naming the model
  end
  Note over App,P: utenat.com is never part of this exchange`

const review = `flowchart LR
  b1["Box 1: due next session"] --> b2["Box 2: ${boxes[1]} day"] --> b3["Box 3: ${boxes[2]} days"] --> b4["Box 4: ${boxes[3]} days, memorized"] --> b5["Box 5: ${boxes[4]} days"]`

const tools = [
  { area: 'App', items: 'Nuxt 4 and Vue 3 (a static, client-rendered build), Nuxt UI 4, TypeScript 6' },
  { area: 'Storage', items: 'IndexedDB through Dexie 4; localStorage for API keys and consents' },
  { area: 'Offline', items: 'A small service worker of our own: the app kept on install, each text kept when first opened' },
  { area: 'Speech', items: 'The browser\'s Web Speech API, with device voices' },
  { area: 'Modern meaning', items: `${providers.map(p => p.name).join(' and ')}, called from the browser with your key (the Anthropic TypeScript SDK; OpenAI's REST API)` },
  { area: 'Diagrams', items: 'Mermaid, drawn in your browser on this page only' },
  { area: 'My voice', items: 'MediaRecorder, a clip per line, kept in IndexedDB and in your backups; never uploaded' },
  { area: 'Stress marks', items: 'The CMU Pronouncing Dictionary (BSD license), fitted to the meter at build time; approximate' },
  { area: 'Tests', items: 'Vitest (unit), Playwright (browser, desktop and phone), axe-core (accessibility)' },
  { area: 'Build', items: 'Node 24, pnpm 12, converters in TypeScript for the texts' },
  { area: 'Hosting', items: 'A DigitalOcean droplet run with Laravel Forge; nginx; Let\'s Encrypt certificates; DNS at DNSimple' },
  { area: 'Texts', items: 'Folger Digital Texts (CC BY-NC 3.0); Project Gutenberg and Wikisource transcriptions (public domain)' },
  { area: 'Code', items: 'MIT license, on GitHub' },
]
</script>

<template>
  <div class="app">
    <TopBar location="Technical details" />
    <main class="page">
      <PageHead label="Utenat · Technical details" title="Technical details">How Utenat is built and run, where its texts come from, the tools it uses, and when it uses AI.</PageHead>

      <Shelf id="architecture" n="01" title="How it works" byline="Static files; everything else in your browser">
        <p>Utenat is a set of static files. Your browser downloads the app and the texts from utenat.com; everything you make (texts, passages, progress) is kept in your browser. There are no accounts and no server code. The one outside service is the AI provider you choose for Modern meaning, called from your browser only when you ask.</p>
        <MermaidDiagram :code="architecture" label="Your browser runs the app and keeps your data in IndexedDB and your keys in localStorage. It downloads the app and texts from utenat.com, and calls Anthropic or OpenAI only when you ask for a meaning, with your key." />
      </Shelf>

      <Shelf id="texts" n="02" title="The texts" byline="Converted once, words given stable ids">
        <p>Each source edition is converted at build time into one file per work, in which every word has an id that never changes, so your saved passages keep pointing at the same words when a text is rebuilt. The words and punctuation are never altered; every correction to a source is recorded with the exact text it changes.</p>
        <MermaidDiagram :code="texts" label="Folger XML is converted by convert-folger.ts; Project Gutenberg and Wikisource texts by convert-poems.ts, which reads and updates committed word-id maps. Both write libraries/*.json, published under /data/ with a content hash and cached for a year." />
      </Shelf>

      <Shelf id="deploy" n="03" title="Build and deploy" byline="Checked before it goes live">
        <p>A push to the main branch starts a deploy on the droplet. The new build is checked on a private port before it replaces the live site in one step, then checked again in public, including its security headers. A release that fails is never made live and is never chosen by a rollback.</p>
        <MermaidDiagram :code="deploy" label="A push goes from GitHub to Laravel Forge, which runs rebuild.sh: build, a new release directory, a smoke check on 127.0.0.1. A failed release is marked and the live site untouched; a passing one becomes live in one step, then the public site's version and security headers are checked." />
      </Shelf>

      <Shelf id="meaning" n="04" title="Modern meaning" byline="Your browser, your key, your provider">
        <MermaidDiagram :code="meaning" label="When you press Modern meaning, the app checks it is on, a key is saved, and, for your own text, that you allowed it. If not, it says why and sends nothing. Otherwise it sends the selected words and some context to your provider with your key, shows the meaning naming the model, and adds the approximate cost to your usage count. utenat.com is never part of this." />
      </Shelf>

      <Shelf id="memorizing" n="05" title="Memorizing" byline="Five boxes, plain arithmetic">
        <p>Each line (or sentence of prose) moves through five boxes. Said without help on or after its due day, it moves up one box; needing a prompt moves it down one; a miss sends it back to box 1. A passage is memorized when every line has reached box 4, which takes clean recitals on at least three separate days.</p>
        <MermaidDiagram :code="review" :label="`Box 1 is due the next session, box 2 after ${boxes[1]} day, box 3 after ${boxes[2]} days, box 4 after ${boxes[3]} days (memorized), box 5 after ${boxes[4]} days.`" />
      </Shelf>

      <Shelf id="tools" n="06" title="Tools" byline="What Utenat is made with">
        <table class="tools">
          <tbody>
            <tr v-for="t in tools" :key="t.area"><th scope="row">{{ t.area }}</th><td>{{ t.items }}</td></tr>
          </tbody>
        </table>
      </Shelf>

      <Shelf id="ai-policy" n="07" title="AI usage policy" byline="When AI is used, and when it never is">
        <ul class="points">
          <li><strong>Only when you ask.</strong> The one place Utenat uses AI is Modern meaning, and only when you select words and press it. Reading, Say it, the drills, and your progress never use AI.</li>
          <li><strong>Only with your own API key.</strong> Without a key you enter in Settings, nothing is ever sent to an AI provider. Utenat has no key of its own and no AI account.</li>
          <li><strong>Your key stays in your browser.</strong> It is kept in this browser's storage on your device, sent only to your provider, never to Utenat, and never written into a backup. See <NuxtLink to="/security#your-api-key">Security</NuxtLink>.</li>
          <li><strong>You choose the provider and model,</strong> and pay your provider directly. The cheapest model is chosen until you pick another; Settings shows an approximate running cost.</li>
          <li><strong>Only what you selected,</strong> with a few lines around it for context, is sent. Your own pasted texts are never sent unless you allow it.</li>
          <li><strong>Always labelled.</strong> Every meaning names the model that wrote it and says it can be wrong. The texts themselves are never changed by AI: they are converted from their editions by plain scripts.</li>
          <li><strong>Off in one press.</strong> Modern meaning can be turned off from any meaning, or in Settings.</li>
          <li><strong>How the code was written.</strong> Utenat's code was written with the help of an AI coding assistant (Claude Code), with every change reviewed and tested; see the tests and security audits in the repository.</li>
        </ul>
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
.points strong { color: var(--fg); }
a { color: var(--fg); }
.tools { border-collapse: collapse; width: 100%; font-size: 15px; }
.tools th, .tools td { text-align: left; vertical-align: top; padding: 10px 0; border-bottom: var(--rule-w) solid var(--ru); }
.tools th { width: 9rem; padding-right: var(--s4); font-family: var(--mono); font-size: 12px; font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .06em; }
.back { color: var(--fg); min-height: var(--target); display: inline-flex; align-items: center; }
@media (max-width: 600px) { .page { padding: var(--s6) var(--s4); } .tools th { width: 6rem; } }
</style>
