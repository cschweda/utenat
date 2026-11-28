# Utenat — Design Document

2026-11-27 · Chris Schweda

This file is the specification for phases 1 and 2. `HLD.md` is the short overview. Later phases are listed under Phases. The bundled libraries after Shakespeare, and scene mode, are described in `ROADMAP.md`; nothing in that file is being built yet.

## Summary

Utenat is a free, open-source, browser-based app for reading Shakespeare with help and learning passages by heart. It ships all of Shakespeare (plays, sonnets, and poems) with glosses and notes, explains any highlighted span in modern English, and drills the passages you mark. Further public-domain libraries follow, led by Yeats and the King James Bible, with about twenty in all. A private "my texts" library takes anything else worth memorizing, starting with Sam Shepard and David Mamet.

This version replaces the 11 November draft, which described a general trainer with no bundled reader and no AI.

Goals:

- Read any play with word glosses, scholarly notes, and a plain paraphrase one tap away, with the original always in front.
- Highlight anything confusing and get an explanation that knows the speaker and the scene.
- Go from a marked passage to its first drill in one step.
- Run verse, prose monologues, and fast dialogue on one drill engine that is exact to punctuation and line breaks.
- Read and drill offline. Only live explanation needs a connection.
- Meet WCAG 2.2 AA from the first release.
- Ship the code under the MIT license at github.com/cschweda, with bundled texts keeping their own licenses.

## Audience

The first user is one reader who wants to understand Shakespeare and memorize parts of it. Everyone else benefits from what that reader needs.

| Who | What they do | What they need most |
| --- | --- | --- |
| The author | Reads the plays; memorizes Shakespeare, Donne, Shepard, and Mamet | The reader, select-to-explain, drills, the private library |
| Readers and students | Read a play and get stuck on the language | Glosses, paraphrase, explanations, no account |
| Actors | Learn a role, a monologue, or sides | Drills, scene mode, cue work |
| Anyone with their own text | Memorize a speech, poem, or toast | Paste to drill in under a minute |

## Scope and non-goals

The app is Shakespeare first, with the door open: a full Shakespeare reader and library, and a drill engine that accepts any text.

In scope:

- All of Shakespeare: plays, sonnets, and poems, with line numbers, speakers, and verse and prose kept distinct. The other public-domain authors in the Libraries table in `ROADMAP.md` follow as separate libraries.
- Help in tiers: Say it, word glosses, paraphrase, and scholarly notes.
- Select-to-explain on any span, with follow-up questions.
- Marked and suggested passages to memorize, and the drills for them.
- A private library for the user's own texts.
- Scenes, where the user plays one part against the others.
- The user's own reading of a passage, recorded in the browser, stored locally, and used as its voice.
- Offline use as an installable web app.

Out of scope:

- Bundling any copyrighted text: modern editors' notes, or plays by living or recent writers.
- Accounts or sync.
- Cloud AI voices and AI scoring of a recitation.
- Self-tape video recording.
- Scanned-PDF import (OCR).

## Core concepts and data model

Every text is a sequence of words with stable ids. Speeches, lines, glosses, passages, and highlights are all ranges over those words, so nothing breaks when a verse line is shared between two speakers or a sentence runs across printed lines.

| Entity | What it is | Key fields |
| --- | --- | --- |
| Work | A play, a poem, or a pasted piece | Title, author, library, source, license |
| Section | An act and scene, a stanza, a chapter, or a user-made division | Label, order |
| Speaker | A character or the sole voice | Name, "mine" flag, voice settings |
| Word | One word or punctuation mark, exactly as printed | Id, text, dictionary headword where the source gives one |
| Speech | One speaker's uninterrupted words | Speaker, word range, order |
| Stage direction | Words that are shown but never recited or drilled | Word range |
| Line | A printed line of the edition; the unit of reference | Edition number such as 3.1.64, word range, verse or prose |
| Drill unit | What one prompt covers: a verse line, or a sentence of prose | Word range, review state |
| Gloss | Help attached to a headword or to a word range | Tier, text, source citation |
| Passage | A word range to memorize | Marked by the user or suggested, beats |
| Beat | A named stretch inside a passage; the unit of a practice session | Name, word range |
| Confusion | A highlight the user asked about | Word range, the explanation given, date |
| Attempt | One practice run | Date, mode, drill units where a prompt was needed |
| Pack | An exported file | Work or passage, optional audio, notes, cuts |
| Scansion | The stress marks for one verse line | Line, a syllable count and one mark per syllable for each word, suggested or set by the user |

