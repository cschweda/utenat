# Notes

Decisions made and questions still open, so a new session can pick up where the last one stopped.

## Where we are

- 2026-11-28: milestone 9 (Donne and Milton) done, and select-and-listen. Phase 1 is ready for its test: one speech from each play, and one monologue, memorized using only the app.
- 2026-11-28: milestone 9 brought into line with the kickoff (id maps in steps of 10, the Arguments, license files). Blake added at Chris's request (Copy Z). A /health route for UptimeRobot.
- Open: the poem layout (docs/UI.md, Poems) was decided while building, not approved from a mockup; Chris to confirm.
- 2026-11-28: Modern meaning, live on the visitor's own key (Anthropic or OpenAI), chosen by Chris over build-time stored meanings; a build-time pipeline was built and dropped unshipped. Settings page added. The CSP's connect-src names api.anthropic.com and api.openai.com. Phase 2 (DESIGN.md order) continues after this.
- 2026-11-28: red and blue team audit (security/audits.json, /security). One finding open until the nginx config is re-pasted into Forge (R2). Security and Technical details pages; internal pages in the library's Swiss layout; the top bar folds into a menu on narrow screens.

- 2026-11-28: phase 3 started at Chris's request, with phases 4 to 6 to follow before 7. `confusions` table approved. Stored paraphrases are left out: Chris chose live meanings. The lexicon lookup waits on Perseus's answer about its license.

## Decided

- 2026-11-28: files arranged as `docs/`, `design/` (mockups), `assets/` (fonts, og image, diagrams, screenshots), `sources/`. Root keeps README, LICENSE, CHANGELOG, `.gitignore`. This file lives at `docs/NOTES.md`.
- 2026-11-28: the mockup sample text in `design/ref.js` now matches Folger's Macbeth 1.7.1–7.

- Converter input: Folger XML (approved 2026-11-28). TEI Simple is kept for its lemmas in phase 2.
- Schema and id scheme as in `SOURCES.md`, section 3 (approved 2026-11-28).
- Shared verse lines keep Folger's separate numbers, linked by prev and next (approved 2026-11-28).
- Version stamp for source files: the header's edition number plus the file's SHA-256.
- Folger's zip also contains code (XSL, CSS, images); only the `.xml` files are kept.
- 2026-11-29: phase 6 at Chris's word. Rehearsals are not scored and store nothing; the others' recorded lines are ordinary recordings of a passage; Fountain texts keep their source, with `script.fountain`. Silence detection stays in the experiments.
- 2026-11-29: backups become .utenat files, with Add from this file and a warned replacement; My texts keep what was typed (`raw`), script options, and the next unused word id beside the work, none indexed, so no schema version; editing replaces the stored text, keeps the ids of words that stay, and never reuses an id. Approved by Chris.
- 2026-11-28: Donne and Milton come forward to phase 1, milestone 9, as text without glosses, to test the model beyond Shakespeare.

- Nuxt UI is kept for the parts where its accessibility work pays: menus, the line sheet, dialogs, selects. Buttons, rules, and the text column are small Meter components of our own, because the mockups are bespoke and restyling Nuxt UI's buttons would fight it.
- TypeScript is pinned to 6.x: vue-tsc cannot load TypeScript 7, which dropped the JavaScript API.
- pnpm 12 runs dependency build scripts only when listed in `pnpm-workspace.yaml` (`allowBuilds`): esbuild yes, vue-demi no.
- Unit tests live in `tests/unit/` and are type-checked as Node code (`nodeTsConfig` in `nuxt.config.ts`).
- Play data will be served from `/data/` with a content hash in each file name, so nginx can cache it for a year (naming to settle with the loader in milestone 3 or 4).

- 2026-11-28: the Netlify teaser site was deleted at Chris's request. utenat.com serves nothing until the droplet is set up (`docs/DEPLOY.md`).
- 2026-11-28: the repository is public at https://github.com/cschweda/utenat.
- 2026-11-28: utenat.com is live on the droplet through Forge. A push to main deploys, checked before and after the switch (`docs/DEPLOY.md`).
- Deploys: Forge Quick Deploy on push to `main` runs `rebuild.sh`. Static releases, checked before the `live` symlink switches, with version.json for verification.

