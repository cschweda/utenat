# Utenat — High-Level Design

28 November 2026 · Chris Schweda

Utenat is a free, open-source web app for reading Shakespeare with help and memorizing passages from it. It is a static site with no accounts and no application server; the texts are converted once at build time and everything personal stays in the browser.

## The product in brief

Utenat (Norwegian for "by heart") lets one person read a difficult text, hear it, understand it, and learn it word for word.

- **Shakespeare first.** The plays ship with the app, starting with Macbeth, Hamlet, and King Lear.
- **Then Donne and Milton.** Two public-domain poets arrive in phase 1, to prove the app works on poems, on editions that aren't Folger's, and on *Paradise Lost*'s twelve books.
- **A door left open.** Anything else worth memorizing, such as a Sam Shepard monologue, is uploaded as a text file and gets the same tools. It stays private.
- **Exact text.** Punctuation and line breaks are part of what is learned, for verse and for dialogue alike.
- **Personal, then public.** It is built for its author's own use and published free for anyone.

Phase 1 has one test: one speech from each of the three plays, and one uploaded monologue, memorized using only the app.

## The loop

Everything in phase 1 serves one loop, run on a play or on an uploaded text.

1. **Read.** The text with line numbers, speakers, and verse and prose laid out differently.
2. **Hear.** "Say it" reads a selection, a speech, or a passage aloud in a voice the user picks, British by default for Shakespeare.
3. **Mark.** "Learn this" turns any run of lines into a passage, divided into beats.
4. **Drill.** Hide fades the words in three levels. Recite shows a blank screen and gives a prompt on request. The app cannot hear the user, so each line ends with a self-check: show the text, and mark it missed if it was wrong.
5. **Review.** Lines that needed a prompt or were missed come back sooner. A bar beside each line shows where the trouble is.

Later phases add to the loop without changing it: the user's own recorded voice, scansion, and word glosses in phase 2; paraphrase and explanation by a language model in phase 3.

## Architecture

There is no application server and no database server. A script converts each play once; nginx on a DigitalOcean droplet serves the files; everything a person creates lives in their own browser.

![Architecture: build step, host, and browser](../assets/diagrams/architecture.png)

The only thing that crosses from the browser back out is a backup file the user saves and restores by hand. A server route for language-model explanations arrives in phase 3, on the same droplet, and is the first moving part on a server.

## The parts

| Part | Responsible for | Built with | Phase |
| --- | --- | --- | --- |
| Converter | Turning a source edition into one data file per work, with tests that check its counts against the source | Node script | 1 |
| Data model | Every text as a sequence of words with stable ids; speeches, lines, drill units, and passages as ranges over them | Plain TypeScript | 1 |
| Core modules | Loading a work, range helpers, the review scheduler. No framework code, so other projects can reuse them | Plain TypeScript | 1 |
| Reader | Navigation, line numbers, speakers, a menu on every line and speech, on desktop and phone | Nuxt 4, Nuxt UI v4 | 1 |
| Say it | Reading text aloud a line at a time with a chosen voice | Browser speech synthesis | 1 |
| Drills | Read, Hide, Recite, and Review, with self-check and the trouble-spot bar | Vue components over the core | 1 |
| My texts | Uploading a text file as a private work with the same tools | Browser file reading | 1 |
| Storage and backup | Passages, progress, settings, and uploaded texts on the device; one file out and back in | IndexedDB through Dexie | 1 |
| My voice | Recording the user's own reading, marked by line, as a passage's voice | MediaRecorder, Web Audio | 2 |
| Scansion | Stress marks for verse, generated at build time and editable | Build script plus a metrical parser | 2 |
| Word gloss | A lexicon entry for a tapped word | Build script over a public-domain lexicon | 2 |
| Explain | Paraphrase and answers about a selection | One server route on the droplet calling a language model | 3 |

The design rule behind the split: the model, the scheduler, and the converter know nothing about the interface, and the interface holds no logic of its own.

## Content and licensing

Public-domain and openly licensed texts ship with the app. Everything else stays on the user's device. Each kind of content carries its own license, separate from the code.