Rules the model enforces:

- **Text is exact.** Punctuation, capitals, dashes, ellipses, and line breaks are stored as given and count as part of what is learned.
- **Word ids survive a rebuild.** Ids come from the source edition where it supplies them. Saved passages, confusions, and progress point at word ids, so regenerating the data must not move them. Each data file records the version of the source it was built from, and saved records note which version they were made against. An uploaded text gets its ids once, at import, and is never renumbered; an edited text is a new version.
- **A shared verse line keeps the source's numbering.** Folger numbers each speaker's share as its own line (1.1.6 and 1.1.7) and links the shares; the data keeps both numbers and the links, so citations match the Folger edition. Each share is its own drill unit, and the reader lays the shares out stepped.
- **Prose is drilled by sentence.** Its printed line numbers are for reference only.
- **Stage directions are never hidden, prompted, or counted.**
- **Other speakers' lines are cues.** When a passage includes lines spoken by someone else, they are shown in every drill and never hidden, prompted, or counted.
- **Review state attaches to drill units.** Trouble-spot statistics work the same way for a soliloquy, a sonnet, and a page of dialogue.

## Reader and understanding layer

The reader always shows the original text. Help arrives in labeled tiers beside it and goes away when dismissed.

| Tier | What it gives | Where it comes from | Offline | Phase |
| --- | --- | --- | --- | --- |
| Say it | The selection, speech, or passage read aloud, with the line being spoken highlighted | A built-in voice the user picks, British English by default for Shakespeare. From phase 2, the user's own recording of the passage when there is one | On most devices | 1 |
| Scansion | A weak or strong mark over each syllable of a verse line, editable by the user | Generated at build time from the meter and a pronouncing dictionary; then the user's own changes | Yes | 2 |
| Word gloss | The lexicon entry for a tapped word, found by its headword. Later, the one sense that fits this line | Schmidt's *Lexicon*, subject to the source check | Yes | 2, then 4 |
| Paraphrase | Plain modern English for a whole speech or stanza | Drafted by a language model once, at build time, then stored with the model and date | Yes | 3 |
| Explain selection | An answer about any highlighted span, using the speaker, the scene, and the surrounding speech | A live language-model call | No | 3 |
| Scholarly note | Syntax, allusion, wordplay, textual cruxes | Abbott's *Shakespearian Grammar* first; Variorum and first-series Arden commentary later | Yes | 4 |

Rules:

- **Every tier is labeled.** The reader can always tell an editor from 1900 from a machine paraphrase.
- **Notes cite their source.** A model-drafted note names the lexicon or commentary entry it drew on.
- **Explanations show their check.** A live explanation appears with the matching lexicon entry next to it.
- **Stored paraphrases can be wrong.** Each has a "flag this" control. A flagged paraphrase is hidden and listed for redrafting.
- **Follow-up questions stay on the selection.** "Why is this funny?" and "Who is she talking to?" keep the same context.
- **Spoiler boundary.** The model is told the reader's place and asked not to reveal what comes later. This is a request to the model and cannot be guaranteed.
- **Confusions are kept.** Each explained highlight is saved, giving a personal annotated copy and a list of words that keep causing trouble.
- **Say it is plain.** A device voice reads verse flatly and stumbles on elisions such as "o'er" and "th'." A small pronunciation table corrects the common ones. It is for hearing the sense, in the manner of the same control on w1913, and is no substitute for an actor.
- **Scansion is a suggestion.** Verse can show a weak or strong mark over each syllable. The marks are generated once, at build time, from the meter and a pronouncing dictionary, and are labeled approximate. A line opens into a larger editing view where each mark can be flipped; the user's version is saved and shown from then on, with a way back to the suggestion. Prose has no marks.

From reading to drilling:

1. Select any run of lines, or open the menu on a line or speech, and choose "Learn this." It becomes a passage.
2. From phase 4, a suggested layer marks the speeches and lines most worth knowing, each with a sentence on why. It is drafted with a model, checked by hand, and can be turned off.
3. A passage opens straight into the drills, with its glosses and Say it available in Read mode.

## Practice modes

Eight modes take the user from first reading to reciting cold. Each works on one beat, a whole passage, or a whole work.

