<script setup lang="ts">
import utenat from '~~/utenat.config'
import { EX } from '../../core/meter-examples.ts'
import type { Example } from '../../core/meter-examples.ts'

useHead({ title: `Meter and scansion · ${utenat.site.name}` })
const ex = EX as Record<string, Example>
const to = (e: Example) => {
  const [work, n] = e.at!
  const i = n.lastIndexOf('.')
  return `/${work}/${n.slice(0, i)}#${n.slice(i + 1)}`
}
const feet = [
  { name: 'Iamb', marks: '˘ /', say: 'da-DUM', words: 'away, behold', e: ex.plain! },
  { name: 'Trochee', marks: '/ ˘', say: 'DUM-da', words: 'double, tyger', e: ex.trochaic! },
  { name: 'Anapest', marks: '˘ ˘ /', say: 'da-da-DUM', words: 'in the night', e: ex.anapest! },
  { name: 'Dactyl', marks: '/ ˘ ˘', say: 'DUM-da-da', words: 'half a league', e: ex.dactyl! },
  { name: 'Spondee', marks: '/ /', say: 'DUM-DUM', words: 'heartbreak', e: ex.spondee! },
  { name: 'Pyrrhic', marks: '˘ ˘', say: 'da-da', words: 'of the', e: undefined },
]
const lengths = [['Monometer', 1], ['Dimeter', 2], ['Trimeter', 3], ['Tetrameter', 4], ['Pentameter', 5], ['Hexameter', 6], ['Heptameter', 7]] as const
const forms = [
  { name: 'Blank verse', what: 'Iambic pentameter that does not rhyme. Most of the verse in Shakespeare’s plays, and all of Paradise Lost.' },
  { name: 'Heroic couplet', what: 'Iambic pentameter rhymed in pairs. Shakespeare often closes a scene with one.' },
  { name: 'English sonnet', what: 'Fourteen lines of iambic pentameter: three quatrains and a couplet. Sonnet 145, in tetrameter, is the exception.' },
  { name: 'Ballad meter', what: 'Iambic lines of four beats and three by turns. The meter of many ballads and hymns.' },
  { name: 'Alexandrine', what: 'An iambic line of six beats, often used to slow or close a passage.' },
  { name: 'Free verse', what: 'Verse with no fixed meter. It can have rhythm, but there is no pattern to count.' },
  { name: 'Prose', what: 'No meter and no line breaks of its own. Shakespeare moves in and out of it; Bottom and his friends speak prose, the fairies verse.' },
]
</script>

