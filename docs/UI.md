# Utenat UI direction: Meter

This is the chosen look. It treats the play text as data: a strict grid, ruled lines, numerals as graphics, and small charts built from plain rectangles. It is Swiss in discipline and closer to an instrument panel than a poster.

## Reference files

Everything needed to build from is in `design/` and `assets/` at the root of the repository:

| File | What it is |
| --- | --- |
| `design/tokens.css` | The token values: color for dark, light, and high-contrast themes, type, space. The source of truth for numbers. |
| `design/meter.css` | Reference styles showing how the components are put together from the tokens. |
| `design/meter-desktop.html` | The desktop reading screen. Open it in a browser. A strip at the bottom switches themes and switches between "phase 1 only" and "everything." |
| `design/meter-phone-read.html` | The phone reading screen, 390 by 844. |
| `design/meter-phone-recite.html` | The phone Recite drill. |
| `assets/screenshots/*.png` | Screenshots of the above, dark and light. |
| `assets/fonts/` | Archivo and JetBrains Mono as variable fonts, with their Open Font License texts. |
| `design/ref.js` | Sample data and helpers for the mockups only. Not app code. |

**The mockups are the source of truth for the look.** Match them: layout, proportions, type, color, spacing, and feel. Where this file and a mockup differ, the mockup wins. This file explains the mockups and covers what a static screen cannot show: interaction, states, keyboard use, and accessibility. If something in a mockup cannot be built or fails WCAG 2.2 AA, say so and propose a change to the mockup; do not quietly diverge.

The HTML files are written by hand to show the look. They are not components to copy: build the real ones in Vue from the tokens, so that they look the same.

What the mockups show beyond phase 1: stress marks, the word gloss, "Record mine," the recording waveform, and the Build and Listen modes are phase 2; the paraphrase is phase 3. The "Phase 1 only" switch on the desktop mockup (or `meter-desktop.html#phase1`) shows exactly what phase 1 builds.

## Principles

- **The text is the page.** Everything else is a rail, a rule, or a mark beside it.
- **Data marks are rectangles.** Bars, squares, ticks. No icons where a mark will do, no illustrations.
- **Square corners, hairline rules, flat color.** No shadows, no gradients, no rounded cards.
- **One accent, used as a fill.** Never as text color.
- **Two typefaces.** A grotesque with width variation for everything read; a monospace for everything measured.

## Tokens

Keep these in one place (CSS custom properties or the Nuxt UI theme) so nothing in a component is hard-coded.

### Color

| Token | Dark (default) | Light |
| --- | --- | --- |
| `--bg` page | `#0B0B0C` | `#F4F4F2` |
| `--fg` text | `#F2F2EE` | `#0B0B0C` |
| `--mu` secondary text | `#9A9A94` | `#5E5E59` |
| `--ru` hairline rules | `#2A2A2C` | `#CFCFC9` |
| `--ol` outline of a control with no text | `#646466` | `#86867F` |
| `--pn` side panel | `#141416` | `#EAEAE6` |
| `--ac` accent fill | `#D7FF3F` | `#D7FF3F` |
| `--ai` text on accent | `#0B0B0C` | `#0B0B0C` |

Rules for the accent:

- Text on the accent is always `--ai`. The accent is never a text color.
- In the dark theme the accent may stand alone as a data mark (the trouble-spot bar, the current scene).
- In the light theme lime on the page fails the 3:1 contrast needed for meaningful graphics. There, data marks use `--fg` at stepped opacity, and any accent fill that carries meaning gets a 1px `--fg` outline.
- A third, high-contrast theme uses pure black and white for `--bg` and `--fg`, `--mu` equal to `--fg`, and 2px rules.

Check every text pair at 4.5:1 or better, including the 12px labels.

`--ru` is for decorative rules only and is too faint (about 1.4:1) to be the only thing that shows a control. A control with no text of its own, such as a scene square or a progress box, is outlined in `--ol`, which meets 3:1 on the page and the panel. Buttons with a text label may keep the `--ru` border, as in the mockups.

### Type

- **Reading and interface:** Archivo, variable, width 75 to 125 and weight 400 to 800. Fallback Helvetica, Arial, sans-serif.
- **Measured things:** JetBrains Mono, 400 and 600. Line numbers, labels, stress marks, locations, counts.
- Both fonts are in `assets/fonts/` under the Open Font License. Self-host them so the app works offline.

