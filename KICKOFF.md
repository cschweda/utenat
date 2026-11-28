# Utenat: kickoff prompt for Claude Code

Paste everything below the line into Claude Code, in a repository that contains `HLD.md`, `DESIGN.md`, `ROADMAP.md`, `UI.md`, and the `ui/` folder.

---

You are helping me build **Utenat** ("by heart" in Norwegian), a free, open-source web app for reading Shakespeare with help and memorizing passages from it. I'm Chris, a senior web developer. I work in Nuxt daily, so skip beginner explanations and tell me about trade-offs instead.

Read `HLD.md` first for the overview. Then read `DESIGN.md` and `UI.md` in full, and open the files in `ui/`, before you do anything else. Which file wins:

- **Scope** comes from this prompt. You are building phase 1 only.
- **Behavior and data** come from `DESIGN.md`. It specifies phases 1 and 2; read phase 2 so you leave room for it, and build none of it.
- **Look** comes from the mockups in `ui/` (`meter-desktop.html`, `meter-phone-read.html`, `meter-phone-recite.html`), with `ui/tokens.css` as the token values. Match them closely: Swiss grid, dark by default, square corners, hairline rules, one lime accent. Where `UI.md` and a mockup differ, the mockup wins; `UI.md` explains the mockups and covers what a static screen cannot show (states, keys, accessibility). The mockups show some phase 2 and 3 features; open `ui/meter-desktop.html#phase1` to see exactly the phase 1 screen.
- `ROADMAP.md` is later work. Skim it once. Build nothing from it.
- If two files disagree in any other way, stop and ask me.

## What we are building now

**Phase 1, the memorizing loop:** three plays (Macbeth first, then Hamlet and King Lear) that I can read, hear, and memorize, plus monologues of my own that I upload or paste. Once that loop works, two more sources, Donne's poems and Milton's, so I can see how the app copes with source material that isn't Folger and isn't a play.

Phase 1 is done when I have memorized one speech from each of the three plays, and one monologue I uploaded myself, using only the app. Every decision should serve that test. Donne and Milton are not part of the test; they show whether the data model and the reader hold up beyond Shakespeare.

Not in phase 1: recording my own voice, scansion, word glosses, the Build and Listen drills, the service worker and offline caching (the web app manifest is in phase 1), the high-contrast theme, any language-model call, any server-side code, paraphrases, explain-selection, multi-speaker scripts, scene mode, packs, authors other than Shakespeare, Donne, and Milton. Where a later phase needs room in the data model, leave the room and build nothing in it.

## Step 0: the source check. Stop when it is done.

Write no app code in this step. Produce one file, `SOURCES.md`, then stop and wait for my go-ahead.

What is already established (see Phases in `DESIGN.md`): the Folger Shakespeare texts are licensed CC BY-NC 3.0. We may convert and publish them on a free site with credit to Folger Digital Texts, a link to the license, and a note that the text was changed. The Folger's site software and HTML are not covered, so use only the downloadable text files and none of their page code.

Answer these in `SOURCES.md`:

1. **Confirm the license.** Read <https://folger.edu/copyright-policy/> yourself and quote the sentences that govern the Shakespeare texts. Tell me if anything differs from the summary above. Draft the exact credit line the app and the repository should carry.
2. **What the files encode.** Download Macbeth in both the Folger XML and the TEI Simple formats from <https://www.folger.edu/explore/shakespeares-works/download/> into `sources/folger/`. Report what each format gives us, with a short real sample for each: word-level ids, headwords or lemmas, how spaces and punctuation between words are encoded, line numbers, verse versus prose, verse lines shared between speakers, stage directions, and how passages that differ between early printings are marked. Say whether the files carry a version or date we can record. Recommend one format as the converter's input and say why. The license allows the source files and the converted output to be committed, so commit both, each folder with its license and credit file.
3. **A proposed data schema.** Based on what the files really contain, propose a compact JSON shape for one play, following the data model in `DESIGN.md`: words with stable ids; speeches, lines, drill units, and stage directions as ranges over those words. Show how the exact printed text, spaces included, is rebuilt from the words. Leave room for a per-word syllable count and stress marks (phase 2). Explain how ids stay stable when the data is rebuilt, and estimate the file size for Hamlet.
4. **Open risks.** Anything you found that contradicts `DESIGN.md`.