<template>
  <div class="app">
    <TopBar location="Meter" />
    <main class="page">
      <PageHead label="Utenat · Meter" title="Meter and scansion">What meter is, how to hear it, the kinds you will meet, and how Utenat works out the meter of a line.</PageHead>

      <Shelf id="what" n="01" title="What meter is" byline="A pattern of weak and strong">
        <p>English words have strong and weak syllables: be-<strong>HOLD</strong>, <strong>DOU</strong>-ble. Verse in meter arranges them so that the strong ones fall in a regular pattern. That pattern is the meter. It is one reason verse is easier to learn by heart than prose: a line that has lost a word sounds wrong.</p>
        <p>Meter is named by two things: the <strong>foot</strong>, the small unit that repeats, and <strong>how many feet</strong> are in a line. Five iambs make <strong>iambic pentameter</strong>, the usual line of Shakespeare and Milton:</p>
        <figure class="scan">
          <div class="feet" aria-hidden="true">
            <span><i>˘ /</i>But soft,</span><span><i>˘ /</i>what light</span><span><i>˘ /</i>through yon-</span><span><i>˘ /</i>der win-</span><span><i>˘ /</i>dow breaks?</span>
          </div>
          <p class="sr-only">{{ ex.pentameter!.text }} Weak, strong, five times over.</p>
          <figcaption>da-DUM da-DUM da-DUM da-DUM da-DUM · <NuxtLink :to="to(ex.pentameter!)">{{ ex.pentameter!.by }} {{ ex.pentameter!.at![1] }}</NuxtLink></figcaption>
        </figure>
      </Shelf>

      <Shelf id="scansion" n="02" title="What scansion is" byline="Marking the beats">
        <p>To scan a line is to mark its syllables: <strong>˘</strong> for weak, <strong>/</strong> for strong. Read it aloud naturally first. Put the marks where your voice goes, then look for the pattern.</p>
        <ol class="points">
          <li>Mark the words of two syllables or more. A dictionary settles most of them.</li>
          <li>Mark the one-syllable words: nouns, verbs, and adjectives are usually strong; “the”, “of”, and “and” usually weak.</li>
          <li>See which foot repeats, and count the feet.</li>
          <li>Where the line departs from the pattern, ask why. That is often where the meaning is.</li>
        </ol>
        <p>The pattern is not how the line must be spoken. A good reading plays against it.</p>
      </Shelf>

      <Shelf id="feet" n="03" title="The feet" byline="Six small patterns">
        <div class="tablewrap" tabindex="0" role="region" aria-label="The feet">
          <table>
            <thead><tr><th scope="col">Foot</th><th scope="col">Pattern</th><th scope="col">Like</th><th scope="col">Heard in</th></tr></thead>
            <tbody>
              <tr v-for="f in feet" :key="f.name">
                <th scope="row">{{ f.name }}</th>
                <td><span class="mono">{{ f.marks }}</span><br>{{ f.say }}</td>
                <td>{{ f.words }}</td>
                <td><template v-if="f.e">{{ f.e.text }}<br><span class="mono"><NuxtLink v-if="f.e.at" :to="to(f.e)">{{ f.e.by }}</NuxtLink><template v-else>{{ f.e.by }}</template></span></template><template v-else>Never a whole line: it lightens one foot of another meter.</template></td>
              </tr>
            </tbody>
          </table>
        </div>
      </Shelf>

      <Shelf id="lengths" n="04" title="The lengths" byline="Counting the feet">
        <ul class="lengths">
          <li v-for="[name, n] in lengths" :key="name"><span class="n">{{ n }}</span> {{ name }}</li>
        </ul>
        <p>So four trochees are trochaic tetrameter: <NuxtLink :to="to(ex.trochaic!)">{{ ex.trochaic!.text }}</NuxtLink> And four iambs are iambic tetrameter: <NuxtLink :to="to(ex.tetrameter!)">{{ ex.tetrameter!.text }}</NuxtLink></p>
      </Shelf>

      <Shelf id="variations" n="05" title="Variations" byline="Regular, but not rigid">
        <dl class="defs">
          <dt>Feminine ending</dt><dd>An extra light syllable at the end: eleven, not ten. <NuxtLink :to="to(ex.feminine!)">{{ ex.feminine!.text }}</NuxtLink></dd>
          <dt>Inverted first foot</dt><dd>The line opens strong, then weak. <NuxtLink :to="to(ex.inverted!)">{{ ex.inverted!.text }}</NuxtLink></dd>
          <dt>Catalectic line</dt><dd>The last light syllable is left off. Common in trochaic verse: <NuxtLink :to="to(ex.catalectic!)">{{ ex.catalectic!.text }}</NuxtLink></dd>
          <dt>Elision</dt><dd>Two syllables said as one: “heav’n”, “ev’ry”, “o’er”. <NuxtLink :to="to(ex.elision!)">{{ ex.elision!.text }}</NuxtLink></dd>
          <dt>Promotion</dt><dd>A light syllable carries a beat because of where it stands: “of” in “The slings and arrows <em>of</em> outrageous fortune”.</dd>
          <dt>Shared line</dt><dd>Two speakers finish one line between them. Utenat judges it whole.</dd>
          <dt>Short line</dt><dd>Fewer feet than the rest, often leaving room for a pause or an action.</dd>
        </dl>
      </Shelf>

      <Shelf id="forms" n="06" title="Forms" byline="Meters in use">
        <dl class="defs"><template v-for="f in forms" :key="f.name"><dt>{{ f.name }}</dt><dd>{{ f.what }}</dd></template></dl>
      </Shelf>

      <Shelf id="shakespeare" n="07" title="Who speaks in what" byline="Shakespeare and Milton">
        <p><strong>Shakespeare</strong> changes meter for a reason. In <em>A Midsummer Night’s Dream</em> the lovers and the court speak iambic pentameter, the workmen prose, and the fairies’ spells and Puck’s farewell are largely trochaic tetrameter: <NuxtLink :to="to(ex.puck!)">{{ ex.puck!.text }}</NuxtLink> The witches in <em>Macbeth</em> chant in it too.</p>
        <p><strong>Milton</strong> wrote all of <em>Paradise Lost</em> in unrhymed iambic pentameter, and varies it constantly: <NuxtLink :to="to(ex.spondee!)">{{ ex.spondee!.text }}</NuxtLink></p>
      </Shelf>

      <Shelf id="here" n="08" title="In Utenat" byline="Where to find it, and how far to trust it">
        <ul class="points">
          <li><strong>A scene or poem:</strong> its meter is in the reader’s left column, or on a phone in the sheet under the scene’s number.</li>
          <li><strong>A line or speech:</strong> press its number or the speaker’s name, then Meter.</li>
          <li><strong>Any selection:</strong> select the words, then press Meter.</li>
          <li><strong>The marks themselves:</strong> turn on “Stress marks over verse” in <NuxtLink to="/settings#text">Settings</NuxtLink>. Change any of them from the line’s menu, and the meter follows yours.</li>
        </ul>
        <p><strong>How it works.</strong> Long words take their stress from the CMU Pronouncing Dictionary. A short list of words may be said shorter, as poets of the time did (“heaven”, “our”, “every”). The line is fitted to iambic and trochaic patterns, and the closest is named. It is plain arithmetic, done in advance; no AI is used.</p>
        <p><strong>How far to trust it.</strong> On verse whose meter is known, it names the expected meter for about 97 lines in 100 of the sonnets and 93 in 100 of <em>Paradise Lost</em>. Some of those texts were used to adjust it; on eight plays that were not, it named iambic pentameter for 77 to 93 lines in 100, the rest being songs, short lines, long lines, and its own mistakes. The figures say how often it agrees, not that each line’s marks are the best reading, and it is less sure of late Shakespeare and of songs. It knows only iambic and trochaic lines: it cannot recognize anapests or dactyls, and it can force a name onto verse that has none. It says nothing of prose, the King James Bible, or your own texts.</p>
      </Shelf>

      <Shelf id="thanks" n="09" title="Acknowledgments" byline="With thanks">
        <p>These are the titans of my own education, and I am grateful to them.</p>
        <dl class="thanks">
          <div>
            <dt>Richard Tillinghast</dt>
            <dd class="mono">University of Michigan</dd>
            <dd>Whose class changed the way I read and heard poetry, and to whom I owe my love and awareness of meter and poetic form.</dd>
          </div>
          <div>
            <dt>Paul Fussell</dt>
            <dd class="mono"><cite>Poetic Meter and Poetic Form</cite> (1965; revised 1979)</dd>
            <dd>Whose book shares the credit for that love of meter and form.</dd>
          </div>
          <div>
            <dt>Robert Hellenga</dt>
            <dd class="mono">Knox College, Galesburg, Illinois</dd>
            <dd>Who introduced me to British literature.</dd>
          </div>
          <div>
            <dt>Terrence J. Riddell</dt>
            <dd class="mono">Quincy College, now Quincy University</dd>
            <dd>To whom I owe my love of literature.</dd>
          </div>
          <div>
            <dt>Donald Schweda</dt>
            <dd class="mono">Quincy College, now Quincy University</dd>
            <dd>My father, who taught there and was a Whitman scholar.</dd>
          </div>
        </dl>
        <p class="mono">The author of Utenat</p>
      </Shelf>

      <NuxtLink to="/" class="back">← Back to the library</NuxtLink>
    </main>
  </div>