| Use | Size / line height | Weight | Width | Notes |
| --- | --- | --- | --- | --- |
| Scene numeral | 120px / 0.9 | 800 | 80% | Letter-spacing -0.04em |
| Play text, verse | 26px / 1.35 | 500 | 100% | User can scale 80% to 160% |
| Gloss headword | 30px / 1.1 | 800 | 85% | |
| Body and notes | 16px / 1.5 | 400 | 100% | |
| Wordmark | 22px | 800 | 112% | Lowercase "utenat" |
| Labels | 12px / 1.3 mono | 400 | | Uppercase, letter-spacing 0.08em, numbered "01 · Word gloss" |
| Line numbers | 13px mono | 400 | | `--mu` |
| Stress marks | 11px mono | 400 | | `--mu`; a user-set mark in `--fg` |

### Space and grid

- Base unit 4px. Use 8, 12, 16, 24, 32, 40, 48.
- Desktop: three columns. Left rail 320px, text column fluid, right panel 320px, divided by 1px `--ru` rules, 32 to 40px padding inside each. The text column must be wide enough that a full pentameter line does not wrap at the default size; wrapped lines get a hanging indent.
- Below about 900px the rail and panel stack under the text, in that order.
- The phone is a main way to use the app, especially for drilling with headphones. See "Phone" below.
- Every interactive target is at least 44px in both directions, with the scene squares (24px) as the one exception.
- Radius 0 everywhere.

## Components

### Top bar