- Schema additions found necessary in milestone 2: `continues` on lines and the `gap` mark (`docs/SOURCES.md`, section 5). Flagged to Chris for approval.
- Converted output has no conversion date, so the same source always gives the same bytes; the source hash identifies the build.
- Hamlet and King Lear: Folger XML only. TEI Simple (for lemmas in phase 2) can be fetched for them when phase 2 needs it.
- Milestone 2 has no user-visible change, so no new Playwright test; the existing suite still runs.

- 2026-11-28: every sitewide setting lives in `utenat.config.ts`; new settings go there too, never in components or scripts. Shell scripts read it through `scripts/config-get.ts`; the nginx config is generated from it (`pnpm nginx-conf`). The look stays in `design/tokens.css`.
- Utenat is framed as a memorization app for any text: Shakespeare first, then Donne, Milton, and your own texts (README, og image, site description).

- 2026-11-28: the library has six plays (As You Like It, Richard II, and Richard III added at Chris's request). The phase 1 test is still one speech each from Macbeth, Hamlet, and King Lear, plus one monologue.
- Storage layout approved 2026-11-28: settings, texts, passages, beats, reviews (one per drill unit), results (one row per unit per drill run).

- `core/` takes its settings as arguments and imports nothing from the app or the config (a test enforces it); the app passes the values from `utenat.config.ts`.
- Persistent storage is requested on the first save, not on load, so Firefox's prompt appears only once there is something to keep.

- URL structure approved 2026-11-28: `/<library>/<work>/<scene>`, e.g. `/shakespeare/macbeth/1.7`; a line is a fragment (`#64`); `/shakespeare/macbeth` opens the first scene; a prologue or epilogue is `/…/epilogue`. Later: `/milton/paradise-lost/9`, `/donne/<poem>`, `/mine/<id>`.

- Reader: the right panel (Say it, Learn this) arrives with milestones 5 and 6; until then the text column takes its place. The trouble-spot bar column is drawn and empty until drills record results (milestone 6).
- Each prose line keeps its own menu button (shown every fifth line, and on focus), so a screen reader hears the line numbers inside prose paragraphs. Accepted, so every line has a menu by keyboard.

- Say it is tested with a fake engine; headless browsers cannot speak. **Covered only by testing by hand:** real audio; each device's real voice list and which voices are online (Chrome's "Google" voices; Safari's are all on-device); iOS's rule that speech must start from a tap (the first chunk is spoken inside the click handler); Chrome's habit of dropping long utterances (avoided by reading a line at a time); how each voice handles the respellings.
- Screen readers and Say it both speak; Say it does not announce each line, to avoid talking over a screen reader.

- Drill URLs approved 2026-11-28: `/<library>/<work>/learn/<passage id>` (Read), then `/hide`, `/recite`, `/review`. Passage ids are 8 lowercase letters and digits.

- A passage's speaker (the part being learned) is the speaker with the most words in it, stored on the passage (an unindexed field, so no schema version change). Choosing another speaker is not offered yet; later.
- Deleting a passage keeps its lines' review state and results: they belong to the lines, which other passages may share.
- Beats run from their start line to the next beat; a drill's scope is the whole passage or one beat (`?beat=<id>`, a query, not part of the address).

- Restore replaces everything in the browser rather than merging: simplest to trust for moving between phone and computer. Merging is later, if wanted.
- Anything handed to IndexedDB must be plain data, never a Vue reactive proxy: settings and restore make plain copies (both bugs were real).

## Open

- Optional: an AAAA record for utenat.com (`2604:a880:400:d1:0:5:54e2:b001`, the droplet's IPv6, as w1913.com uses).

- Editions for Donne and Milton: chosen at the start of milestone 9.
- 
## Later


- Glosses and paraphrase for Donne and Milton (phase 8).
- Lemmas from TEI Simple as a sidecar file for the phase 2 gloss.