If you cannot reach a site or download a file, tell me which one and I will put it in `sources/` by hand. Do not substitute a different edition of the text without asking.

## Step 1: phase 1, in nine milestones

After I approve `SOURCES.md`, build in this order. Finish each milestone with passing tests, an entry under Unreleased in `CHANGELOG.md`, and one commit, then give me a two-line summary and what to try in the browser. Don't start the next milestone until the current one works.

1. **Scaffold.** Nuxt 4, Nuxt UI v4, pnpm, TypeScript strict, static generation with client rendering (`nuxt generate`). The output is plain files, served by nginx on my DigitalOcean droplet, which is provisioned with Laravel Forge. Give me the Forge deploy script (install with pnpm, generate, point the site at the output folder) and the nginx rules for deep links that survive a reload and for long caching of hashed assets and play data. Use nothing specific to any host, and no server code in phase 1. Bring in the tokens from `ui/tokens.css`, with dark (default) and light themes and self-hosted fonts. Nuxt UI's defaults are rounded and soft; override them until the screens match the mockups (radius 0, no shadows). Nothing may fetch from a third party at runtime: bundle any icons into the client so `@nuxt/icon` never calls the Iconify API, and turn off remote font providers in `@nuxt/fonts`; check the network panel of the generated site to prove it. Vitest, Playwright, and axe wired in. `LICENSE` (MIT, for the code), `.gitignore`, and `CHANGELOG.md` already exist; keep them, and add a `libraries/shakespeare/LICENSE.md` for the text with the credit line from `SOURCES.md`.

   **Web app manifest**, so I can add Utenat to the Home Screen. On iOS, Safari clears a site's storage after seven days without a visit unless it is on the Home Screen, and the phone is where I will drill. Name "Utenat", short name "utenat", `display: standalone`, `start_url` and `scope` `/`, `background_color` and `theme_color` `#0B0B0C`, a `theme-color` meta tag for each theme, `apple-mobile-web-app-capable`, and icons at 192, 512, and 512 maskable, plus a 180px `apple-touch-icon`. Draw the icons in the Meter style from the `og/` image: the lowercase wordmark or a "u" in Archivo 800 on `#0B0B0C`, square, no rounding of your own. No service worker; that is phase 2. Add a short "Add to Home Screen" note on the library page for iOS Safari, and tell me there that a Home Screen app keeps its own storage, separate from the Safari tab, so I should start using it from the Home Screen or move my data across with backup and restore.