| Content | Where it lives | Terms |
| --- | --- | --- |
| Application code | The public repository | MIT |
| Shakespeare text | A library folder in the repository, served with the site | [CC BY-NC 3.0](https://folger.edu/copyright-policy/): credit Folger Digital Texts, link the license, note the changes, no commercial use |
| Uploaded texts (Shepard, Mamet, anything in copyright) | The user's browser and backup file only | Never in the repository or the build |
| Recordings, passages, progress | The user's browser and backup file only | The user's own |
| Fonts | Self-hosted with the site | SIL Open Font License |
| Lexicon and scansion data (phase 2) | Their own library folders | To be confirmed for each source |
| Donne and Milton (phase 1) | One library folder each, with an id map | Public domain; editions to confirm in milestone 9 |
| Further authors (phase 8) | One library folder each | Public domain; some in the United States only |

The noncommercial term on the Shakespeare text means the app stays free: no ads, no paid tier.

## Phases

Phase 1 is deliberately small. Everything that depends on an outside source or on browser audio recording waits for phase 2.

![Roadmap: eight phases and two gates](../assets/diagrams/phases.png)

Two gates hold the scope. Phase 2 does not start until one speech from each of the three plays and one uploaded monologue have been memorized with the app. Donne and Milton come in phase 1; no other author's library is started until phases 1 to 4 are in daily use.

## Key decisions

| Decision | Why |
| --- | --- |
| Static files, no accounts, no application server | Nothing personal is held anywhere but the user's device, and plain files can be served from anywhere |
| Hosted on the DigitalOcean droplet, not Netlify | Builds are free and unlimited there, and the later phases want a server: the explain route, possible sync, and heavier build steps. Phase 1 uses no host-specific feature, so the choice can be reversed |
| Texts converted at build time | The browser loads small, ready data files and never parses an edition |
| Words with stable ids; everything else is a range | Shakespeare splits verse lines between speakers and runs sentences across printed lines. Ranges handle both, and saved progress survives a rebuild |
| Self-checked drills | The app cannot hear a recitation. A prompt or a self-marked miss is the only honest signal |
| Uploaded texts never leave the device | Most of what a person wants to memorize is in copyright |
| Device voices first, local only by default | No cloud voice service, and no text sent out unless the user turns on a voice that needs it |
| Help in labeled tiers | A reader should always know whether a note is a 1900 editor or a machine paraphrase |
| Language-model features wait for phase 3 | The loop has to work without them, and they bring the first server-side part and the first running cost |
| Donne and Milton in phase 1 | Poems, a long epic, and editions without Folger's ids test the model and the reader early, before later phases build on them |
| Small phase 1 with a concrete test | The plan grew to nineteen libraries in one evening. The test, memorizing four pieces, keeps the first build honest |
| The "Meter" look | A strict grid that treats the text as data: line numbers, trouble-spot bars, and later stress marks, dark by default |

## Risks and what is unverified

| Risk | Affects | Status and response |
| --- | --- | --- |
| The Folger files may not carry word ids, headwords, or clean marking of shared lines | Phase 1 data model | Unverified. The first step of the build inspects the files and proposes the schema before any app code |
| Browser voices vary by device, and some send text to their vendor | Phase 1 Say it | Known. The picker shows what each device has, marks remote voices, and leaves them off by default |
| Progress lives in one browser | Phase 1 onward | Accepted for now. Backup and restore cover it; sync is an open question |
| Safari on iOS clears a site's storage after seven days without a visit | Phase 1 on the phone | Handled. A web app manifest ships in phase 1; added to the Home Screen, the app keeps its data. A Home Screen app has storage separate from the Safari tab, so the app says to start there or move data with backup and restore |
| Browser recordings are hard to seek and differ between Safari and Chrome | Phase 2 My voice | Unverified. Phase 2 opens with a short test of the audio approach |
| Automatic scansion is weakest on irregular lines | Phase 2 | Expected. Marks are labeled approximate and are editable |
| The lexicon source and its fit to the Folger text | Phase 2 | Partly checked. A download exists; its identity, license, and headword match are not confirmed |
| Hamlet and King Lear differ between early printings | Phase 1 reader | Open. Default: show everything the Folger text includes and keep its marking in the data |
| Scope growth | Everything | The two gates in the phases above |

## Where the detail lives

This document is the overview. The repository holds the rest.

| File | What it covers |
| --- | --- |
| `HLD.md` | This document. All of these files are in `docs/` |
| `DESIGN.md` | The full specification for phases 1 and 2: data model, reader, drills, audio, privacy, accessibility, stack |
| `ROADMAP.md` | The later libraries and scene mode |
| `UI.md`, `design/`, and `assets/` | The Meter look: the mockups and tokens in `design/`; fonts, screenshots, diagrams, and the social image in `assets/` |
| `KICKOFF.md` | The prompt that starts the build in Claude Code |