</template>

<style scoped>
.app { flex: 1 0 auto; display: flex; flex-direction: column; }
.page { padding: var(--s10); max-width: 80rem; display: flex; flex-direction: column; gap: var(--s10); }
.page p { margin: 0; line-height: 1.6; }
a { color: var(--fg); text-decoration: underline; text-underline-offset: 3px; }
.mono { font-family: var(--mono); font-size: 13px; color: var(--mu); }
.scan { margin: 0; padding: var(--s4) 0; border-top: 2px solid var(--fg); border-bottom: var(--rule-w) solid var(--ru); }
.feet { display: flex; flex-wrap: wrap; gap: 8px 14px; font-size: 25px; font-weight: 600; line-height: 1.2; }
.feet i { display: block; font-style: normal; font-family: var(--mono); font-size: 16px; font-weight: 400; letter-spacing: .5em; color: var(--mu); }
.feet span + span { border-left: var(--rule-w) solid var(--ol); padding-left: 14px; }
figcaption { margin-top: var(--s3); font-family: var(--mono); font-size: 13px; color: var(--mu); }
ol.points { list-style: decimal; }
ul.points { list-style: disc; }
.points { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: 10px; line-height: 1.55; }
.tablewrap { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; min-width: 34rem; }
th, td { text-align: left; vertical-align: top; padding: 10px var(--s4) 10px 0; border-bottom: var(--rule-w) solid var(--ru); line-height: 1.45; }
thead th { font-family: var(--mono); font-size: 12px; font-weight: 400; color: var(--mu); text-transform: uppercase; letter-spacing: .06em; }
.lengths { list-style: none; margin: 0; padding: 0; width: 100%; display: grid; grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); gap: var(--s3); }
.lengths .n { display: block; font-size: 44px; font-weight: 800; font-stretch: 80%; line-height: 1; }
.defs { margin: 0; display: grid; grid-template-columns: 11rem minmax(0, 1fr); gap: 12px var(--s4); line-height: 1.5; }
.defs dt { font-weight: 800; }
.defs dd { margin: 0; }
.thanks { margin: 0; width: 100%; }
.thanks > div { padding: var(--s4) 0; border-top: var(--rule-w) solid var(--ru); }
.thanks dt { font-size: 28px; font-weight: 800; font-stretch: 85%; letter-spacing: -.01em; line-height: 1.1; }
.thanks dd { margin: 6px 0 0; line-height: 1.5; }
.back { min-height: var(--target); display: inline-flex; align-items: center; }
@media (max-width: 600px) {
  .page { padding: var(--s6) var(--s4); }
  .defs { grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .defs dd { margin-bottom: 12px; }
  .feet { font-size: 22px; }
}
</style>