| Mode | What happens | Phase |
| --- | --- | --- |
| Read | The full text shows, one beat at a time. The user marks beats and renames them. | 1 |
| Hide | The text fades in levels: every third word blank, then first letters only, then nothing. | 1 |
| Recite | The screen is blank. "Line!" shows the next three words of the current drill unit, never past its end; each press shows three more and logs a prompt. After each drill unit, one key shows the text for a self-check and another marks it missed. The states and keys are in `UI.md` under Drill screens. | 1 |
| Review | The units that are due, drilled in their passage as in Recite. Units not yet due are shown as context and not counted. | 1 |
| Build | Learn beat one, then one and two together, then one through three. | 2 |
| Listen | A recording or device voice loops the piece for learning by ear. | 2 |
| Record and compare | The user records a recitation, then listens with the text scrolling alongside. | 5 |
| Type | The user types from memory and sees a word-level comparison. | Undecided |

Rules that apply to every mode:

- Every action works by keyboard, by single tap, and with one large hands-free control (space bar, any key, or a Bluetooth clicker).
- Verse is hidden, revealed, and prompted a line at a time, so the line break is learned with the words.
- Punctuation stays visible in the first two Hide levels, because it carries the rhythm. Type, if it is built, compares punctuation as well as words.
- Review scheduling is plain arithmetic: five boxes per drill unit, due again after 0 (the next session), 1, 3, 7, and 21 days. Said without help: up one box. Prompted: down one box. Missed: back to box 1. A unit moves up only when it is drilled on or after its due date, so repeating a passage five times in one sitting does not mark it learned. These numbers are defaults, kept in one place in `core/`.
- A passage counts as **memorized** when every drill unit in it has reached box 4, which takes clean recitals on at least three separate days. The app shows this on the passage. It is the measure for the phase 1 test.
- The drills are self-checked. The app cannot hear whether a line was right, so a prompt or a self-marked miss is what counts against a drill unit. A trouble-spot view shades each line by how often that happened.
- Glosses and paraphrase are available in Read mode and hidden in every other mode. Stress marks can stay visible over hidden words in Hide, as a rhythm cue.

## Voices and audio

Human recordings come first, the device's built-in voices second, and silence is always an option. The app itself calls no cloud voice service.

| Source | How it works | Phase |
| --- | --- | --- |
| Silent | Cues appear as text; nothing plays | 1 |
| Device voices | The browser's built-in speech reads the lines. The same voice powers Say it in the reader. From phase 6, each speaker in a scene gets a different voice, pitch, and speed | 1 |
| Self-recorded | The user reads a passage aloud from the text, pressing a key at each new line so the recording is marked line by line. It is stored so that one line can be redone without touching the rest. It becomes the voice for Say it, Listen, and spoken prompts in that passage. Reading the other parts of a scene works the same way from phase 6 | 2 |
| Cast-recorded | Each actor records their own lines and exports them; the files merge into the pack | 7 |
| Table read | One recording of a read-through, sliced to the script by tapping | 7 |
| Public-domain cast recordings | Existing volunteer recordings of the plays, lined up with the text by tap-to-mark. An experiment; availability and license to confirm | 7 |

Tap-to-mark:

1. Someone records the read-through on a phone and loads the audio file.
2. The app plays it with the script alongside.
3. The user taps a key at the start of each line. The app stores a timestamp per line.
4. A review pass lets the user nudge any mark earlier or later.
5. The marked recording goes into the cast pack, and every actor rehearses against their real scene partners.

Notes:

- **Your own voice first.** Hearing a passage in your own reading is likely the most useful audio for memorizing it. A take can be redone for the whole passage or for one line.
- **Voice choice.** A voice picker lists every voice the browser offers, grouped by accent, with a preview button and a speed control. The choice is remembered per library, so Shakespeare can be British and Whitman American.
- **What is on offer varies.** Each device and browser supplies its own voices. Apple devices let the user download better ones in system settings, and the picker says how. Some browser voices are computed on the vendor's servers, so those need a connection and send the text out. The picker marks them, they are off by default, and using one on My texts takes a separate opt-in.
- **Long passages are spoken in pieces.** The app queues one line or sentence at a time, which keeps the highlight in step and avoids browsers that cut off long speech.
- **Pronunciation table.** Elisions and old forms that voices get wrong are respelled for the voice only, never on screen.
- **Recordings stay on the device.** Audio is stored compressed in the browser and included in the backup file. Safari and Chrome record in different formats, so a backup made in one must be tested for playback in the other, by hand on real devices, during phase 2.
- A flat cue voice is acceptable by design in scene work. It gives the actor no line reading to copy.

