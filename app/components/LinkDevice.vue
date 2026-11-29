<script setup lang="ts">
/**
 * Links two of a person's own devices (docs/LINK.md): a code to meet by, a number to compare,
 * then each sends the other its backup, sealed, and each person decides whether to add it.
 */
import utenat from '~~/utenat.config'
import { LinkError, meet } from '~~/core/link'
import type { Carrier, LinkFault, Met, Progress } from '~~/core/link'
import { addBackup, BackupError, makeBackup, parseBackup } from '~/storage/backup'
import type { Added, Backup } from '~/storage/backup'

const emit = defineEmits<{ added: [message: string] }>()
const { effects, left } = addedWords

type State = 'idle' | 'asking' | 'code' | 'typing' | 'joining' | 'compare' | 'waiting' | 'passing' | 'review' | 'adding'
const state = ref<State>('idle')
const code = ref('')
const typed = ref('')
const number = ref('')
const said = ref('')
const problem = ref('')
const progress = ref<Progress>()
const trial = shallowRef<Added>()
const delivered = ref<'asking' | 'yes' | 'unknown'>('asking')
/** The screen can change under a hand about to press: the answers wait until it can be read. */
const armed = ref(false)
/** The other device has had long enough to say it has everything. */
const waited = ref(false)
const box = ref<HTMLElement>()

// Not reactive: keys and rows stay plain objects.
let carrier: Carrier | undefined
let met: Met | undefined
let pending: Backup | undefined
let first = false
let stop = new AbortController()
/** Each try has a number, so one that was left can say nothing about the next. */
let turn = 0
let awake: WakeLockSentinel | undefined

async function go(s: State) {
  state.value = s
  await nextTick()
  ;(box.value?.querySelector<HTMLElement>('h3') ?? box.value)?.focus()
}

const SAFE = 'Nothing was changed on this device.'
function explain(f: LinkFault | undefined): string {
  switch (f) {
    case 'code': return 'That code is wrong, too old, or already used. Check it, or show a new one on the other device.'
    case 'busy': return 'Too many codes have been tried. Wait a few minutes, then try again.'
    case 'unavailable': return 'Linking is not available just now. Everything else works as before, and a backup file does the same job.'
    case 'unsafe': return `What arrived was not what the other device sent, so the link was ended. ${SAFE}`
    case 'too-large': return `There is more than a link can carry. Use a backup file instead. ${SAFE}`
    case 'cut': return 'Something joined with your code, and then the link was cut before there was a number to compare. If that was not you, someone may be interfering: use a backup file instead. Nothing was sent.'
    case 'ended':
      if (state.value === 'code') return 'The code ran out. Show a new one whenever you are ready.'
      return `The other device ended the link, or it ran out of time. ${SAFE}`
    default: return `The link was lost: a device went to sleep, or the connection failed. ${SAFE}`
  }
}

function clear() {
  turn++
  stop.abort()
  carrier?.end()
  carrier = undefined
  met = undefined
  pending = undefined
  trial.value = undefined
  code.value = number.value = ''
  progress.value = undefined
  awake?.release().catch(() => {})
  awake = undefined
}
async function over(message: string, bad = false) {
  clear()
  await go('idle')
  said.value = bad ? '' : message
  problem.value = bad ? message : ''
}
async function fail(e: unknown, mine: number) {
  if (mine !== turn) return
  const f = e instanceof LinkError ? e.fault : undefined
  if (!f && !(e instanceof BackupError)) return over(`Something went wrong on this device, such as too little space or memory. ${SAFE}`, true)
  debugLog('backup', `Link ended (${f ?? (e as Error)?.name})`)
  if (f === 'code' || (f === 'busy' && !first)) {
    problem.value = explain(f)
    state.value = 'typing'
    await nextTick()
    document.getElementById('link-code')?.focus()
    return
  }
  const message = e instanceof BackupError ? `What the other device sent could not be read. ${SAFE}` : explain(f)
  await over(message, !(f === 'ended' && state.value === 'code'))
}
function begin(): number {
  clear()
  said.value = problem.value = ''
  stop = new AbortController()
  return turn
}

async function show() {
  const mine = begin()
  first = true
  await go('asking')
  try {
    const made = await newLink(stop.signal)
    if (mine !== turn) return made.carrier.end()
    carrier = made.carrier
    code.value = made.code
    await go('code')
    await compare(mine)
  }
  catch (e) {
    await fail(e, mine)
  }
}
async function type() {
  begin()
  first = false
  typed.value = ''
  await go('typing')
  document.getElementById('link-code')?.focus()
}
async function join() {
  const digits = typed.value.replace(/\D/g, '')
  if (digits.length !== 6) {
    problem.value = 'A code is six digits.'
    return
  }
  const mine = begin()
  state.value = 'joining'
  try {
    const c = await joinLink(digits, stop.signal)
    if (mine !== turn) return c.end()
    carrier = c
    await compare(mine)
  }
  catch (e) {
    await fail(e, mine)
  }
}

