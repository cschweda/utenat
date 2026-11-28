<script setup lang="ts">
// The phase 1 library. The plays open once the reader exists (milestone 4).
const works = [
  { title: 'Macbeth', author: 'William Shakespeare' },
  { title: 'Hamlet', author: 'William Shakespeare' },
  { title: 'King Lear', author: 'William Shakespeare' },
]

useHead({ title: 'Library · Utenat' })
</script>

<template>
  <div class="app">
    <TopBar location="Library" />
    <main class="library">
      <h1 class="label">01 · Shakespeare</h1>
      <ol class="works">
        <li v-for="(work, i) in works" :key="work.title" class="work">
          <span class="n">{{ String(i + 1).padStart(2, '0') }}</span>
          <span class="title">{{ work.title }}</span>
          <span class="author">{{ work.author }}</span>
        </li>
      </ol>
      <AddToHomeScreen />
      <p class="credit">
        Shakespeare texts from Folger Digital Texts, edited by Barbara A. Mowat and Paul Werstine,
        Folger Shakespeare Library.
        <a href="https://creativecommons.org/licenses/by-nc/3.0/">CC BY-NC 3.0</a>.
        Converted for Utenat; the words and punctuation are not altered.
      </p>
    </main>
  </div>
</template>

<style scoped>
.app { min-height: 100vh; display: flex; flex-direction: column; }
.library { padding: var(--s10); display: flex; flex-direction: column; gap: var(--s8); max-width: 72rem; }
.label {
  margin: 0; font-family: var(--mono); font-size: var(--fs-label); font-weight: 400;
  color: var(--mu); text-transform: uppercase; letter-spacing: .08em;
}
.works { list-style: none; margin: 0; padding: 0; }
.work {
  display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; align-items: baseline; column-gap: var(--s4);
  padding: var(--s4) 0; border-top: var(--rule-w) solid var(--ru);
}
.work:last-child { border-bottom: var(--rule-w) solid var(--ru); }
.n { font-family: var(--mono); font-size: var(--fs-lineno); color: var(--mu); }
.title { font-size: var(--fs-verse); font-weight: 800; font-stretch: 85%; letter-spacing: -.01em; line-height: 1.1; }
.author { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); }
.credit { font-size: 13px; color: var(--mu); max-width: 40rem; margin: 0; }
.credit a { color: var(--fg); }
@media (max-width: 600px) {
  .library { padding: var(--s6) var(--s4); }
  .work { grid-template-columns: 28px minmax(0, 1fr); }
  .author { grid-column: 2; }
}
</style>