## Import, formats, and export

Bundled libraries are converted at build time; the user's own texts come in by file upload or paste, with Fountain as the native script format.

| Input | Handling | Phase |
| --- | --- | --- |
| Folger Shakespeare XML | Converted by a build script into one data file per work | 1 for King Lear, Hamlet, and Macbeth; 4 for everything |
| Text file or pasted text | Becomes a private monologue in My texts with a title and author the user types. Line breaks in the file are kept as lines; unbroken prose is split into sentences. No word glosses | 1 |
| Gloss and note sources | Looked up by dictionary headword first; keyed to individual lines later | 2 for headword lookup, 4 for line-keyed senses and notes |
| Pasted script | Detects `NAME: line` and NAME-on-its-own-line layouts; the user confirms the speaker list | 6 |
| Fountain file | Parsed directly; scene headings become sections | 6 |
| Pack file | Opens a shared piece with its audio and notes | 7 |
| Final Draft (.fdx) | Parsed to the same model | 7 |
| Drafter handoff | Opens a script straight from Drafter | 7 |
| Donne and Milton, public-domain editions | Converted into the same model, with word ids minted once and kept in a committed id map | 1 |
| Editions for the other bundled poets | Converted the same way | 8 |

Export covers the pack file, Fountain, and plain text. A full backup export saves My texts, marked passages, confusions, recordings, and statistics in one file.

## Privacy, storage, and copyright

The user's texts, recordings, and progress stay in their browser. Two things can leave the device, each only by the user's choice: a selection sent for live explanation, and text read aloud by a browser voice that is computed on its vendor's servers.