async function compare(mine: number) {
  const m = await meet(carrier!, first, utenat.link)
  if (mine !== turn) return m.end()
  met = m
  number.value = m.number
  m.othersYes.catch(e => fail(e, mine))
  armed.value = false
  await go('compare')
  setTimeout(() => {
    if (mine === turn) armed.value = true
  }, 1500)
}
function differ() {
  over('The link was ended. This device sent nothing, and nothing was changed on it. If you pressed They match on the other, its work may have gone to someone else. If the numbers differ again, use a backup file instead.')
}
async function agree() {
  const mine = turn
  const m = met
  if (!m || state.value !== 'compare' || !armed.value) return
  navigator.wakeLock?.request('screen').then((l) => {
    if (mine === turn) awake = l
    else l.release().catch(() => {})
  }).catch(() => {})
  await go('waiting')
  try {
    await m.agree()
    if (mine !== turn) return
    waited.value = false
    await go('passing')
    const db = useDb()
    const bytes = new TextEncoder().encode(JSON.stringify(await makeBackup(db)))
    if (mine !== turn) return
    const got = await m.exchange(bytes, p => (mine === turn ? (progress.value = p) : undefined))
    // The other may still be taking its last pieces, so this goes on while the list is shown.
    delivered.value = 'asking'
    setTimeout(() => {
      if (mine === turn) waited.value = true
    }, 20_000)
    m.finish(first).then(() => {
      if (mine !== turn) return
      delivered.value = 'yes'
      // Over for both; ending it now could drop this device's last word.
      carrier = undefined
    }, () => {
      if (mine === turn) delivered.value = 'unknown'
    })
    // Bytes that are not text become marks no backup has, and are refused as unreadable.
    const b = parseBackup(new TextDecoder().decode(got))
    const t = await addBackup(db, b, true)
    if (mine !== turn) return
    awake?.release().catch(() => {})
    awake = undefined
    pending = b
    trial.value = t
    await go('review')
  }
  catch (e) {
    await fail(e, mine)
  }
}
async function add() {
  const b = pending
  const mine = turn
  if (!b) return
  pending = undefined
  state.value = 'adding'
  try {
    const a = await addBackup(useDb(), b)
    const what = effects(a)
    emit('added', `${what.length ? `Added: ${what.join('; ')}. Nothing else was changed.` : 'Everything on the other device is here already. Nothing was changed.'}${left(a, 'on the other device')}`)
  }
  catch (e) {
    debugLog('backup', 'Adding from a link failed', { error: String(e) })
    if (mine === turn) await over(`It could not be added. ${SAFE}`, true)
  }
}

const spaced = (n: string) => `${n.slice(0, 3)} ${n.slice(3)}`
const digits = (n: string) => [...n].join(' ')
const percent = computed(() => {
  const p = progress.value
  return p && p.toSend + p.toGet ? Math.floor(100 * (p.sent + p.got) / (p.toSend + p.toGet)) : 0
})
const size = (n: number) => n < 1e6 ? `${Math.max(1, Math.round(n / 1000)).toLocaleString()} KB` : `${(n / 1e6).toFixed(1)} MB`

/** A page that is left may be shown again as it was: without the link, which is over. */
function leave() {
  if (state.value === 'idle' || state.value === 'adding') return
  clear()
  state.value = 'idle'
  said.value = ''
  problem.value = `The link ended when this page was left. ${SAFE}`
}
onMounted(() => addEventListener('pagehide', leave))
onBeforeRouteLeave(() => state.value !== 'adding')
onBeforeUnmount(() => {
  removeEventListener('pagehide', leave)
  clear()
})
</script>

