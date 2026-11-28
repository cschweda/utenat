![utenat: read it, hear it, drill it, and learn it by heart](assets/og/og-image-dark.png)

# Utenat

**Learn anything worth knowing by heart.** Utenat is a free, open-source web app for memorizing text word for word, punctuation and line breaks included. Read a passage with the help you need, hear it read aloud, and drill it line by line until you can say it without the page.

It starts with four bodies of work that reward the effort: **Shakespeare's plays**, **John Donne's poems**, **John Milton's** *Paradise Lost*, and **William Blake's** *Songs of Innocence and of Experience*. It is just as much for **your own texts**: paste in a monologue you're rehearsing, a poem you love, or a speech you have to give, and it gets the same tools. Your texts stay in your browser and are never uploaded.

"Utenat" is Norwegian for "by heart". The app is being built in the open: <https://utenat.com>.

## What it does

- **Read.** The text exactly as printed, with line numbers, speakers, and verse and prose laid out differently.
- **Hear it.** Say it reads a line, a speech, or a passage aloud in a voice on your device, British English by default for Shakespeare.
- **Mark it.** Turn any run of lines into a passage to learn, and divide it into beats.
- **Drill it.** Hide fades the words in three steps. Recite clears the screen, and "Line!" gives you the next few words when you're stuck. You check yourself after each line.
- **Review it.** Lines that needed a prompt come back sooner; solid ones come back later. A bar beside each line shows where the trouble is.
- **Keep it.** No account. Everything you make stays in your browser, with one-file backup and restore.

## Sources

| Library | Source | Terms |
| --- | --- | --- |
| Shakespeare | **Folger Digital Texts** (The Folger Shakespeare), edited by Barbara A. Mowat and Paul Werstine, Folger Shakespeare Library. Downloaded as Folger XML, which marks every word with a stable id and records verse and prose, shared lines, stage directions, emendations, and text found in only one early printing. [Download page](https://www.folger.edu/explore/shakespeares-works/download/) · [copyright policy](https://www.folger.edu/copyright-policy/) | [CC BY-NC 3.0](https://creativecommons.org/licenses/by-nc/3.0/): free to adapt with credit and a note of changes; no commercial use, so Utenat stays free |
| Donne | **H. J. C. Grierson's Oxford edition, *The Poems of John Donne*** (1912), volume 1, in its original spelling, from the [Project Gutenberg transcription (eBook #48688)](https://www.gutenberg.org/ebooks/48688). A selection of 57 poems: thirty of the Songs and Sonets, three Elegies, Satyre III, all nineteen Holy Sonnets, and four of the Divine Poems. | Public domain |
| Milton | ***Paradise Lost***, the twelve-book text of 1674 in modern spelling, all 10,565 lines, from the [Project Gutenberg transcription (eBook #26)](https://www.gutenberg.org/ebooks/26). One line the transcription repeats by mistake (Book III) is removed, as recorded in `utenat.config.ts`. The prose Argument before each book comes from an [1890 reprint on Wikisource](https://en.wikisource.org/wiki/Paradise_Lost_(1890)). | Public domain |
| Blake | ***Songs of Innocence and of Experience***, all 45, from Copy Z (1826), Blake's own illuminated copy at the Library of Congress, in his spelling; ***Auguries of Innocence*** from his fair copy, the Pickering Manuscript; and **"And did those feet"** from the Preface to *Milton* (ed. Maclagan and Russell, 1907). All from [Wikisource](https://en.wikisource.org/wiki/Songs_of_Innocence_and_of_Experience_(1826)) transcriptions. | Public domain |
| Your own texts | Whatever you paste or upload. | Yours. Kept only in your browser and your backup file; never in this repository or the published site |

The source files are kept unchanged in `sources/folger/`, `sources/gutenberg/`, and `sources/wikisource/`, and the converted texts in `libraries/`. How each source is read, and every quirk the converters handle, is in `docs/SOURCES.md`.

The typefaces are [Archivo](https://github.com/Omnibus-Type/Archivo) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), both under the SIL Open Font License and self-hosted, so the app makes no requests to anyone else.

## Status

Phase 1 is the memorizing loop on six plays (Macbeth, Hamlet, King Lear, As You Like It, Richard II, and Richard III) plus your own monologues; then Donne and Milton. It is done when one speech from each play, and one monologue of your own, have been memorized using only the app.

| Step | | |
| --- | --- | --- |
| 0 | Source check | Done |
| 1 | Scaffold, deploy, Home Screen install | Done; live at utenat.com |
| 2 | Converter for the Folger texts | Done, for all six plays |
| 3 | Core logic and storage | Done |
| 4 | Reader | Done |
| 5 | Say it | Done |
| 6 | Passages and drills | Done |
| 7 | Your own texts | Done |
| 8 | Backup | Done |
| 9 | Donne and Milton | Done |

Later phases add your own recorded voice, stress marks for verse, word glosses, plain-English paraphrase, and scene work for actors (`docs/ROADMAP.md`).

## Running it

Node 24 (`nvm use` reads `.nvmrc`) and pnpm through Corepack:

```bash
corepack pnpm install
pnpm dev          # http://localhost:3000
pnpm check        # type check, unit tests, static build, browser tests with axe
pnpm serve        # serve the built site as nginx would
pnpm convert      # rebuild libraries/shakespeare from the Folger XML
```

**Settings.** Every sitewide setting lives in `utenat.config.ts`, with a note on each saying what it does and whether it is safe to change. Change settings there, not in the code.

**Deploying.** A push to `main` deploys through Laravel Forge, which runs `rebuild.sh`. A release is checked before it goes live and again after. Setup and day-to-day use are in `docs/DEPLOY.md`.

## Layout

| Path | What is there |
| --- | --- |
| `utenat.config.ts` | Every sitewide setting, explained. |
| `app/` | The Nuxt app: pages, components, and the CSS that maps Nuxt UI onto the Meter tokens. |
| `core/` | Framework-free TypeScript: the data schema and the text helpers, then the review scheduler. |
| `libraries/` | Converted texts, one folder per library, each with its own license. |
| `sources/` | Source editions as downloaded, unchanged, each with its license and credit. |
| `scripts/` | The converter, the config and nginx helpers, and the static server the tests use. |
| `tests/` | Unit tests (Vitest) and browser tests with axe (Playwright). |
| `public/` | Files served as they are: the app icons. |
| `design/` | The Meter mockups, the source of truth for the look, with `tokens.css`. |
| `assets/` | Fonts, the social preview image, diagrams, screenshots, and the icon source. |
| `deploy/` | The nginx config for the Forge site, generated from `utenat.config.ts`. |
| `rebuild.sh` | Builds, checks, and publishes a release on the droplet. |
| `docs/` | The plan: `KICKOFF`, `HLD`, `DESIGN`, `UI`, `ROADMAP`, `SOURCES`, `DEPLOY`, and `NOTES`. |

## Accessibility and privacy

- **Accessibility:** the target is WCAG 2.2 AA. Every action works from the keyboard, nothing depends on selecting text with a pointer, and axe runs on every build.
- **Privacy:** there are no accounts and no analytics. The page is only allowed to talk to utenat.com, a rule the browser enforces, and nothing you write or drill leaves your device.

## Licenses

- **Code:** MIT; see `LICENSE`.
- **Shakespeare text:** CC BY-NC 3.0, credited to Folger Digital Texts.
- **Donne, Milton, and Blake:** public domain (Grierson's 1912 Donne; the 1674 *Paradise Lost*; Blake's Copy Z and manuscripts).
- **Fonts:** SIL Open Font License 1.1, with the license texts in `assets/fonts/`.
