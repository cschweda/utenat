# Notes

Decisions made and questions still open, so a new session can pick up where the last one stopped.

## Where we are

- 2026-11-28: step 0 done and approved. Next: milestone 1, the scaffold.

## Decided

- 2026-11-28: files arranged as `docs/`, `design/` (mockups), `assets/` (fonts, og image, diagrams, screenshots), `sources/`. Root keeps README, LICENSE, CHANGELOG, `.gitignore`. This file lives at `docs/NOTES.md`.
- 2026-11-28: the mockup sample text in `design/ref.js` now matches Folger's Macbeth 1.7.1–7.

- Converter input: Folger XML (approved 2026-11-28). TEI Simple is kept for its lemmas in phase 2.
- Schema and id scheme as in `SOURCES.md`, section 3 (approved 2026-11-28).
- Shared verse lines keep Folger's separate numbers, linked by prev and next (approved 2026-11-28).
- Version stamp for source files: the header's edition number plus the file's SHA-256.
- Folger's zip also contains code (XSL, CSS, images); only the `.xml` files are kept.
- 2026-11-28: Donne and Milton come forward to phase 1, milestone 9, as text without glosses, to test the model beyond Shakespeare.

## Open

- Editions for Donne and Milton: chosen at the start of milestone 9.
- 
## Later

- Glosses and paraphrase for Donne and Milton (phase 8).
- Lemmas from TEI Simple as a sidecar file for the phase 2 gloss.