- **Storage.** My texts, passages, confusions, recordings, and statistics live in the browser's local database. The app asks the browser to keep the data from being cleared automatically.
- **Backup.** Browser storage can still be wiped by the user or the device. The app prompts for a backup export after meaningful work and makes restore a one-step import.
- **Live explanation.** Explain selection sends the highlighted span and its surrounding lines to a language-model service. The disclosure is on /settings, where the key is entered (nothing can be sent before a key exists), and the feature can be switched off, leaving every stored tier working.
- **Modern meaning (decided 2026-11-28).** The public build offers live explanation with the visitor's own API key: the visitor chooses Anthropic or OpenAI on /settings, enters their key, and is billed by their provider. Utenat holds no key and runs no server route for it; the call goes from the visitor's browser straight to the provider. Keys stay in that browser's localStorage, outside the backup file. The content security policy names the two provider hosts and nothing else. Off for My texts unless the visitor allows it. Besides the text and the key, the Anthropic SDK adds its own diagnostic headers to each request (X-Stainless-*: the SDK version, the browser runtime, and the operating system as the browser reports it).
- **My texts and the model.** Explain is off by default for My texts, so a copyrighted passage is never sent anywhere unless the user turns it on.
- **Analytics.** Page-view analytics only (Plausible, as on fotobogen.com), or none. Nothing about what is read, highlighted, or drilled is recorded.
- **Bundled texts.** The Folger Shakespeare files are offered [free for noncommercial use](https://www.folger.edu/about-us/what-we-do/about-the-folger-shakespeare/). The app stays free and carries the Folger credit. The license is CC BY-NC 3.0: sharing and adapting are allowed with credit to Folger Digital Texts, a link to the license, and a note that the text was changed.
- **Code and text are licensed separately.** The code is MIT. Each library folder carries its own license file, so the noncommercial terms on the Folger text are not swept under the MIT notice.
- **Glosses and notes.** Only public-domain reference works are bundled. Modern editors' notes are never copied in.
- **Copyrighted plays.** Shepard, Mamet, and anything similar exist only in the user's private library, typed or pasted from a copy they own. They are never in the repository or the public build.
- **Packs.** A pack is a file one person hands to another. Sharing a licensed script inside a pack is the sharer's responsibility. The export screen says so in one sentence.

This section describes the design intent and is not legal advice.

## Accessibility

The target is WCAG 2.2 AA from the first release, with screen-reader use treated as a primary way to run the app.

- **Hidden text stays hidden for everyone.** In Hide and Recite modes, concealed words are withheld from assistive technology too. A reveal is announced once, in a live region.
- **No forced timing.** Every timed gap has an untimed alternative and an adjustable pace.
- **Keyboard and switch.** Every action is reachable by keyboard, and the core loop runs on one key.
- **Text options.** Font size, line spacing, a dyslexia-friendly font, and light, dark, and high-contrast themes.
- **Audio always has text.** Any recorded or spoken cue can be shown as text at the same moment.
- **Motion and targets.** Reduced-motion settings are respected, and touch targets meet the 2.2 size minimum.
- **Testing.** Automated checks with axe on every build, plus manual passes with NVDA and VoiceOver before each phase ships.

Nothing depends on selecting text with a pointer. Every action offered on a selection (Say it, explain, Learn this) is also offered from a menu on each line and each speech, reachable by keyboard and by screen reader.

## Tech stack and architecture

The app is a set of static files served by nginx on a DigitalOcean droplet. Phase 1 has no server code and no database server. From phase 3, one small server route on the same droplet handles live explanation.

| Layer | Choice | Notes |
| --- | --- | --- |
| Framework | Nuxt 4, statically generated, client-rendered | Nuxt 5 when available |
| UI | Nuxt UI v4 | The "Meter" direction, specified in UI.md: dark by default, with light and high-contrast themes |
| Package manager | pnpm |  |
| Hosting | DigitalOcean droplet, provisioned with Laravel Forge; nginx serves the generated files | Builds run on the droplet. Nothing is host-specific, so the same files would also run on Netlify |
| Library data | One JSON file per work, built from the source editions | Loaded when a work is opened, then cached for offline use |
| Gloss data | JSON keyed to headwords at first and to word ranges later, built from the reference works | Stored paraphrases ship the same way |
| Build scripts | Node scripts in the repository | Convert editions, key glosses, generate scansion, draft and store paraphrases |
| Live explanation | A server route on the droplet that holds the API key and forwards a selection with its context. It requires a passphrase and enforces a daily spending cap | Off in a build with no key; everything else still works |
| Offline | Web app manifest in phase 1; service worker via the Nuxt PWA module in phase 2 | Installable from phase 1; reading and drilling work with no connection from phase 2 |
| Storage | IndexedDB through a thin wrapper such as Dexie | My texts, passages, confusions, statistics, audio blobs |
| Speech output | Browser speech synthesis | Device voices only |
| Recording | Browser MediaRecorder | Format differs by browser; see Voices |
| Playback and marking | Web Audio | Slices one recording by timestamps |
| Packs | A zip file holding JSON plus audio | Built and read in the browser |
| Script parsing | A Fountain parser and a plain-text speaker detector | Shared with Drafter where possible |
| Tests | Vitest, Playwright, axe |  |

Structure:

- The model, the review scheduler, and the parsers are plain TypeScript modules with no framework dependency, so Drafter or a later desktop wrapper can reuse them.
- The reader and the drills are separate layers over the same model. An uploaded text gets the reader, Say it, and the drills, without glosses or notes.
- Each library is a folder of data files with its own license file. The build picks up whatever folders are present.
- The explain route is the first moving part on a server. The droplet also leaves room for sync and for heavier build steps such as scansion, without changing hosts.

## Phases

Phase 1 is deliberately small: the memorizing loop on three plays and on uploaded or pasted monologues, then Donne and Milton to prove the model beyond Shakespeare. Everything that depends on an outside source or on browser audio recording waits for phase 2.

1. **The loop.** Macbeth first, then Hamlet and King Lear; As You Like It, Richard II, and Richard III in the library as well. The converter, with tests that check its counts against the source. Local storage. The reader, with act and scene navigation, on desktop and phone. Say it, with the voice picker. "Learn this," then four drills (Read, Hide, Recite, Review) with self-check and the trouble-spot bar. Uploaded or pasted monologues. Backup export and import. Then Donne and Milton as the second and third libraries, read and drilled with the same tools, without glosses. Dark and light themes. A web app manifest so the app can be added to the Home Screen, which on iOS keeps stored progress from being cleared.
2. **Voice and meter.** My voice: your own reading of a passage, marked by line, as its voice. Scansion, with marks the user can change. Tap a word for its lexicon entry. The Build and Listen drills. Offline install (the service worker; the manifest already shipped in phase 1), the high-contrast theme, and the accessibility pass by hand.
3. **Understanding.** Stored paraphrases, explain selection with follow-ups, the spoiler boundary, and the saved confusions list.
4. **All of Shakespeare, with the scholarship.** Every play, the sonnets, and the poems. Line-keyed senses, scholarly notes, and suggested passages.
5. **My texts.** The rest of the private library: scripts with several speakers, editing a text after import, and Record and compare for checking a recitation made from memory.
6. **Scene mode.** Part selection, device voices per speaker, tap and timed-gap advance, the three cue drills, script paste, and Fountain import.
7. **Packs, table reads, and experiments.** Pack export and import, cast-recorded lines, tap-to-mark, public-domain cast recordings, silence-based advance, Final Draft import, and the Drafter handoff.
8. **Further libraries.** Each as its own library folder: a converted edition, word glosses, and stored paraphrases. They arrive one at a time in the order of the Libraries table in `ROADMAP.md`, Yeats and the King James Bible first. Donne and Milton have already arrived in phase 1, as text only; their glosses and paraphrases come here.

Phase 1 is done when one speech from each of the three plays, and one uploaded monologue, has been memorized using only the app. Phase 2 does not start until that has happened.

No library beyond Shakespeare, Donne, and Milton is started until phases 1 to 4 are in daily use.

What was checked on 27 November 2026, and what is still open:

- **Folger text: checked.** The Folger's copyright policy licenses the Shakespeare texts under CC BY-NC 3.0. Sharing, remixing, and building on them is allowed. A converted version must credit Folger Digital Texts, link to the license, and say that the text was changed. Commercial use is not allowed, so the app stays free, with no ads and no paid tier. The Folger's site software and HTML are excluded from the license and are not used.
- **Folger file contents: open.** Download Macbeth and confirm word ids, headwords, line numbers, verse and prose, shared lines, and stage directions.
- **Lexicon: partly checked.** The Perseus Digital Library offers an XML download of what appears to be Schmidt's *Lexicon*, under a share-alike license that also asks for changes to be offered back. Confirm the text, its license, and how well its headwords match the Folger files. Needed for phase 2.
- **Scansion tool: partly checked.** Prosodic is an open-source metrical parser in Python whose own examples use Shakespeare. It is licensed GPL-3.0, so it runs as a separate build step and none of its code goes into the app. Confirm how it handles elisions and words it does not know. Needed for phase 2.

The teaser is already live at utenat.com and will need its wording changed to match this direction.

## Name

The name is Utenat, Norwegian for "by heart," with the tagline "Learn it by heart." The domain utenat.com is registered and serving the teaser. The name fits the new direction without change.

## Open questions

- [ ] Hamlet and King Lear survive in early printings that differ. How should the reader show passages found in only one of them: marked, unmarked, or switchable?
- [ ] Are your own recordings and device voices enough, or should chosen speeches also get other audio: an existing human recording, or narration generated once by a neural voice service and stored?
- [ ] Progress and recordings live in one browser. Is backup and restore enough for moving between phone and computer, or is sync through the droplet wanted later?
- [ ] Are Abbott, the Furness Variorum, and the first-series Arden volumes all confirmed public domain, and which exist as usable text?
- [ ] Are model-drafted notes that cite those sources acceptable as the scholarly tier, or should that tier hold only editors' own words?
- [ ] Which public-domain edition is the base text for each further library, which version where a poem exists in more than one, and what glossary sources exist for them? The Prelude ships whole in the 1850 text; should the 1805 text ship beside it?
- [ ] Should the suggested "worth memorizing" layer ship, or only the user's own marks?
- [ ] How does the public build offer live explanation: not at all, or with the visitor's own API key?
- [ ] Which model drafts the stored paraphrases, and what does one full pass over Shakespeare cost?
- [ ] Is the Type mode wanted, or does it pull the app away from speaking aloud?
- [ ] Is a zip file acceptable as the pack format?

## Sources

- [Folger copyright policy](https://folger.edu/copyright-policy/): the CC BY-NC 3.0 license on the Shakespeare texts and its conditions
- [Download Shakespeare's plays, sonnets, and poems](https://www.folger.edu/explore/shakespeares-works/download/): the available formats
- [Usage guidelines for Folger Shakespeare download formats](https://www.folger.edu/explore/shakespeares-works/download/usage-guidelines/): the XML encoding
- [Perseus Digital Library text 2008.01.0643](https://www.perseus.tufts.edu/hopper/text%3Fdoc=Perseus:text:2008.01.0643): the XML download offered for the lexicon; identity and license to confirm
- [Prosodic on PyPI](https://pypi.org/project/prosodic/): the metrical parser
- [Duke Center for the Study of the Public Domain, Public Domain Day 2026](https://web.law.duke.edu/cspd/publicdomainday/2026/): the 1930 cutoff
