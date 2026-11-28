![utenat: learn it by heart](assets/og/og-image-dark.png)

# Utenat

A free, open-source web app for reading Shakespeare with help and learning passages by heart. "Utenat" is Norwegian for "by heart". The app is not built yet. This repository holds the design and the build plan, and the build runs in Claude Code from `docs/KICKOFF.md`.

## Layout

| Path | What is there |
| --- | --- |
| `docs/KICKOFF.md` | The prompt that drives the build in Claude Code. Start here. |
| `docs/HLD.md` | The high-level design: the product, the loop, architecture, phases, decisions, risks. |
| `docs/DESIGN.md` | The specification for phases 1 and 2: data model, reader, drills, audio, privacy, accessibility, stack, phases. |
| `docs/UI.md` | Notes on the look: tokens, type, grid, components, drill states and keys. |
| `docs/ROADMAP.md` | Later work: the further bundled libraries and scene mode. |
| `docs/SOURCES.md` | The source check: what the Folger files encode, and the approved data schema. |
| `docs/DEPLOY.md` | Setting up DNSimple and Forge, and deploying day to day. |
| `docs/NOTES.md` | Decisions made and questions open, so a new session can pick up the thread. |
| `design/` | The Meter mockups, which are the source of truth for the look: three HTML screens that open in a browser, `tokens.css`, reference styles, and sample data. |
| `assets/fonts/` | Archivo and JetBrains Mono, self-hosted, with their licenses. |
| `assets/og/` | The social preview image, 1200 by 630, dark and light, with the HTML it was rendered from. |
| `assets/diagrams/` | The architecture and phases diagrams; `phases.html` is the source of `phases.png`. |
| `assets/screenshots/` | The mockups rendered in dark and light. |
| `sources/folger/` | The Folger Shakespeare source files, unchanged, with their license and credit. |
| `app/` | The Nuxt app: pages, components, and the CSS that maps Nuxt UI onto the Meter tokens. |
| `public/` | Files served as they are: the web app manifest and icons. |
| `libraries/` | Converted texts, one folder per library, each with its own license. |
| `scripts/` | Build and serve scripts; the converter arrives in milestone 2. |
| `tests/` | Unit tests (Vitest) and browser tests with axe (Playwright). |
| `deploy/` | The nginx rules for the Forge site. |
| `rebuild.sh` | Builds, checks, and publishes a release on the droplet; Forge runs it on every push to `main`. |
| `assets/icons/` | The source of the app icons. |
| `CHANGELOG.md` | What has changed, updated at each milestone. |
| `LICENSE` | MIT, for the code only. |

## How to start

1. Open `design/meter-desktop.html` and the two phone mockups in a browser to see the look.
2. Open Claude Code at the root of the repository and paste everything below the line in `docs/KICKOFF.md`.
3. Step 0 and milestone 1 are done. The next session starts at milestone 2, the converter.

To run it locally (Node 24; `nvm use` reads `.nvmrc`):

```bash
corepack pnpm install
pnpm dev          # http://localhost:3000
pnpm check        # type check, unit tests, static build, browser tests with axe
pnpm serve        # serve the built site from .output/public, as nginx would
```

To deploy: a push to `main` deploys through Laravel Forge, which runs `rebuild.sh`. Setup and day-to-day use are in `docs/DEPLOY.md`.

## What phase 1 is

The memorizing loop and nothing else:

- read Macbeth, Hamlet, and King Lear;
- hear a passage with Say it;
- mark a passage;
- drill it with Read, Hide, Recite, and Review;
- upload or paste your own monologue and do the same;
- back everything up.

Then Donne and Milton, to see the same tools on poems and on *Paradise Lost*.

Phase 1 is done when one speech from each play, and one uploaded monologue, have been memorized using only the app. Donne and Milton are not part of that test. Your own recorded voice, scansion, and word glosses are phase 2.

## Hosting

The app builds to plain static files, served by nginx on a DigitalOcean droplet and deployed through Laravel Forge. Phase 1 has no server code. Point utenat.com at the droplet when the first build is ready; until then the teaser stays where it is.

## What has been checked, and what has not

Checked:

- The Folger license (CC BY-NC 3.0), and what the Folger XML encodes: word ids, line numbers, verse and prose, shared lines, stage directions, and variant marking. See `docs/SOURCES.md`. Checked on 28 November 2026.
- The mockups in `design/`: rendered in Chrome in dark and light, and passing axe at AA and a contrast check.

Not checked:

- Whether the Perseus lexicon download is Schmidt's *Lexicon*, and how well it lines up with the Folger text. Phase 2.
- How well the Prosodic metrical parser scans dramatic verse with elisions. Phase 2.
- Public-domain editions for Donne and Milton. Milestone 9.
- The high-contrast theme, and the mockups on a real phone.
- Home Screen install on a real iPhone, and that progress survives a week without opening the app.

## Licenses

- **Code:** MIT; see `LICENSE`.
- **Fonts** in `assets/fonts/`: SIL Open Font License 1.1, with the license texts alongside.
- **Shakespeare text:** CC BY-NC 3.0, credited to Folger Digital Texts. The source files and the converted output each sit in their own folder with their own license file.
