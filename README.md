# Utenat starter package

Everything needed to start building Utenat in Claude Code. Unzip this into an empty repository.

## What is here

| File | Purpose |
| --- | --- |
| `KICKOFF.md` | The prompt to paste into Claude Code. Start here. |
| `CHANGELOG.md` | What has changed, kept up to date at each milestone. |
| `LICENSE` | MIT, for the code only. The Shakespeare text and the fonts carry their own licenses. |
| `HLD.md` | The high-level design: the product, the loop, architecture, phases, decisions, risks. Two diagrams in `hld/`. |
| `DESIGN.md` | The specification for phases 1 and 2: data model, reader, drills, audio, privacy, accessibility, stack, phases. |
| `ROADMAP.md` | Later work: the further bundled libraries and scene mode. Not being built yet. |
| `UI.md` | Notes on the look: tokens, type, grid, components, drill states and keys. The mockups in `ui/` are the source of truth for how it looks. |
| `ui/` | Token values, reference styles, three HTML mockups that open in a browser, screenshots, and the two fonts. |
| `og/` | The social preview image in the Meter style, 1200 by 630, dark and light, with the HTML it was rendered from. |

## How to start

1. Unzip into an empty Git repository and commit. `.gitignore` is included.
2. Open `ui/meter-desktop.html` and the two phone mockups in a browser, to see what you are asking for.
3. Open Claude Code in the repository and paste everything below the line in `KICKOFF.md`.
4. The first session ends when Claude Code has written `SOURCES.md`. Read it and approve it before any app code is written.

## What phase 1 is

The memorizing loop, and nothing else: read Macbeth, Hamlet, and King Lear; hear a passage with Say it; mark a passage; drill it with Read, Hide, Recite, and Review; upload or paste your own monologue and do the same; back everything up. Then Donne and Milton, to see the same tools on poems and on *Paradise Lost*.

It is done when one speech from each play, and one uploaded monologue, has been memorized using only the app. Donne and Milton are not part of that test.

Your own recorded voice, scansion, and word glosses are phase 2.

## Hosting

The app builds to plain static files and is served by nginx on the DigitalOcean droplet, deployed through Laravel Forge. Phase 1 has no server code. Point utenat.com at the droplet when the first build is ready; until then the teaser stays where it is.

## What has been checked, and what has not

Checked on 27 November 2026:

- The Folger Shakespeare texts are licensed CC BY-NC 3.0, which allows a free site to convert and publish them with credit. Source: <https://folger.edu/copyright-policy/>.
- The mockups in `ui/` were rendered in Chrome and looked at, in dark and light.

Not checked:

- What the Folger XML files actually contain (word ids, headwords, shared lines). Step 0 of the kickoff does this.
- Whether the Perseus lexicon download is Schmidt's *Lexicon* and how well it lines up with the Folger text. Phase 2.
- How well the Prosodic metrical parser scans dramatic verse with elisions. Phase 2.
- The high-contrast theme and the mockups on a real phone.
- Home Screen install on a real iPhone, and that progress survives a week without opening the app.

## Licenses

- Code you write: MIT, as planned.
- Fonts in `ui/fonts/`: SIL Open Font License 1.1; the license texts are alongside them.
- Shakespeare text, once converted: CC BY-NC 3.0, credited to Folger Digital Texts, kept in its own folder with its own license file.