2. **Converter.** A Node script, `scripts/convert-folger`, that turns a source file into one JSON file per play under `libraries/shakespeare/`, stamped with the source version. Build it against Macbeth, then run it on Hamlet and King Lear. Tests must compare its counts (acts, scenes, speeches, lines, words) against the source file, and must cover a shared verse line, a prose speech, and a stage direction inside a speech.
3. **Core and storage.** Framework-free TypeScript in `core/`: the model types, a loader, range helpers, and the review scheduler (five boxes with the intervals and rules in Practice modes in `DESIGN.md`, plus the "memorized" test). Unit-tested, no Vue imports. Then local storage: IndexedDB through Dexie for settings, my texts, passages, beats, attempts, and review state, with a schema version and a request for persistent storage. Saved records note the source version they were made against.
4. **Reader.** Hamlet and King Lear include passages found in only one early printing: show everything the Folger text includes, keep its marking in the data, and add no switch for it in phase 1. A library page with the three plays, and a reading view with act and scene navigation, line numbers, speaker labels, verse and prose laid out differently, and stage directions styled apart. A menu on every line and every speech, reachable by keyboard, offering the same actions as a text selection. Build the desktop and phone layouts from the mockups together, not one after the other.
5. **Say it.** Read a selection, a speech, or a passage aloud with the browser's speech synthesis. Queue one line or sentence at a time and highlight the line being spoken. A voice picker lists the available voices grouped by accent, with preview and speed, defaults to a local British English voice when one exists, and remembers the choice per library (Shakespeare and My texts each keep their own). Voices that are not local send the text to their vendor: mark them, leave them off by default, and require a separate opt-in before one is used on an uploaded text. A small pronunciation table respells elisions for the voice only.
6. **Passages and drills.** "Learn this" turns a selection into a passage. Then four drills: Read (mark beats), Hide (three levels; punctuation stays visible in the first two), Recite (blank screen with a "Line!" prompt that shows three words at a time, never past the current unit), and Review. The drills are self-checked: the app cannot hear me, so after each drill unit one control shows the text for me to check myself and another marks it missed. A prompt or a miss counts against the unit, and the trouble-spot bar beside each line shows the result. Verse is hidden and prompted a line at a time; prose a sentence at a time; stage directions and other speakers' lines are never hidden or counted. Build the two states and the key table in Drill screens in `UI.md` exactly: the whole loop runs from the space bar on a desktop and from the three large controls on a phone.
7. **My texts.** I upload a plain `.txt` file or paste a monologue, and give it a title and author. It becomes a private work with one speaker and gets the same reader, Say it, and drills as a Shakespeare speech. Keep the file's line breaks as lines; split unbroken prose into sentences; never alter the wording or punctuation. Its word ids are assigned once at import and never renumbered. They live only in the browser's storage and the backup file, never in the repository or the build, because most of what I will add is under copyright.
8. **Backup.** Export everything in storage to one backup file and restore from it. Prompt me to back up after meaningful work.
9. **Donne and Milton.** Start with a source check like step 0 and stop for my approval: propose a public-domain edition for each, with candidates such as Grierson's Oxford *Poems of John Donne* (1912) and Beeching's Oxford *Poetical Works of John Milton* (1900); confirm each is public domain and where a clean digital text of it comes from; and report how it numbers lines, marks stanzas and indentation, and titles its poems. Then convert both into `libraries/donne/` and `libraries/milton/`, each folder with its own license and credit file, in the same schema as Shakespeare. These sources have no word ids, so the converter mints them once, in steps of 10, and commits an id map beside the source so a rebuild never moves them (see `SOURCES.md`). Start with *Paradise Lost* (twelve books, cited as book.line, with a prose Argument before each book) and the *Songs and Sonnets*. Keep each line's indentation, which is part of a Donne stanza's shape, and keep stanza breaks. The mockups show only a play: before building, propose how the reader shows a poem (title, stanza breaks, indentation, and what replaces the scene grid in the rail: a list of poems for Donne, the twelve books for Milton) in the Meter style, and wait for my approval. Say it, Learn this, and all four drills must work on both with no special cases in `core/`. A Shakespeare-only assumption that breaks here is a bug in the earlier milestones; fix it there.

Then stop and tell me phase 1 is ready for the test. If milestones 1 to 8 are done before 9, tell me then too, so I can start drilling while 9 is built. Do not start phase 2.

## Standards

- **Accessibility is a requirement, not a pass at the end.** WCAG 2.2 AA. Every action works by keyboard. Nothing depends on selecting text with a pointer. In Hide and Recite, concealed words are withheld from assistive technology as well, and a reveal is announced once in a live region. Respect reduced motion. Run axe in the Playwright suite at every milestone.
- **Design.** Match the mockups in `ui/`: the Meter direction, a modern take on Swiss grid design with dark mode by default. Keep the tokens in one place so the look can be changed without touching components. The play text is the page; controls stay out of its way. Let me change text size and line spacing.
- **Text is exact.** Never normalize punctuation, capitals, or line breaks in any text. Respelling for the voice happens only in the string sent to speech synthesis.
- **Privacy.** The app itself makes no network calls after it and a play have loaded. The only way text leaves the device is a non-local voice I have switched on. No analytics yet.
- **Code.** Small modules, plain names, comments only where the reason isn't obvious. Don't add a dependency when thirty lines would do; tell me when you add one and why.
- **Tests.** The converter and `core/` need real unit tests. Each milestone needs at least one Playwright test that does what a user would do. Speech synthesis is not available in a headless browser, so put it behind a small interface and test with a fake; say clearly which behavior is covered only by my manual testing.

## How to work with me

- Ask before you make a choice that is hard to reverse: the schema, the id scheme, the storage layout, the URL structure.
- When something in `DESIGN.md`, `UI.md`, or a mockup turns out to be wrong or unbuildable, say so and propose the change. Don't quietly build around it. I will update the files.
- Keep a short `NOTES.md` of decisions made and questions still open, so a new session can pick up where this one stopped.
- If you are unsure whether something belongs in phase 1, it doesn't. List it in `NOTES.md` under "later."

Start with step 0 now.