The mark (an 18px square in the accent with a 2px `--fg` outline: the scene grid's current-scene square, "you are here"), the wordmark, then the location in mono ("Shakespeare / Macbeth / 1.7 / lines 1–7"), then the theme button. One hairline rule below.

### Library

One **shelf** per author, then My texts. Each shelf opens with a 2px `--fg` rule across the page; under it, a left column (17rem) holds the shelf's number in the mono label style, the name at 44px weight 800 (36px below 900px), and a mono byline with the full name and dates (`byline` in `utenat.config.ts`). The works sit in the right column, one ruled row each: number, title, and what is saved. The author is not repeated on each row. Below 900px the columns stack.

### Left rail

1. **Scene numeral.** "1.7" at display size with a mono label above it. For My texts, show the piece's initials or a line count in the same slot.
2. **The play, by scene.** One row per act, one 24px square per scene, 4px apart. The current scene is filled and also carries a 2px `--fg` outline, so it is not marked by color alone. Each square is a link to that scene with an accessible name such as "Act 2, scene 3."
3. **Practice.** The modes as a two-column grid of square buttons. The active mode is the accent fill, in weight 700, with `aria-pressed`.

### Poems (Donne, Milton)

A poem is drawn with the same ruled rows as verse in a play, with two additions from the source: **indentation**, 1.25em per step (0.75em on a phone), as the edition prints it, and a **20px gap** before each stanza or verse paragraph that follows a blank line (14px on a phone). Paradise Lost has no blank lines; each verse paragraph begins on an indented line, as in the book. There are no speaker names. Paradise Lost's prose Argument stands between the book's title and its first line, in the stage-direction style (italic, secondary color), under the label "The Argument".

The section is named, not numbered by act and scene: the poem's title (or "Book IV") stands above the first line in weight 800, and in the rail the scene grid becomes **the contents**, a list of titles under the source's parts (Songs and Sonets, Elegies, Satyres, Holy Sonnets, Divine Poems), the current one marked by an accent bar and weight 700. The numeral is the book's number, or the poem's place in the list. Lines are cited as "1.263" in Paradise Lost and "The Flea 5" in Donne.

Flagged for Chris: this layout was decided while building, not drawn in a mockup first.

### Famous passages

A section in the left rail, under the scene grid (and in the phone's scene sheet): the famous passages of the play, each a link to its first line, with the line number and speaker in mono. The list is curated in `libraries/shakespeare/famous.json` by scene and opening words; the reader finds the line, and a test checks each entry.

### Text settings

Not in the mockups; added in milestone 4. Desktop: a "Text" section in the left rail, under the scene grid, with Size (A− / A+) and Spacing (− / +) as square buttons with the value in mono between them. Phone: the same controls in the scene sheet opened from the numeral. The ranges and steps are in `utenat.config.ts` (`reader`).

### Say it

Desktop: the right panel from the mockup, sticky so it stays in view. "01 · Say it", one bar per chunk being read (at most 40), filled as the voice advances, "Plays this scene" or "Plays your selection" in mono, Play / Stop (`btn-solid`), and "Voice: British" opening the voice picker. Phone: the strip pinned to the bottom, with a 48px play/stop button and the voice and speed; scrolling stops above it. The line being read gets the panel color and a filled bar beside it.

The voice picker (a dialog on desktop, a sheet on the phone): speed, then voices grouped by accent, then "Switch voices when the speaker changes" with the second voice as a select, with the library's preferred accent first, each with "On this device" or "Online: sends the text to the voice’s maker" and a Preview button. Online voices are disabled until "Allow online voices" is ticked, with a second, separate box for your own texts.

### Passage page (Read, Hide, Recite, Review)

Same grid as the reader. The rail: the passage's title and span, "Back to the scene", the four modes as the 2×2 Practice grid (the active one in the accent), Hide's three levels when in Hide, the beat to drill when the passage has beats, and "Delete this passage" (pressed twice). Read's panel: Say it, then "02 · Beats" with a name field per beat. A drill's panel: the beat or "The whole passage", one progress box per counted line, the caption, "Line!", Check (Next once checked), Missed, and the key hint. Phone: the same controls in the lower third above a mode bar, as in the Recite mockup.

Recite leaves hidden lines empty, with the cursor on the line being said. Hide draws hidden words as underlined boxes about their width; level 2 keeps the first letter (and a leading apostrophe). Lines already said, cues, and stage directions are in `--mu`; the line being said has the panel color.

### Internal pages

Settings, Backup, Add a text, Security, and Technical details follow the library page: a **page head** (`PageHead`: a mono label, the title at 64px weight 800, a lead in `--mu`), then numbered **shelves** (`Shelf`: a 2px `--fg` rule across the page; a 17rem left column with the number, the name at 36px weight 800, and a mono byline; the content in the right column, at most 46rem). Shelves stack below 900px. Dark by default, like every page.

### Top bar

The wordmark, where you are (mono), then **Security**, **Technical**, **Settings**, and the theme button. Below 760px the links and the theme button fold into **Menu** (three bars and the word, with `aria-expanded`): a panel under the bar, the links at 24px weight 800, the current one marked by an accent bar; it closes on Escape (focus back on Menu) and when a link is followed. The phone reader keeps its own bar; the same pages are linked from its scenes sheet.

### Build and Listen

**Build** and **Listen** join Read, Hide, Recite, and Review in the passage page's Practice grid. Build runs as Recite on a growing stretch: the drill panel's label reads "Build · stage 2 of 4", and when a stage is done a large accent **Next: add beat 3** (or "add the next lines") sits above Again. **Listen** shows the text as in Read, with the line being read highlighted, and puts a Listen panel where Say it and the beats were (at the foot of the screen on the phone): a large **Listen** button (Stop while reading), the reading count ("Reading 2 of 5"), and two choices, Readings (1, 3, 5, 10, or until stopped) and Pause (none, 2 or 5 seconds).

### Highlighting with a finger

On touch, a drag down the line numbers highlights whole lines at any time; a tap there still opens the menu. **Highlight**, in the phone strip (and in the right panel on a tablet), turns on a mode: a drag across the text highlights exactly the words it crosses, or a tap on the first word and then the last does the same without dragging (WCAG 2.5.7). A hint says which. The mode ends when something is highlighted, or with Escape, so a drag on the text otherwise always scrolls. Near the top or bottom a drag scrolls the page under it. The result is an ordinary selection, with the ordinary bar.

### Notes on the words

With **Notes on the words** on (the Text settings, off by default), a word or phrase with an editor's note has a dotted underline. Pressing it, or Enter or Space on it, opens the note in a dialog (a sheet on the phone): the words, the gloss, the longer note if there is one, and the credit. A line's or speech's menu offers **Notes on this line**. Dragging to select never opens a note. Where the editor died after 1955, the notice about other countries shows with the note and under the text. Never shown in the drills.

### Rehearse (scene mode)

`/<library>/<work>/rehearse/<section>?part=<part>`, from **Rehearse this scene** in the rail (the scenes sheet on the phone), wherever a section has named speakers. The text is drawn as in Recite, your lines hidden until said; the panel (at the foot on the phone) begins with **Your part**, **Start**, and how to run it: **What is given** (everything, the last words before your lines, only your lines), **After my line** (wait for a press, or go on after a time, with a pace), **Say the other parts aloud**, **Voices**, **Drill my lines**. Running: whose turn it is (a live region), the 120px accent button **I've said it** (Space), **Line!** (L), **Back** (B, the cue again), **Pause** (Escape), **Stop**. Your speech is one step however many lines it has. A page out of sight pauses. Each other speaker keeps a voice: the two chosen, then the other device voices in the language, then the same at another pitch and speed; an online voice only if it is the one chosen and allowed. A line said together ("ALL") is yours if you are among them. Nothing is scored or stored.

### Adding and editing your own text

One form (`TextForm`), at `/mine/new` and `/mine/edit/<id>`. Under the text, a fieldset **Speakers**: "This is a script" (checked when the text looks like one), the names found as checkboxes with how many speeches each begins, **Another speaker**, and whether brackets are stage directions. **How it will look** draws the result (open for a script). When editing, **What this changes** lists what would be deleted or must be checked; if anything would be deleted, Save asks to be pressed again, and its label says so. An edit is refused if the text changed in another tab.

### Sharing a backup

On a touch screen whose browser can share the file, **Share a backup** is the accent button and Download is beside it. Closing the sheet without sharing counts as no backup made. A browser that wants a second press (the file took too long to make) is told "The backup is ready. Press Share once more."

### Opening a backup

Backup's third shelf. Choosing a file (any type; the contents are checked) shows what it holds, then what adding it would do (worked out by a trial run), then **Add from this file** (the accent: adds what is missing, puts progress on a line drilled on both devices together (`core/merge.ts`), takes the newer note, stress marks, or recording, removes nothing) and **Replace everything instead…**, which opens a warning in place, takes focus, counts what would be deleted, and offers **First, save what is here now**, **Cancel**, and **Delete what is here and replace it**. API keys are untouched by both.

### Saving your own texts

Each of My texts offers **Save as a file (.txt)** (the rail; the scenes sheet on the phone), the library's My texts shelf **Save all as files (.zip)** once there is one, Backup **Save my texts as files**, and Add a text **Save as a file (.txt)** for what is typed. A status line names the file. Files are UTF-8, named "Title (Author).txt". A saved file is what was typed, exactly; a text added before the original was kept (29 November 2026) has no blank lines or indentation to save.

### Lexicon

In Shakespeare, the selection bar offers **Look up** and a line's menu **Look up a word**: a dialog (a sheet on the phone) with the words as buttons; pressing one shows its entries in Schmidt's *Shakespeare-Lexicon*, with the credit. One word alone is looked up at once. "[?]" marks what is missing from the source, and the credit says so. Nothing is offered when the lexicon is off.

### Meter

In the rail, under the scenes: a sentence on the section's meter and **Line by line**; on the phone, in the scene sheet. A line's or speech's menu, and the selection bar, offer **Meter**: a dialog (a sheet on the phone) with the sum, then each line, its name, and its marks as ruby text. Nothing is offered where there are no marks. The Meter page (`/meter`, in the top bar) explains meter; every quoted line from the library is checked by a test.

### Follow-ups and saved questions

In the Modern meaning dialog, under the answer: **Ask about these words**, a text field and an Ask button; questions in bold, answers below, in order. A note says each is another request and that the no-spoilers rule can slip. Closing the dialog abandons a request: its answer is neither shown nor kept. Settings, **Saved questions**: the save switch, then the words asked about, most asked first, each question a disclosure with its answer, model, and Delete; **Delete all** asks for a second press.

### Record (My voice)

The passage's sixth mode. The panel: a mono label (`My voice · n of m lines recorded`), a short explanation, and the 96px accent button **Record your reading**. While recording: the current line highlighted in the text as Say it does, `Recording line k of m` (live region), the big button becomes **Next line** (Space) or **Done** on the last line, and **Stop** (Escape). Where a passage has other speakers, **Record** chooses my lines, the other parts, or every line. Below, the lines as a list: label and first words, the clip's length, ▶ to play it, ● to record that line again alone. **Delete all recordings** asks for a second press. Microphone errors are shown in plain words (not allowed, none found) and logged.

### Compare (Record and compare)

The passage's eighth mode. The text is hidden until a recitation is recorded. The panel: the 96px accent button **Record from memory**, then **Stop** (Escape) with the time, then **Listen** / **Pause** / **Go on**. While it plays, the line being heard is highlighted and scrolled to. The place is estimated from the lengths of the lines; **Line back** and **Line on** (← and →) say which line is really being heard, and the estimate continues from there. **From the start**, **Record again**, **Save the audio**. Kept only in the page: never stored, in a backup, or uploaded. Nothing is scored.

### Stress marks

With **Stress marks over verse** on (the Text settings, or Settings), each word of a verse line carries its marks above it as ruby text: ˘ weak, / strong, mono 13px in `--mu`, the verse's line height raised to make room. Prose has none. A verse line's menu offers **Edit stress marks**: a dialog listing the line's words, each syllable a 36px square button (filled when strong, `aria-pressed`), with Save and, once edited, **Back to the suggestion**. The marks are labelled approximate wherever they are offered.

### Notes

The selection bar offers **Note**; each line's and speech's menu offers "Add a note to this line/speech". A line with notes ends in a small tag ("note", or "note 2"), mono 11px with a 3px accent bar on its left, which opens them. The note dialog (a modal; a sheet on the phone) shows the words each note is on, muted beside a 3px `--ol` rule, then the note in an editable box with Save and Delete (press twice); a new note gets its own box and **Save note**. The rail and the phone's scenes sheet list **Your notes** in reading order (line, then the note's start), each opening its note. Notes show in the reader and in a passage's Read mode only.

### Bottom bar and Logs

Every page ends with a bar under a 2px `--fg` rule, in mono 13px: **GitHub**, **Changelog**, **Logs** on the left; the running version and its commit (a link to it) on the right, read from the deployed `version.json`. On the phone it clears the Say it strip. **Logs** (`/logs`) is an internal page: one shelf with the always-on note about API errors, the switch for everything else, and the log (newest first, each entry's details in a scrollable block), with Download and Clear.

### Security and Technical details

Security: how your API key is kept (and what no web page can protect against), what leaves your browser, the audits (the newest open, older ones in a closed `details`, each finding with its severity, issue, fix, status, and commit), and how to report a problem. The record is `security/audits.json`, which also writes the README's Security section. Technical details: Mermaid diagrams (drawn in the page's colors, redrawn on a theme change, each with a text description), the tools, and the AI usage policy.

### Modern meaning and Settings

The selection bar gains **Modern meaning** (between Listen again and Learn this) while it is on; each line's and speech's menu offers "Modern meaning of this line/speech", the keyboard and screen-reader way in. It opens a modal (a sheet on the phone): the selected words, muted, beside a 3px `--ol` rule; then the meaning at 20px; then a mono byline naming the model and provider, "on your API key", and the caveat. Problems (no key, a rejected key, no credit, your own text not allowed) are an alert with **Open Settings →** in the accent. **Turn Modern meaning off** sits at the right of every state.

`/settings` follows the Backup page: numbered sections under hairline rules. Modern meaning first, its on/off switch at the top; provider radios marked "key saved" or "no key"; the model with its prices; a password field for the key ("Kept only in this browser…", with a link to get one); then Usage and cost (model, calls, approximate cost, total), Text, and Backup. The top bar carries a **Settings** link before the theme button; on the phone reader it is at the foot of the scenes sheet.

### Select and listen

Selecting words in the reader reads exactly them once. A small bar appears just above the selection, on the panel color with an `--ol` outline: "Listen again" and "Learn this" (the accent). It follows the selection as the page scrolls and goes when the selection does. Speaker names and line numbers cannot be selected.

### Line and speech menu

Every line number and every speaker name is a button that opens the menu for that line or speech. Desktop: one popover beside the button, on the panel color with an `--ol` outline, items highlighted with the accent fill. Phone: the same items in a sheet from the bottom. Phase 1 items: Say this line (or speech), Learn this line (or speech), copy the text, copy a link. On a passage's Read page: Say this line and Start a beat here.

### Text column

Each verse line is one grid row with a hairline rule above it:

`[line number 44px] [trouble-spot bar 12px] [stress marks above text]`

- **Stress marks** sit above the word they belong to: one inline box per word, with that word's marks spaced evenly across its width. This needs only a syllable count per word, not a split of the printed letters. Weak is `×`, strong is `/`. At reading size the marks are display only, because they are too small to be touch targets.
- **Editing stress marks** happens in a line editor: activating a line's "edit stresses" control shows that one line at about twice the size, each mark a button at least 44px square, flipped by tap, Enter, or Space, with arrow keys to move between marks.
- **Trouble-spot bar** shows how often the line needed a prompt, in five opacity steps of `--mark` (`--heat-1` to `--heat-5` in `tokens.css`). The lowest step is 50%, the floor that still meets 3:1 against the page in every theme. A line that has never needed a prompt has no bar. The bar carries a text equivalent for screen readers.
- **Highlight** for a selection or a glossed word is the accent fill with `--ai` text.
- Prose runs as a paragraph with no stress marks. Its line numbers sit in the margin every fifth line, and on the first line of each paragraph, so a short prose speech ("Who’s there?") is never unnumbered.
- Speaker names are 14px, weight 800, uppercase, letter-spacing 0.14em.
- Stage directions are italic in `--mu`.
- A verse line shared between speakers is laid out as one line. Each share starts on its own row under its speaker's name, and the second share is indented so that it begins where the first one ended, the usual stepped layout. Each share shows its own line number, as Folger numbers them.
- A one-line key below the text explains the bar and the marks.

### Right panel

Numbered sections separated by hairline rules, in this order: Word gloss (phase 2), Paraphrase (labeled machine-written; phase 3), Say it. The numbers count only the sections shown, so in phase 1 Say it is `01`. The primary action, "Learn this →", is a full-width accent button pinned to the bottom, left-aligned text.

**Say it** shows plain bars. Played bars are `--fg`, unplayed bars `--fg` at 30%. A device voice, the only voice in phase 1, has no waveform, so it shows one bar per line, filled as each line is spoken (the "Phase 1 only" view). A recording (phase 2) shows its waveform. Controls: Play, the voice name, and from phase 2 "Record mine."

### Drill screens

Same grid. The right panel is replaced by the drill's state: which beat, the review boxes as a row of squares, and three controls: "Line!" for a prompt, "Check" to show the text, and "Missed." "Line!" is the one accent button. In Recite the text column is empty except for line numbers, rules, and optionally the stress marks.

Each drill unit goes through two states. Keys are the same on every drill screen; a Bluetooth clicker's forward key acts as Space.

| State | Space | L | M | Phone controls |
| --- | --- | --- | --- | --- |
| **Saying.** The unit is hidden; a cursor marks it | Check: show the whole unit | Line!: show the next three words of this unit, never past its end. Each press shows three more and counts as a prompt | Missed: show the unit, mark it missed, go on | Line!, Check, Missed |
| **Checking.** The unit is shown | Next: go on. Counts as said without help unless a prompt was used | (nothing) | Missed: mark it missed, go on | Line! is disabled; Check becomes Next; Missed |

So a clean run is Space, Space for each line, and the one-key loop holds. The progress box for a unit fills only when it was said without help. Units that belong to other speakers, and stage directions, are shown in `--mu` and skipped; they are never hidden or counted. A reveal is announced once in a polite live region.

## Phone

Designed at 390 by 844. Two screens are mocked up: reading and the Recite drill. One column, full width, 16px side padding.

### Reading

Top to bottom:

1. **Top bar.** The scene numeral at 44px, then the play title (14px, weight 800, uppercase) over the location in 12px mono, then the theme button.
2. **Text.** Each line is a grid row: `[line number 22px] [trouble-spot bar 8px] [text]`, with a hairline rule below. Verse at 19px / 1.4, weight 500. Long verse lines wrap with a hanging indent; never shrink the type to avoid a wrap. The text scrolls; nothing else does.
3. **Say it strip.** A 48px play button, the voice name and speed, and "Learn this →" as the accent button. Pinned above the mode bar on the panel color.
4. **Mode bar.** Four equal buttons, 56px high: Read, Hide, Recite, Review. The active one is the accent fill with weight 700.

The line menu (Say it, Learn this, and later Explain and Edit stresses) opens as a sheet from the bottom when a line is long-pressed or its number is tapped. Help for a word opens in the same sheet. The scene grid from the desktop rail lives in a navigation sheet opened from the scene numeral.

### Recite and the other drills

1. **Top bar.** The mode and location in mono, the passage's first words as a title, the theme button.
2. **Progress.** One box per drill unit in a single row. Filled means said without help; a 2px outline marks the current one. A mono caption says what the boxes mean.
3. **Text area.** Line numbers and rules only. Lines already said show in the secondary text color; the current line shows a cursor.
4. **Controls.** The lower third of the screen. "Line!" is one accent button about 168px high, so it can be hit without looking. Below it, "Check" and "Missed" side by side at 64px. On the phone these three replace the space bar.

Do not use the accent as a standalone mark in the light theme: the trouble-spot bar and progress boxes use the text color.

## Motion

Almost none. Theme change and reveals are instant or a 120ms opacity fade. Respect reduced-motion by removing even that.

## Not this

Rounded cards, pill buttons, drop shadows, gradients, emoji, decorative icons, a second accent color, centered layouts.