<template>
  <p>Brings two of your own devices up to date with each other, such as a computer and a phone. Have Utenat open on both. Each adds what the other has; nothing is removed from either.</p>
  <p>Your work goes from one to the other encrypted, and is not kept on the way. API keys and permissions are not sent.</p>

  <div ref="box" class="link" role="group" aria-label="Link a device" tabindex="-1">
    <div v-if="state === 'idle'" class="row">
      <button type="button" class="primary" @click="show">Show a code</button>
      <button type="button" class="plain" @click="type">Type a code</button>
    </div>

    <template v-else-if="state === 'asking'">
      <p>Getting a code…</p>
      <button type="button" class="plain" @click="over('Canceled. Nothing was sent.')">Cancel</button>
    </template>

    <template v-else-if="state === 'code'">
      <p>On your other device, open Backup, press <strong>Type a code</strong>, and type:</p>
      <p class="big"><span aria-hidden="true">{{ spaced(code) }}</span><span class="sr-only">{{ digits(code) }}</span></p>
      <p>It works once, for {{ utenat.link.codeSeconds / 60 }} minutes. If it runs out you can show a new one, and nothing is lost.</p>
      <button type="button" class="plain" @click="over('Canceled. Nothing was sent.')">Cancel</button>
    </template>

    <form v-else-if="state === 'typing' || state === 'joining'" class="col" @submit.prevent="join">
      <label class="field" for="link-code"><span>The six digits shown on your other device</span></label>
      <input id="link-code" v-model="typed" type="text" inputmode="numeric" autocomplete="off" maxlength="12" :disabled="state === 'joining'" :aria-invalid="!!problem" :aria-describedby="problem ? 'link-problem' : undefined">
      <div class="row">
        <button type="submit" class="primary" :disabled="state === 'joining'">{{ state === 'joining' ? 'Linking…' : 'Link' }}</button>
        <button type="button" class="plain" @click="over('Canceled. Nothing was sent.')">Cancel</button>
      </div>
    </form>

    <template v-else-if="state === 'compare'">
      <h3 tabindex="-1" aria-describedby="link-number">Does your other device show this same number?</h3>
      <p id="link-number" class="big"><span aria-hidden="true">{{ spaced(number) }}</span><span class="sr-only">{{ digits(number) }}</span></p>
      <p><strong>Look at both screens before pressing anything on either.</strong> If the other shows a different number, an error, or nothing, they do not match, and someone else may have typed your code.</p>
      <div class="row">
        <button type="button" class="plain" :disabled="!armed" @click="differ">They do not match</button>
        <button type="button" class="plain" :disabled="!armed" @click="agree">They match</button>
      </div>
    </template>

    <template v-else-if="state === 'waiting'">
      <p>Now press <strong>They match</strong> on your other device, if it shows the same number:</p>
      <p class="big"><span aria-hidden="true">{{ spaced(number) }}</span><span class="sr-only">{{ digits(number) }}</span></p>
      <button type="button" class="plain" @click="differ">They do not match</button>
    </template>

    <template v-else-if="state === 'passing'">
      <p>Sending and receiving. Keep both devices open.</p>
      <progress aria-label="Sent and received" :value="percent" max="100" />
      <p v-if="progress" class="small">{{ size(progress.sent) }} of {{ size(progress.toSend) }} sent · {{ size(progress.got) }} of {{ size(progress.toGet) }} received</p>
      <button type="button" class="plain" @click="over('Stopped. Nothing was changed on this device.')">Stop</button>
    </template>

    <template v-else-if="state === 'review' && trial">
      <template v-if="effects(trial).length">
        <h3 tabindex="-1">Adding from your other device would bring:</h3>
        <ul class="effects"><li v-for="x in effects(trial)" :key="x">{{ x }}</li></ul>
      </template>
      <h3 v-else tabindex="-1">Everything on your other device is here already.</h3>
      <p v-if="left(trial, 'on the other device')">{{ left(trial, 'on the other device') }}</p>
      <p>Nothing else is changed or removed. A line drilled on both keeps what happened on both.</p>
      <div class="row">
        <button v-if="effects(trial).length" type="button" class="primary" :disabled="delivered === 'asking' && !waited" @click="add">Add</button>
        <button type="button" class="plain" @click="over('Done. Nothing was changed on this device.')">{{ effects(trial).length ? 'Do not add' : 'Done' }}</button>
      </div>
      <p class="small" role="status">{{ delivered === 'yes' ? 'Your other device has received everything from this one.' : delivered === 'unknown' ? 'It is not known whether your other device received everything. If it did not, link them again.' : 'Your other device is still receiving. Leaving now may stop it.' }}</p>
    </template>

    <p v-else-if="state === 'adding'">Adding…</p>

    <p v-if="problem" id="link-problem" class="note" role="alert">{{ problem }}</p>
    <p class="note" role="status">{{ said }}</p>
  </div>
</template>

<style scoped>
p, h3 { margin: 0; }
h3:focus { outline: none; }
h3 { font-size: 20px; font-weight: 800; }
.link, .col { display: flex; flex-direction: column; gap: var(--s3); align-items: flex-start; width: 100%; }
.row { display: flex; flex-wrap: wrap; gap: var(--s3); align-items: center; }
.big { font-family: var(--mono); font-size: 48px; font-weight: 700; letter-spacing: .06em; line-height: 1.1; font-variant-numeric: tabular-nums; }
.small { font-size: 14px; color: var(--mu); }
.note { font-weight: 600; }
.effects { margin: 0; padding-left: 1.2em; }
input { min-height: 56px; width: 12ch; max-width: 100%; padding: 0 var(--s3); background: transparent; color: var(--fg); border: var(--rule-w) solid var(--ol); font-family: var(--mono); font-size: 28px; }
progress { width: 100%; max-width: 24rem; height: 12px; accent-color: var(--ac); }
.primary { min-height: 56px; padding: 0 24px; background: var(--ac); color: var(--ai); border: var(--rule-w) solid var(--ac-outline); font: inherit; font-size: 17px; font-weight: 800; cursor: pointer; }
.primary:disabled, .plain:disabled { opacity: .6; cursor: default; }
.plain { min-height: 56px; padding: 0 var(--s4); background: transparent; color: var(--fg); border: var(--rule-w) solid var(--fg); font: inherit; font-weight: 700; cursor: pointer; }
</style>
