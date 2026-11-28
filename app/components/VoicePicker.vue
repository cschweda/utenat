<script setup lang="ts">
import type { VoiceInfo } from '~/speech/engine'
import utenat from '~~/utenat.config'

const props = defineProps<{ library: string }>()
const { voices, voice, secondVoice, alternate, sayOnSelect, setSayOnSelect, rate, allowRemote, allowRemoteMine, permitted, choose, chooseSecond, setAlternate, setRate, setAllowRemote, preview } = useSayIt(computed(() => props.library))
const seconds = computed(() => voices.value.filter(v => v.id !== voice.value?.id && permitted(v)))

/** Voices grouped by accent: the library's preferred accent first, then English, then the rest by name. */
const preferred = computed(() => utenat.voice.preferredLang[props.library] ?? 'en-GB')
const rank = (lang: string) => (lang === preferred.value ? 0 : lang.startsWith('en') ? 1 : 2)
const groups = computed(() => {
  const by = new Map<string, VoiceInfo[]>()
  for (const v of [...voices.value].sort((a, b) => a.name.localeCompare(b.name))) {
    const g = by.get(v.lang) ?? []
    g.push(v)
    by.set(v.lang, g)
  }
  return [...by.entries()]
    .map(([lang, list]) => ({ lang, name: accentName(lang), list }))
    .sort((a, b) => rank(a.lang) - rank(b.lang) || a.name.localeCompare(b.name))
})
const r = utenat.voice.rate
const hasRemote = computed(() => voices.value.some(v => !v.local))
</script>

<template>
  <div class="picker">
    <div class="row speed" role="group" aria-label="Speed">
      <span class="label">Speed</span>
      <button type="button" class="btn" :disabled="rate <= r.min" @click="setRate(rate - r.step)">−<span class="sr-only"> slower</span></button>
      <output class="val" aria-live="polite">{{ rate }}×</output>
      <button type="button" class="btn" :disabled="rate >= r.max" @click="setRate(rate + r.step)">+<span class="sr-only"> faster</span></button>
    </div>

    <p v-if="!voices.length" class="note">This browser offers no voices. On an iPhone or iPad, add voices in Settings → Accessibility → Spoken Content → Voices.</p>

    <p v-if="voices.length" class="vhead"><strong>Voice 1</strong> <span class="label">reads the first speaker, and everything when voices do not switch</span></p>
    <fieldset v-for="g in groups" :key="g.lang" class="group">
      <legend class="label">{{ g.name }}</legend>
      <div v-for="v in g.list" :key="v.id" class="voice" :class="{ off: !permitted(v) }">
        <label class="pick">
          <input type="radio" name="voice" :value="v.id" :checked="voice?.id === v.id" :disabled="!permitted(v)" @change="choose(v.id)">
          <span class="name">{{ v.name }}</span>
          <span class="where">{{ v.local ? 'On this device' : 'Online: sends the text to the voice’s maker' }}</span>
        </label>
        <button type="button" class="btn small" :disabled="!permitted(v)" @click="preview(v)">Preview<span class="sr-only"> {{ v.name }}</span></button>
      </div>
    </fieldset>

    <div class="alt">
      <label class="check">
        <input type="checkbox" :checked="sayOnSelect" @change="setSayOnSelect(($event.target as HTMLInputElement).checked)">
        <span>Read words aloud as soon as I select them</span>
      </label>
      <label class="check">
        <input type="checkbox" :checked="alternate" @change="setAlternate(($event.target as HTMLInputElement).checked)">
        <span>Switch voices when the speaker changes</span>
      </label>
      <div class="second">
        <label for="voice-2" class="vhead"><strong>Voice 2</strong> <span class="label">reads the next speaker: by default the other of male and female, so each change of speaker is heard</span></label>
        <div class="v2row">
          <select id="voice-2" :disabled="!alternate || !seconds.length" :value="secondVoice?.id" @change="chooseSecond(($event.target as HTMLSelectElement).value)">
            <option v-if="!seconds.length" value="">No other voice on this device</option>
            <option v-for="v in seconds" :key="v.id" :value="v.id">{{ v.name }} · {{ accentName(v.lang) }}</option>
          </select>
          <button type="button" class="btn small" :disabled="!alternate || !secondVoice" @click="secondVoice && preview(secondVoice)">Preview<span class="sr-only"> voice 2</span></button>
        </div>
      </div>
    </div>

    <div v-if="hasRemote" class="optin">
      <label class="check">
        <input type="checkbox" :checked="allowRemote" @change="setAllowRemote(($event.target as HTMLInputElement).checked)">
        <span>Allow online voices. The text being read is sent to the company that makes the voice.</span>
      </label>
      <label class="check">
        <input type="checkbox" :checked="allowRemoteMine" :disabled="!allowRemote" @change="setAllowRemote(($event.target as HTMLInputElement).checked, true)">
        <span>Allow them for my own texts too. Off unless you turn it on here.</span>
      </label>
    </div>
    <p class="note">On Apple devices, better voices can be downloaded in Settings → Accessibility → Spoken Content → Voices.</p>
  </div>
</template>

<style scoped>
.picker { display: flex; flex-direction: column; gap: var(--s4); }
.label { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); text-transform: uppercase; letter-spacing: .08em; }
.row { display: grid; grid-template-columns: 72px var(--target) 64px var(--target); align-items: center; gap: 6px; }
.val { text-align: center; font-family: var(--mono); font-size: var(--fs-label); }
.btn { min-height: var(--target); background: transparent; color: var(--fg); border: var(--rule-w) solid var(--ru); border-radius: var(--radius); cursor: pointer; font: inherit; font-size: 14px; padding: 0 var(--s3); }
.btn:hover:not(:disabled) { border-color: var(--fg); }
.btn:disabled { color: var(--mu); cursor: default; }
.group { border: 0; padding: 0; margin: 0; }
.voice { display: flex; align-items: center; gap: var(--s3); border-top: var(--rule-w) solid var(--ru); min-height: 56px; }
.pick { display: flex; align-items: center; gap: var(--s3); flex-grow: 1; cursor: pointer; min-height: var(--target); }
.pick input { width: 18px; height: 18px; accent-color: var(--fg); }
.name { font-weight: 600; }
.where { font-family: var(--mono); font-size: var(--fs-label); color: var(--mu); margin-left: auto; }
.off .name { color: var(--mu); }
.alt { display: flex; flex-direction: column; gap: var(--s3); border-top: var(--rule-w) solid var(--ru); padding-top: var(--s4); }
.second { display: flex; flex-direction: column; gap: 6px; }
.v2row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--s3); align-items: center; }
.vhead { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; font-size: 15px; }
.second select { min-height: var(--target); background: var(--bg); color: var(--fg); border: var(--rule-w) solid var(--ol); border-radius: var(--radius); padding: 0 var(--s3); font: inherit; font-size: 14px; }
.second select:disabled { color: var(--mu); }
.optin { display: flex; flex-direction: column; gap: var(--s2); border-top: var(--rule-w) solid var(--ru); padding-top: var(--s4); }
.check { display: flex; gap: var(--s3); align-items: flex-start; cursor: pointer; font-size: 14px; }
.check input { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--fg); }
.note { font-size: 13px; color: var(--mu); margin: 0; }
</style>
