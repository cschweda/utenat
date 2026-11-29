# Changelog

All notable changes to Utenat are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/). Phase 1 builds toward 0.1.0; each milestone adds an entry under Unreleased.

## [Unreleased]

### Fixed

- **Adding a backup lists everything it adds**: beats, stress marks, settings, and progress were added without being listed, and the page could say everything was here already. An empty note in a file no longer takes the place of one with words in it. (Security record K7–K10.)

### Added

- **A preview of linking**, at an address nothing on the site leads to (`linkPreview`), and `relay/start.sh`, which starts the relay unable to write a file or start a program. `docs/LINK.md` has the steps for installing it.
- **Linking two devices with a code**: built, and switched off (`linkOff: true`) until it has been reviewed and tried. A relay that keeps everything in memory (`relay/`), the cryptography with nothing but WebCrypto (`core/link.ts`), and the screens on Backup. The design is `docs/LINK.md`.
- Fixed: in Record, each clip after the first was stored with the line before it in front, and played both. Nothing was lost: clips already made are put right, exactly, when their passage is next opened or rehearsed.
- Fixed (second security review): restoring a backup checks it as strictly as adding one, and progress from a tampered file cannot put a line off.
- Fixed: a script with a word processor's line break after a name could not be saved, and a Fountain line of nothing but "*" became an empty line.
- Fixed (security review): a tampered or damaged backup, added, could overwrite progress, a note, or a recording, or store rows that stopped a page working; and one damaged recording made a whole backup unreadable.
- **Share a backup**, on phones and tablets that can: AirDrop, Files, Mail, or Messages, from the phone's own menu.
- **Add from this file works back and forth** between a phone and a computer. A line drilled on both keeps what happened on both, put together in the order it happened; of a note, stress marks, or a recording, the newer is kept. What it will do is listed before you press. Nothing is removed.
- Fixed: after adding a backup, trouble spots could count attempts in the wrong order.
- Fixed: in Record, every line but the last showed a length of 0:00. Lengths already stored stay wrong until a line is recorded again.
- **Scenes in your own scripts** (phase 7, first step). Headings (ACT, SCENE, INT., EXT., and Fountain's) begin scenes, each a page of its own, listed, and rehearsed one at a time. A script already added gets its scenes when it is next saved with Edit; nothing learned from it changes.
- Recordings are about a quarter of the size, in a kind that plays on every device where the browser can make it. Recordings already made stay as they are.
- Fixed: the second voice could be one of Apple's joke voices (Bells, Bubbles, …) when nothing better was found.
- **Rehearse** (phase 6, scene mode). Take a part in a scene of a play, or of a script of your own: the others' lines are given, each in a voice of its own, and it stops at yours. Press when you have said your line, or let it go on after a time you set the pace of. Run everything, only the last words before your lines, or only your lines; with voices or silent; Line! gives a few words. Drill my lines makes the scene a passage learned as your part. In Record, the other parts can be recorded too, and are heard in place of a voice.
- **Fountain** screenplays can be added, kept, and saved as they are.
- Fixed: a text of your own with certain spaces or breaks in it (em and full-width spaces, a word processor's line break) froze the page.
- **Your own texts** (phase 5). **Scripts:** names that begin speeches are found, shown to be corrected, and become speakers; words in brackets become stage directions. **Editing:** Edit this text, from its page; every word you leave keeps its passages, notes, recordings, and progress, and anything an edit would delete is listed before it is saved. **Layout:** blank lines and indentation are kept, and what you typed is kept exactly (a saved .txt is byte for byte what you typed). Texts added before this have no blank lines to show; paste them again with Edit.
- **Backups are .utenat files.** Older .json ones still open. **Add from this file** brings in what is missing and changes nothing you have; replacing everything now warns what will be deleted and offers to save it first. The theme is in the file; API keys and permissions never are.
- **Compare** (phase 5, Record and compare). A passage's new mode: say it from memory with the text hidden, then listen with the text scrolling alongside. The line shown is an estimate, put right with Line back and Line on. The recording is kept only until you leave the page, unless you save it as a file.
- **Save your own texts as files.** One as a plain .txt from its page, or all of them in a .zip from the library or Backup; on Add a text, what you have typed can be saved before it is added. A saved file can be added again with its title and author, and replaces nothing.
- Fixed: on phones a text of your own was labelled "Act 1, Scene 1".
- **Schmidt's *Shakespeare-Lexicon*** (third edition, 1902), from Perseus: all 20,099 entries. In Shakespeare, select words and press Look up, or choose "Look up a word" from a line's menu. Entries are downloaded two letters at a time, only when asked for. A reference or character missing from Perseus's text is shown as "[?]". `lexiconOff` takes the lexicon off the site.
- **Highlight with a finger.** On a phone or tablet, drag down the line numbers to highlight whole lines, or press Highlight and drag across the words (or tap the first and the last). Everything that works on a selection works on it: Learn this, Listen again, Note, Meter.
- Fixed: in prose, two line numbers on one row lay on top of each other, and the first could not be pressed.
- **Notes on Shakespeare** (phase 4), from the Yale Shakespeare (1917-1927), for 23 works: turn on "Notes on the words" in the text settings, and press an underlined word. Each note is tied to the words it explains and credited. Hidden in the drills. Any play's notes can be switched off.
- Fixed: selecting text with stress marks shown read the marks aloud as words.
- Fixed: a build kept publishing text files from earlier builds, so a library switched off was hidden but its file could still be fetched. The build now fails if any text is published that should not be.
- **Whitman**: seventeen poems of *Leaves of Grass*. **Eliot**: *The Waste Land*, with a notice that it is in the public domain in the United States only. Any library can be taken off the site with one setting (`librariesOff`).
- Fixed: on phones the selection bar could run off the left edge of the screen.
- **Meter.** The reader names the meter of a line, a speech, a selection, or a whole scene or poem, with each line's marks. A Meter page explains meter and scansion. Stress marks are better: commonly contracted words ("heaven", "our", "every"), silent "-ed", and light endings that carry a beat. Your own edited marks are kept.
- **Social card.** Shared links now show the card (`og:image`), which the site had never declared.
- **The King James Bible**: all 66 books (1769 text, from eBible.org), a chapter at a time, drilled by the verse. The translators' added words are italic. With suggested passages, and a notice about printing in the United Kingdom.
- **All of Shakespeare** (phase 4): 32 more plays, the sonnets, *Venus and Adonis*, *Lucrece*, and *The Phoenix and Turtle*, from Folger's XML, with stress marks and suggested passages. The library page groups the works. Prologues, choruses, and inductions have addresses of their own. Fixed: "Make every text available offline" left out stress marks.
- **Follow-up questions and saved questions** (phase 3). After a Modern meaning, ask about the same words; the conversation stays on that selection (limits in `utenat.config.ts`, `confusions`). The model is told the reader's place and asked not to reveal what comes later, which cannot be guaranteed. Each answer is kept in this browser and in backups (database version 4, `confusions`; backup format 5), listed in Settings by the words asked about most, with delete one, delete all, and an off switch. Answers about your own texts are kept only while sending those texts is allowed, and go when the text does.
- **Keyboard pass** (phase 2). Every page walked by Tab at 1440 and 320 pixels. Fixed: on phones, a focused line could sit behind the Say it strip; the page now keeps clear of it, with a test.
- **My voice** (phase 2, recordings). A passage's new **Record** mode: read it aloud, pressing Next line (or Space) at each new line, so each line is its own clip; any line can be recorded again alone, played back, or all deleted. Your recording becomes the passage's voice in Say it and Listen (lines not recorded keep the device voice). Recordings stay on this device (database version 3, `recordings` table) and go into backups as base64 (backup format 4), checked on restore (audio type, size limit from `utenat.config.ts`, `recordings`). The microphone is now allowed for this site only (`Permissions-Policy: microphone=(self)`); nothing is uploaded.
- **Stress marks** (phase 2, scansion). Verse can show a weak (˘) or strong (/) mark over each syllable: Settings, Text and theme, or the reader's text settings. The marks are suggested at build time from the CMU Pronouncing Dictionary (`sources/cmudict`, BSD license) and the meter, with early modern elisions ("th’", "o’er", "’tis", "lov’d") and sounded "-èd", fitted to iambic, an inverted first foot, or trochaic (`core/scansion.ts`, `pnpm scansion`), and are labelled approximate. "Edit stress marks" on a verse line's menu flips any syllable; your version is kept in this browser and in backups (database version 3; backup format 3), with "Back to the suggestion".
- **Build and Listen** (phase 2). Build learns a passage a piece at a time: the first beat, then the first two together, then the first three, until the whole passage is said at once (without beats, a few lines at a time: `drills.buildGroupLines`). Each stage is a Recite drill, recorded like the others; "Next: add beat 2" moves on. Listen reads the passage, or the chosen beat, aloud again and again with a pause between readings (`drills.listen`), with the line being read highlighted; nothing is recorded.
- **High-contrast theme** (phase 2): black and white, white rules at 2px, outlines on accent fills, from design/tokens.css. The Theme button cycles dark, light, high contrast; Settings offers the three by name. axe passes in high contrast on the library, a play, Settings, and Security.
- **Phase 2 begins. Offline:** after one visit, Utenat reads and drills with no connection. A small service worker of our own (`scripts/sw-template.js`, filled in at build time by `scripts/service-worker.ts` from Nuxt's client manifest) keeps the app (about 1.2 MB) when installed and each text the first time it is opened; Settings can store every text at once and shows the space used. Page loads go to the network first, so a deploy shows at once; requests to AI providers are never touched. DESIGN.md named the Nuxt PWA module; a hundred lines of our own keep the caching rules, the security policy, and the dependency list in our hands.
- **Notes.** Add a note to any selection (the selection bar's **Note**) or to a line or speech (its menu). A note is tied to its words by their stable ids, so it survives rebuilds of the text; a small tag after the line opens it; the rail (and the phone's sheet) lists your notes for the work. Edit or delete in place. Kept in this browser and in backups (backup format 2; a format 1 backup still restores), never sent anywhere. Shown when reading and in a passage's Read mode, never while drilling.
- **Two voices, each chosen.** The voice picker names them Voice 1 (the first speaker) and Voice 2 (the next), each with Preview. By default they are British device voices, one male and one female (Voice 1 male, Voice 2 the other kind), so each change of speaker is heard rather than the speeches running together: chosen by name in order of preference from known Apple, Windows, and Chrome voices (`voice.voicesByKind` in `utenat.config.ts`), never an online voice.
- **Logs** (`/logs`, linked in the new bottom bar): a debug log kept only in this browser. Every error from an AI provider is always logged, with everything the provider said (HTTP status, error type and code, its message, the request id, the model, the timing), so a rejected key or an empty credit balance is easy to tell apart; successful requests, Say it problems, backups, and app errors are logged once switched on. Never an API key (also scrubbed by pattern) and never your text. View, download (with the running version), or clear it.
- **A bottom bar** on every page: GitHub, the changelog, Logs, and the version that is running, with its commit.
- Two more rounds of hardening from automated review, recorded on the Security page (F1-F10): releases are built as .pending and named only once checked; rollback re-checks its candidate against its name; a re-run deploy runs every public check; a removed API key is gone from every open tab at once (a random revocation token per provider, the key re-read before every request); the own-text consent is read at the moment of sending.

- **Security page** (`/security`, in the top bar): how your API key is kept, honestly including what no web page can protect against; what leaves your browser; every security audit with its findings and fixes (the newest open, older ones collapsed); how to report a problem. The record is `security/audits.json`, which also writes the README's Security section (`pnpm security-readme`; a test keeps them in step).
- **Technical details page** (`/technical`, in the top bar): Mermaid diagrams of how the app works, where the texts come from, the deploy, Modern meaning, and the review boxes; the tools; the AI usage policy.
- **A red and blue team audit**, recorded on the Security page. Fixed: a crafted backup can no longer switch on online voices or set any setting it likes (restores accept only known, checked settings; consents live outside backups); a damaged backup is refused before anything changes; rollback never makes a failed release live; every page allows only its own inline scripts, by hash (no `'unsafe-inline'`); pnpm is pinned by hash; HSTS and Cross-Origin-Opener-Policy; 404s are no longer cached for a year; every deploy checks the live security headers against the config.
- API keys: "Remember it on this device" can be unticked (forgotten when the browser closes); a saved key is shown only by its last four characters; links to each provider's keys, billing, and spending-limit pages.
- The top bar folds into a Menu below 760px.

### Changed

- Settings, Backup, and Add a text use the library page's design: a large title, then numbered sections, each with a heavy rule and its name in a left column.

- **Modern meaning.** Select words (or open a line's or speech's menu) and press Modern meaning: an AI model puts exactly those words into plain present-day English, using a few lines around them as context. It runs live, from the reader's own browser, on the reader's own API key, and the reader's provider bills them; Utenat holds no key and pays for nothing.
  - Providers: Anthropic and OpenAI. The model defaults to each provider's cheapest (Claude Haiku 5.5; GPT-5 nano), and can be changed.
  - With no key, a key the provider rejects, or no credit, it says so and links to Settings. Your own texts are never sent unless you allow it.
  - One press in the dialog turns it off everywhere; Settings turns it back on.
- Modern meaning errors show everything the provider said: HTTP status, error type and code, its message word for word, the request id, the model, and the full response, with a plain summary, what to do next, and Copy error details.
- Your own texts: the consent to send them is kept per browser (outside backups, so a backup file cannot switch it on), decided from the text being sent, and checked again just before any call. Context around a selection is capped in characters as well as lines.
- **Settings** (`/settings`, linked in the top bar): Modern meaning on or off, provider, model with its prices, the API key per provider, your own texts allowed or not, a usage and approximate-cost count per model (with reset), text size and spacing, and backup.
  - API keys are kept only in this browser (localStorage): never in IndexedDB, so never in a backup file (tested), and sent only to their own provider.
- The content security policy allows `https://api.anthropic.com` and `https://api.openai.com`, the only hosts beyond this site, for Modern meaning alone. Re-paste the nginx config into Forge.

### Changed

- The reader's "Act · Scene" (or "Book", "Poem") label is larger and bold, so it reads with the numeral below it.
- No layout shift on the reader and drill pages: the Say it panel is drawn from the start and the rail keeps a fixed width (Lighthouse performance 77–79 → 100 on the reader). Long acts keep full-size scene squares.
- The library page gives each author a shelf of their own: a heavy rule, the name large in a left column with full name and dates, and the works beside it, so Shakespeare, Donne, Milton, and Blake read as separate sections.

### Added

- **Blake.** *Songs of Innocence and of Experience*, all 45, from Copy Z (1826), Blake's own illuminated copy, in his spelling and punctuation; *Auguries of Innocence* from the Pickering Manuscript; and "And did those feet in ancient time" from the Preface to *Milton*. Famous lines for each.
- **Paradise Lost: the Arguments.** Each book opens with its prose Argument, shown but never spoken or drilled. From an 1890 reprint; six misreadings in the transcription corrected on the record.
- **Word id maps** for the poems (`sources/ids/`): ids are minted once, in steps of 10, and kept; a rebuild reuses each line's ids by its text, so a later correction moves no other line's ids. (This replaces the place-based ids shipped earlier today: a passage saved from Donne or Milton in the hour since will not find its words.)
- **Health check** at `/health` for an uptime monitor: `{"status":"ok"}`, never cached, 503 if the live release has no health file. Needs the nginx config re-pasted into Forge.
- License and credit files for each new library and source folder.
- **Milestone 9, Donne and Milton.**
  - *Paradise Lost*, all twelve books of the 1674 text in modern spelling (10,565 lines, each book's count checked), cited by book and line ("1.263").
  - Donne: 57 poems from Grierson's 1912 edition in its original spelling: thirty of the Songs and Sonets, three Elegies, Satyre III, all nineteen Holy Sonnets, and four Divine Poems.
  - Poems keep their indentation and stanza breaks, show their title above the text, and list the contents by part in the rail. Famous passages for both. Reading, Say it, select-and-listen, and every drill work on them unchanged.
  - A new converter, `scripts/convert-poems.ts`, for Project Gutenberg plain text. Sources in `sources/gutenberg/`, findings in `docs/SOURCES.md` section 6: one line the Paradise Lost transcription repeats in Book III is removed, on the record.
  - The library page lists every library.
- Select and listen: drag across any words in the reader (or long-press on a phone), and exactly those words are read once. A bar by the selection repeats them with "Listen again", or makes them a passage with "Learn this". Speaker names, line numbers, and stage directions inside a selection are left out. It can be turned off in the voice picker (`voice.sayOnSelect` in `utenat.config.ts`).
- **Milestone 8, backup.**
  - `/backup` downloads one file with everything saved in this browser: texts, passages, beats, review state, results, and settings. Nothing is uploaded.
  - Restoring checks the file and says what it holds, then replaces everything in this browser after a second press, in one transaction (all or nothing).
  - A reminder on the library page and at the end of a drill suggests a backup once there is work to keep: after 25 new results, or a week with anything new (`backup` in `utenat.config.ts`).
  - Unit-tested end to end (backup, file, restore into a second browser, identical). Browser tests cover the download, restore in a fresh browser, and a file that is not a backup.

### Fixed

- The build prerendered "/" and "/index.html" at the same time, and both write `index.html`. The race could leave stray bytes after `</html>`, shown as a line of text that made phone pages wider than the screen. Found through the phone backup tests. A test now checks every generated page ends at `</html>`, and that no page is wider than a phone.
- A stepped shared line no longer runs off a narrow screen: the step is capped.
- Restoring a backup held in a page's state failed: Vue's reactive proxies cannot be stored in IndexedDB. Restore now writes plain copies, as settings already do.
- **Milestone 7, My texts.**
  - Add a text at `/mine/new`: paste it, or choose a `.txt` file (the title comes from the file name), and give it a title and author. A preview says how its lines will be drilled.
  - It opens at `/mine/<id>` with the same reader, Say it, Learn this, and drills as a play, and is listed in the library under "My texts".
  - `core/import.ts` builds the text into a work in the plays' format. The wording and punctuation are kept exactly, and each line break is a line. A long line is prose, drilled a sentence at a time; a short line is drilled whole. Word ids are assigned once, in steps of 10.
  - The text is kept only in this browser's storage and backups, never sent anywhere: a browser test watches the network while a text is added and read. Online voices need the second opt-in for your texts.
  - Delete a text from its rail, with its passages, beats, and history.
  - The sentence splitter moved to `core/sentences.ts`, shared by the Folger converter and the importer; the committed play data is unchanged. New settings: `mine` in `utenat.config.ts`.
- **Milestone 6, passages and drills.**
  - Learn this: from a selection (the panel's full-width button, the phone strip), or a line or speech menu. The range is widened to whole lines, the speaker with the most words becomes the part being learned, and the passage opens at `/shakespeare/<play>/learn/<id>` (approved).
  - Four modes. Read: the passage, with Say it and beats you start from a line's menu, rename, and remove. Hide: every third word blank, then first letters, then nothing, with punctuation kept in the first two. Recite: a blank screen with "Line!", which shows three words at a time and never goes past the line. Review: only the lines that are due, drilled in their passage.
  - Each line is self-checked in two states (docs/UI.md): Space checks, then goes on; L is "Line!"; M is "Missed". On the phone, the three large controls. A drill can run on the whole passage or one beat.
  - Other speakers' lines and stage directions are cues: shown, never hidden or counted. Hidden words are withheld from screen readers, and each reveal is announced once.
  - Each result moves the line's review box and is stored with it. The reader's trouble-spot bars show the five steps. The rail lists your passages, marked when memorized, and the end of a drill says whether the passage is now memorized.
  - `core/drill.ts`: the drill units, the two-state loop, and what each word shows. Unit-tested, like the new storage functions (short passage ids, beats, a passage's speaker, trouble steps for a whole play in one query).
- Famous passages: quick jumps in the reader's left rail (and the phone's scene sheet) to the best-known speeches and soliloquies of each play, such as "To be or not to be" and "Tomorrow and tomorrow and tomorrow", 36 across the six plays. Curated in `libraries/shakespeare/famous.json` by scene and opening words, in Folger's wording; the reader finds the line itself, and a test checks every entry lands on the right speaker.
- A prose speech's first line always shows its number, so a one-line prose speech is never unnumbered.
- Say it switches between two voices when the speaker changes, so you can hear where one speech ends and the next begins. The second voice defaults to another device voice in the same accent, or the same language, and can be chosen in the voice picker; switching can be turned off there (`voice.alternateSpeakers` in `utenat.config.ts`).
- **Milestone 5, Say it.**
  - Reads a line or speech from its menu, or the scene (or your selection) from Play. It reads one verse line or prose sentence at a time, highlights the line being read, and keeps it in view.
  - Stage directions and the dumb show are never read. Elisions are respelled for the voice only ("th’" → "the", "o’er" → "ore", "-èd" sounded), from the table in `utenat.config.ts` (`voice.pronunciation`); the screen keeps the printed text.
  - The desktop panel and the phone strip, from the mockups. The voice picker groups voices by accent, the library's preferred accent first, with preview and speed. A British device voice is the default for Shakespeare. The choice is remembered per library.
  - Online voices are marked as sending the text to their maker, off until allowed, with a second opt-in for your own texts.
  - `core/speech.ts` (chunks and respelling) is unit-tested. `app/speech/engine.ts` puts the browser's speech synthesis behind a small interface, with a fake for the browser tests.
  - Fails closed on voices: Say it speaks only with a resolved device voice, or an online one the person has allowed. It never falls back to the browser's default voice, which in Chrome can be an online voice. While the voice list is still loading it says so and stays silent. (Found by an automated security review.)
  - Fixed: settings that are objects (the voice per library) are now stored as plain data. A Vue reactive object made the IndexedDB write fail silently.
- **Milestone 4, the reader.**
  - Addresses: `/shakespeare/macbeth/1.7`, a line as `#64` (approved). The library's titles open each play at its first scene.
  - The reading view, from the mockups: a ruled row per verse line, speakers, stage directions in italics, shared lines stepped, turned-under rows set right, prose as a paragraph with numbers in the margin every fifth line, the dumb show in stage style, and editorial blanks as an open box.
  - Desktop: the rail has the scene numeral, the scene grid, and text settings. Phone: the numeral opens a sheet with the scene grid and text settings.
  - A menu on every line and every speech, by keyboard or pointer, that copies the text or a link. Desktop: a popover; phone: a sheet. Focus returns to the line number when it closes.
  - Text size and line spacing, saved in this browser. Links to a line open at that line, after a reload too. Previous and next scene links. A "Not found" page for a missing play or scene.
  - `core/layout.ts` turns a scene into rows. A test proves every word of every scene in all six plays is drawn exactly once, in order.
  - Text: a space where a stage direction breaks across printed lines ("Servants with"). Checked across all six plays: two words never touch except at a line break.
- **Milestone 3, core and storage.**
  - `core/work.ts` loads and checks a work file and gives the reader its lookups: line, section, speech, drill unit, and stage direction for any token, and exact text.
  - `core/ranges.ts` saves ranges by word id with the source version. A saved range resolves after a rebuild and says when the source changed.
  - `core/scheduler.ts` is the review scheduler: five boxes, up only when due, down one for a prompt, back to box 1 for a miss. It also has the "memorized" test and the trouble-spot step.
  - Storage in IndexedDB through Dexie (schema version 1, the approved layout): settings, texts, passages, beats, reviews, and results. `app/storage/repo.ts` records a result and moves its box in one transaction, and asks for persistent storage on the first save.
  - Play data is published at build time under `/data/` with a content hash in each name, and the app loads it with `fetchWork`.
  - The library page shows what this browser has saved for each play.
  - New settings in `utenat.config.ts`: `drills.troubleWindow` and `drills.troubleSteps`. New dependencies: `dexie`, and `fake-indexeddb` for unit tests only.
  - 125 unit tests and 16 browser tests.
- As You Like It, Richard II, and Richard III join the library (`utenat.config.ts`, `libraries.shakespeare.works`), converted like the first three. They brought four new features of the Folger XML: headings in the text (`<label>`, kept as type `label` in the stage list), an Epilogue, current readings inside `<app>`, and words without a line number. The converter handles all four (`docs/SOURCES.md`, section 5), and the tests run on all six plays.
- `utenat.config.ts`: every sitewide setting in one file, each explained and marked [safe], [care], or [fixed]. The site name and description, themes, reader and voice ranges, drill and review settings, the libraries to convert and their credit line, the HTTP headers, the deploy settings, and the local port. Everything reads from it: the app, `nuxt.config.ts`, the converter, the test server, Playwright, and `rebuild.sh` (through `scripts/config-get.ts`).
  - The web app manifest is generated from it at build time.
  - The nginx config is generated from it by `pnpm nginx-conf`, and a test fails if the committed copy drifts.
- **Milestone 2, the converter.** `pnpm convert` (`scripts/convert-folger.ts`) turns the Folger XML for Macbeth, Hamlet, and King Lear into `libraries/shakespeare/*.json` in the approved schema, stamped with the source edition and SHA-256. Folger's word ids are kept exactly. The XML is read by a small built-in reader (`scripts/xml.ts`), with no dependency.
  - Handles what the files turned out to contain (`docs/SOURCES.md`, section 5): alternate lineations (`edRef`), turned-under rows, editorial blanks, lines inside the dumb show, incomplete line token lists, out-of-order ids, one-way shared-line links, and King Lear's mislabeled scene 4.4.
  - Drill units: one per verse line or share, a turned-under row joined to its line, and one per prose sentence within a speech. Never a stage direction.
  - `core/schema.ts` (the data types) and `core/text.ts` (decoding tokens and rebuilding exact text, with a space where prose crosses a printed line break).
  - 47 converter tests. They check counts against the XML by independent pattern matching, rebuild every line from the source's own token lists, check token ids and text, and cover a shared verse line, a prose speech, a stage direction inside a speech, and each finding above. A test also fails if the committed JSON is stale.
  - Sources: Hamlet and King Lear in Folger XML, beside Macbeth.
- utenat.com is live on the droplet through Laravel Forge, with a Let's Encrypt certificate and Push to deploy on `main`. The old Netlify teaser site is deleted.
- `rebuild.sh`, run by Forge on every push to `main`. It loads Node from `.nvmrc` through nvm and builds into `releases/<time>-<commit>` with a `version.json`. The release is checked on a spare port before the `live` symlink switches to it, and the public site is checked after. Also `--check`, `--force`, and `--rollback`, a lock, and a log per run. It replaces `deploy/forge-deploy.sh`. `docs/DEPLOY.md` covers DNSimple, Forge, SSL, and auto-deploy.
- `deploy/nginx/utenat.conf` is the whole body of the site's server block, as Forge's editor shows it, ready to paste. Cache-Control comes from a variable each location can raise, and every header is set once at server level, so no location drops them.
- **Milestone 1, the scaffold.** Nuxt 4 with Nuxt UI 4, pnpm, strict TypeScript, and `nuxt generate` with client rendering (`ssr: false`).
  - The Meter tokens come straight from `design/tokens.css`. Nuxt UI's variables are mapped onto them, with radius 0 and no shadows. Dark is the default, and the light theme is remembered.
  - The fonts are self-hosted from `assets/fonts/` and get hashed names in the build.
  - Nothing is fetched from another origin. The icons Nuxt UI uses are bundled into the client, the Iconify API fallback is off, and remote font providers are off. A content security policy with `connect-src 'self'` enforces this in production, and a test proves it.
  - Web app manifest and icons (180, 192, 512, and 512 maskable), drawn from `assets/icons/icon.html`. A theme-color tag follows the app's theme. iPhone and iPad Safari get an "Add to Home Screen" note that explains the separate storage.
  - A library page listing the three plays, with the Folger credit line.
  - `deploy/forge-deploy.sh`: builds and swaps a `live` symlink so a deploy is never half-written. `deploy/nginx/`: deep links fall back to `200.html`, hashed assets and play data are cached for a year, plus the security headers.
  - Vitest for unit tests, and Playwright with axe (WCAG 2.2 AA) at desktop and phone sizes, run against the generated site by `scripts/serve-static.mjs`, which mirrors the nginx rules. `pnpm check` runs everything.
  - `libraries/shakespeare/LICENSE.md` with the credit line, and `.nvmrc` for Node 24.
- Starter package: `HLD.md`, `DESIGN.md`, `UI.md`, `ROADMAP.md`, and `KICKOFF.md`, the architecture and phases diagrams in `hld/`, the Meter mockups, tokens, fonts, and screenshots in `ui/`, and the social preview image in `og/`.
- Web app manifest in phase 1, so the app can be added to the Home Screen. On iOS this keeps Safari from clearing stored progress after seven days without a visit. The service worker and offline install stay in phase 2.
- Drill states and keys for Recite and the other drills (`UI.md`, Drill screens): Space checks and then advances, L is "Line!", M is "Missed".
- Review scheduler defaults: five boxes due after 0, 1, 3, 7, and 21 days, and a "memorized" test (every drill unit at box 4 or higher) that measures the phase 1 goal.
- `--ol` token for outlines of controls that have no text, and `--heat-1` to `--heat-5` for the trouble-spot bar.
- `.gitignore`, `LICENSE` (MIT, for the code), and this changelog.

### Changed

- The top bar carries a mark before the wordmark: an 18px accent square with a `--fg` outline, the scene grid's current-scene square ("you are here"). It is in the app, the desktop mockup, and `docs/UI.md`, and works in both themes. Rising bars and stepped bars were tried first; they read as a signal icon and as "III".
- The README and the social preview image present Utenat as a memorization app for Shakespeare, Donne, Milton, and your own texts. The README has a Sources section with the Folger Digital Texts and the planned Donne and Milton editions, and a status table. The og image's tagline now reads "Read it, hear it, drill it, and learn it by heart."
- The schema gains a `continues` field on lines (for turned-under rows) and a `gap` mark (for editorial blanks). The line counts in `docs/SOURCES.md` are corrected: Macbeth has 2,453 lines, not 2,456.
- Files arranged into folders: documents in `docs/`, the mockups in `design/`, fonts, the og image, diagrams, and screenshots in `assets/`. The duplicate og images at the root are removed. The README opens with the og image and maps the layout.
- The mockup sample text in `design/ref.js` is now Folger's Macbeth 1.7.1–7 word for word; the screenshots are retaken.
- Donne and Milton move from phase 8 into phase 1, as milestone 9: their own source check, converted texts with minted word ids, and a poem layout to approve. They are not part of the phase 1 test. Their glosses stay in phase 8.
- The mockups in `ui/` are now the source of truth for the look; `UI.md` explains them and covers states, keys, and accessibility.
- "Line!" shows the next three words of the current drill unit, never past its end.
- The voice choice is remembered per library.
- Other speakers' lines inside a passage are cues: shown in every drill, never hidden or counted.
- The trouble-spot bar's lowest step is 50% opacity, so every step meets 3:1 contrast; a line never prompted shows no bar.
- Lime fills in the light theme carry a 1px outline, including text highlights and the active mode on the phone.
- In phase 1, Say it shows one bar per line instead of a waveform, and the right panel's section numbers count only the sections shown.
- The kickoff asks the source check to report how spaces between words are encoded, and requires icons and fonts to be bundled so nothing is fetched from a third party at runtime.
- A shared verse line keeps Folger's numbering, one number per share, instead of one number for the whole line.

### Fixed

- Paraphrase is phase 3 everywhere (`UI.md` said phase 2).
- The cursor in the Recite mockup had an `aria-label` on an element with no role.
