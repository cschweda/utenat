# Changelog

All notable changes to Utenat are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/). Phase 1 builds toward 0.1.0; each milestone adds an entry under Unreleased.

## [Unreleased]

### Added

- Starter package: `HLD.md`, `DESIGN.md`, `UI.md`, `ROADMAP.md`, and `KICKOFF.md`, the architecture and phases diagrams in `hld/`, the Meter mockups, tokens, fonts, and screenshots in `ui/`, and the social preview image in `og/`.
- Web app manifest in phase 1, so the app can be added to the Home Screen. On iOS this keeps Safari from clearing stored progress after seven days without a visit. The service worker and offline install stay in phase 2.
- Drill states and keys for Recite and the other drills (`UI.md`, Drill screens): Space checks and then advances, L is "Line!", M is "Missed".
- Review scheduler defaults: five boxes due after 0, 1, 3, 7, and 21 days, and a "memorized" test (every drill unit at box 4 or higher) that measures the phase 1 goal.
- `--ol` token for outlines of controls that have no text, and `--heat-1` to `--heat-5` for the trouble-spot bar.
- `.gitignore`, `LICENSE` (MIT, for the code), and this changelog.

### Changed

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
