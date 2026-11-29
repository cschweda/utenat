![utenat: read it, hear it, drill it, and learn it by heart](assets/og/og-image-dark.png)

# Utenat

**Learn anything worth knowing by heart.** Utenat is a free, open-source web app for memorizing text word for word, punctuation and line breaks included. Read a passage with the help you need, hear it read aloud, and drill it line by line until you can say it without the page.

It has seven bodies of work that reward the effort: **all of Shakespeare**, **John Donne's poems**, **John Milton's** *Paradise Lost*, **William Blake's** *Songs of Innocence and of Experience*, **Walt Whitman's** great poems, **T. S. Eliot's** *The Waste Land*, and the **King James Bible**. It is just as much for **your own texts**: paste in a monologue you're rehearsing, a poem you love, or a speech you have to give, and it gets the same tools. Your texts stay in your browser and are never uploaded.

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
| Notes on Shakespeare | **The Yale Shakespeare** (1917-1927), 23 volumes, as transcribed on [Wikisource](https://en.wikisource.org/). | Notes: public domain in the United States, some still under copyright elsewhere; transcription: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Lexicon | **Alexander Schmidt, *Shakespeare-Lexicon*** (third edition, 1902), 20,099 entries, from the [Perseus Digital Library](https://www.perseus.tufts.edu/hopper/text?doc=Perseus:text:1999.03.0079), Tufts University. | Book: public domain. Digital edition: published here under [CC BY-SA 3.0 US](https://creativecommons.org/licenses/by-sa/3.0/us/); what Perseus says about rights is in `libraries/lexicon/LICENSE.md` |
| Donne | **H. J. C. Grierson's Oxford edition, *The Poems of John Donne*** (1912), volume 1, in its original spelling, from the [Project Gutenberg transcription (eBook #48688)](https://www.gutenberg.org/ebooks/48688). A selection of 57 poems: thirty of the Songs and Sonets, three Elegies, Satyre III, all nineteen Holy Sonnets, and four of the Divine Poems. | Public domain |
| Milton | ***Paradise Lost***, the twelve-book text of 1674 in modern spelling, all 10,565 lines, from the [Project Gutenberg transcription (eBook #26)](https://www.gutenberg.org/ebooks/26). One line the transcription repeats by mistake (Book III) is removed, as recorded in `utenat.config.ts`. The prose Argument before each book comes from an [1890 reprint on Wikisource](https://en.wikisource.org/wiki/Paradise_Lost_(1890)). | Public domain |
| Blake | ***Songs of Innocence and of Experience***, all 45, from Copy Z (1826), Blake's own illuminated copy at the Library of Congress, in his spelling; ***Auguries of Innocence*** from his fair copy, the Pickering Manuscript; and **"And did those feet"** from the Preface to *Milton* (ed. Maclagan and Russell, 1907). All from [Wikisource](https://en.wikisource.org/wiki/Songs_of_Innocence_and_of_Experience_(1826)) transcriptions. | Public domain |
| Whitman | Seventeen poems of ***Leaves of Grass***, from the [Project Gutenberg transcription (eBook #1322)](https://www.gutenberg.org/ebooks/1322). | Public domain |
| Eliot | ***The Waste Land*** (1922), from the [Project Gutenberg transcription (eBook #1321)](https://www.gutenberg.org/ebooks/1321), without the notes. | Public domain in the United States; under copyright through 2035 elsewhere, including the United Kingdom and the European Union |
| King James Bible | The standardized text of 1769, all 66 books, from [eBible.org](https://ebible.org/details.php?id=eng-kjv). The translators' added words are kept in italics. | Public domain. In the United Kingdom, letters patent from the Crown restrict printing it |
| Your own texts | Whatever you paste or upload. | Yours. Kept only in your browser and your backup file; never in this repository or the published site |

The source files are kept unchanged in `sources/folger/`, `sources/gutenberg/`, `sources/wikisource/`, `sources/ebible/`, and `sources/eliot/`, and the converted texts in `libraries/`. How each source is read, and every quirk the converters handle, is in `docs/SOURCES.md`.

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

## Security

<!-- security-audits:start (written by `pnpm security-readme` from security/audits.json; do not edit by hand) -->
Every security audit and what was done about each finding is kept in `security/audits.json` and shown on the site's [Security page](https://utenat.com/security).

### Latest: Linking two devices, before it is switched on, 2026-11-29 (12 fixed, 1 mitigated)

No way was found past the number both people compare. Found and fixed before linking was ever switched on: a press meant for Cancel could have accepted a stranger, and one device could have used up the relay. Four findings were in adding a backup, which was already on the site.

*Method:* Two independent reviews, and an automated one. The encryption and screens were attacked in real browsers against a hostile relay. The relay and its nginx settings were reviewed by reading only: the reviewer was stopped before testing. What was found was then tested here. *Scope:* core/link.ts, app/utils/linkCarrier.ts, LinkDevice.vue, relay/, the /link/ block of nginx, and app/storage/backup.ts.

| | Severity | Issue | Fix | Status |
| --- | --- | --- | --- | --- |
| K1 | high | **A press meant for Cancel could accept a stranger** The screen changed under the pointer, with "They match" partly where Cancel had been. | The answers do nothing for a second and a half, and "They do not match" comes first. | fixed |
| K2 | high | **One device could use up the relay’s memory allowance** It could take piece after piece without reading any. | One delivery at a time, each with a deadline, dropped when the link ends. | fixed |
| K3 | high | **One address could take most links, or most connections** Only the rate of new links was limited. | Limits on open links and waiting requests for each address, and a lower total. | fixed |
| K4 | medium | **"Nothing was sent" could be false** It spoke for both devices, and knew only about one. | It speaks for its own device, and says what may have happened on the other. | fixed |
| K5 | medium | **An answer from a hostile relay could be endless, and Stop did not stop it** The time limit ended when the answer began. | Answers are read no further than a piece can be; Stop and the limit hold throughout. | fixed |
| K6 | medium | **Screens that could not be left, or came back dead** The list waited on the other device, and a page shown again had no link behind it. | Declining always works; leaving a page ends its link on the screen too. | fixed |
| K7 | medium | **Adding a backup did not list everything it added** Beats, stress marks, settings, and progress without results were added unlisted, and "everything is here already" could be said of them. | All are counted and listed. This was on the site. | fixed |
| K8 | low | **An empty, newer note in a file could take the place of a note here** The newer was kept, whatever it held. | An empty note replaces nothing, and the list says when words here are replaced. This was on the site. | fixed |
| K9 | low | **A large or tampered backup could stall the page** Histories were copied again for every result, and a line’s progress could be given many times. | Neither is so. This was on the site. | fixed |
| K10 | low | **Settings named after what every object has passed their checks, or refused the whole backup** Names were looked up as inherited ones too. | Only the app’s own names are. This was on the site. | fixed |
| K11 | medium | **Wrong codes could lock everyone out from few addresses** They were counted by a small part of an IPv6 network, and all limits came back at once. | Counted by the whole /48, and fading. Somebody with many networks could still block linking for a time; nothing else is affected. | mitigated |
| K12 | low | **Smaller ones in the relay and the screens** Parts of a piece that cost more than was counted; a refusal that could break a good link; a page that asked without rest; a link cut by somebody in between that looked like a code running out; adding and leaving at once. | All fixed. | fixed |
| K13 | medium | **The relay’s limits could be passed by changing networks inside one IPv6 /48** Open links, new links, and waiting requests were counted by the /64. An automated review of the fixes found it. | Each is counted by the /48 as well, with twice the allowance. | fixed |

*Checked and held up:*

- Key agreement, keys, nonces, and the order of pieces: a hostile relay that swaps keys, drops, repeats, reorders, alters, cuts off, or replays is refused, or the numbers differ.
- The main attacks on the screens, and those on backups and the relay’s memory, are now tests: they fail on the code as reviewed, and pass in Chrome’s engine and, for linking, Safari’s.
- Not yet checked: nginx on the server, and a real phone. Linking stays off until they are.

<details>
<summary><strong>Merging backups, second review, 2026-11-29</strong> (3 fixed)</summary>

Three findings: one fix had a gap, and two guarded adding a backup but not restoring one. Both now use the same checks. All fixed the same day.

*Method:* Automated security review of the fixes from the first; each finding reproduced by a test, then everything the app can make checked against the stricter rules. *Scope:* core/merge.ts, app/storage/backup.ts.

| | Severity | Issue | Fix | Status |
| --- | --- | --- | --- | --- |
| B6 | medium | **A smaller box in a tampered file could carry a far-off day** Where a history did not bear out the progress, the one claiming less was taken whole, so a small box could bring a late day with it and put the line off. | Progress here that its history bears out is kept. Otherwise the smaller box, the earlier day, and no later than the box allows. | fixed |
| B7 | medium | **An unreadable text could be restored, and then stop backups being added** A text was checked for its outline only, and only when adding. | One check of every part of a text, used by both; a text stored already that cannot be read stops nothing. | fixed |
| B8 | medium | **Restoring did not limit days** The limits on days and boxes applied when adding only. | They apply to both. When restoring, a review beyond them is brought within them rather than lost. | fixed |

*Checked and held up:*

- Nothing the app can make is refused: thousands of random texts, scripts, and screenplays, edited again and again, all pass. (This found two bugs in reading scripts, also fixed.)
- A file built to be slow to check is refused or read in good time.
- The damaged-file runs of the first review pass again.

</details>

<details>
<summary><strong>Merging backups review, 2026-11-29</strong> (5 fixed)</summary>

Four findings, and one found by the damaged files. Each needed a tampered or damaged backup that a person chose to open; none could read anything or send it anywhere. All fixed the same day.

*Method:* Automated security review of the commit that made Add from this file combine two devices' progress; each finding reproduced by a test, then backups damaged at random were added and restored. *Scope:* app/storage/backup.ts, app/storage/repo.ts, core/merge.ts.

| | Severity | Issue | Fix | Status |
| --- | --- | --- | --- | --- |
| B1 | medium | **A file could overwrite progress with claims nothing supported** A file holding all of a line's history and one attempt more was believed about the result, and its days were checked for shape only, so a line could be put off to the year 9999. | Progress from a file is taken only where replaying its history gives it; otherwise the one that claims less is kept. Days must be real, not in the future, and no further off than the longest interval. | fixed |
| B2 | medium | **A recording could replace another line's** A newer clip carrying the id of a different line's clip was written over it. | A clip is written under the id of the clip it replaces, its own if free, or a new one. | fixed |
| B3 | medium | **A note could replace one on another text** A newer note with the same id replaced the whole row, even where it was about other words. | It must be about the same words of the same text, and only its wording and date are taken. | fixed |
| B4 | medium | **Damaged rows could be stored and then stop pages working** Results, passages, beats, and reviews from a file were not checked for shape, and a result with no time made every trouble spot fail. | Every row is checked for shape, whether restored or added, and the code that reads them tolerates one already stored. | fixed |
| B5 | low | **One damaged recording made a whole backup unreadable** Audio whose text had the right characters but the wrong length threw an error while the file was being read. Found by the damaged files. | Such a recording is left out, and the rest is read. | fixed |

*Checked and held up:*

- 2,400 backups damaged at random, over six runs, were each tried, added, and restored: nothing here was changed or removed that should not be, and every row could still be read.
- A trial run and the real one always agree, and a trial run changes nothing.
- Adding is all or nothing.

</details>

<details>
<summary><strong>My texts review, 2026-11-29</strong> (2 fixed)</summary>

One finding and two slow cases, all in reading a pasted text. Each could only freeze the tab of the person pasting; nothing could be read or sent. All fixed the same day.

*Method:* Automated security review of the commit that added scripts and editing, then timing of every step that reads a pasted text on worst-case input. *Scope:* core/import.ts, core/script.ts, app/components/TextForm.vue.

| | Severity | Issue | Fix | Status |
| --- | --- | --- | --- | --- |
| T1 | medium | **A pasted text with certain spaces froze the page** Em and full-width spaces, a word processor's line breaks, and some others belonged to none of the importer's kinds of character, so it looped without end. It had been so since texts could be added; the new preview made it happen on pasting, before anything was added. | Every character now belongs to a kind, tested for every one in Unicode, and the loop always moves on. | fixed |
| T2 | low | **Long runs of mixed quote marks, or thousands of speakers, were slow** Reading them took time that grew with the square of their number. | Each quote mark is looked through once, and names are looked up rather than tried one by one, at most 500 of them. | fixed |

*Checked and held up:*

- Every Unicode character, alone and between words, is read without stopping.
- Twelve worst-case texts of 200,000 characters are each read in under 0.1 seconds.
- 60,000 random texts are read exactly as before the fix for T2.

</details>

<details>
<summary><strong>Review of the audit fixes, 2026-11-28</strong> (14 fixed, 2 mitigated)</summary>

Sixteen findings in the fixes themselves, over seven commits, all about failing closed and keeping secrets and text out of logs. All fixed or mitigated the same day.

*Method:* Automated security review of the commit that fixed the red and blue team findings. *Scope:* rebuild.sh, app/storage/backup.ts, app/composables/useMeaning.ts.

| | Severity | Issue | Fix | Status |
| --- | --- | --- | --- | --- |
| F1 | medium | **A deploy killed part-way could leave a release rollback would trust** Only a release that failed its checks while the script was still running was marked failed; one interrupted harder (the process killed) kept an ordinary name, and rollback could choose it. | A release is built as .pending and given its real name only after its checks pass; rollback and pruning accept only names of the exact form timestamp-commit, and rollback checks its candidate again before switching to it. | fixed |
| F2 | medium | **Re-running a deploy could skip the header check** After a deploy failed only at the security-header check, running it again found the commit already live and exited successfully without checking anything. | The header check is one function, run after every deploy and also when the commit is already live; it compares the content security policy and every configured header, and a missing expected value is an error. | fixed |
| F3 | medium | **The usage count from a backup was checked less strictly than it is read** A backup could restore a usage count whose per-model table was not an object, or whose numbers were not finite, which the Settings page would then try to show. | One strict check (a date, an object of finite counts from zero) is used both when restoring and when loading; anything else starts the count afresh. | fixed |
| F4 | medium | **A removed key stayed in other open tabs** Removing a key in Settings cleared it in that tab only; another tab of the site still held it in memory and could keep using it until reloaded. | Removing or changing a key now tells every open tab of the site at once (BroadcastChannel), and a remembered key changed in one window updates the others (the storage event). | fixed |
| F5 | medium | **Rollback trusted the release's own version file** The commit a rolled-back release had to report came from that release's version.json, so a changed release would check against itself. | The expected commit comes from the release's name and must match its version.json; an empty expected commit is refused; the required files must exist and not be empty. | fixed |
| F6 | medium | **A re-run checked the headers but not the public pages** When the commit was already live, a re-run checked only the security headers, not the public smoke paths and the commit the site reports. | One public check (every smoke path, the reported commit, the headers) runs after a deploy and on a re-run alike. | fixed |
| F7 | medium | **A session-only key could survive removal in another tab** A key kept only for the browser session lives in each tab's own session storage, so a tab could keep or later re-read a copy after the key was removed in another tab. | Each provider has a revocation generation in localStorage, raised whenever its key is removed or replaced; a session copy saved under an older generation is ignored and deleted. The key is read again from storage just before every request. | fixed |
| F8 | low | **Key-change listening depended on BroadcastChannel** Without BroadcastChannel, tabs did not listen for key changes at all, and a cleared storage (an event with no key) was ignored. | The storage listener is registered on its own, and a storage event with no key re-reads every provider. | fixed |
| F9 | medium | **The own-text consent could be stale in another tab** Withdrawing consent to send your own texts in one tab did not reach another open tab, which could still send one. | The consent is read straight from storage at the moment of sending, and a change in another tab is followed at once. | fixed |
| F10 | medium | **The revocation counter could be reset and matched again** The per-provider generation was a counter starting at zero, so clearing storage reset it and an old session copy of a removed key could match again. | It is now a fresh random token on every save, replacement, or removal; a session copy counts only while its exact token is current, and never when there is none. | fixed |
| F11 | medium | **The always-on API error log kept more than it needed** API errors were logged with the provider's full response body, and for a refusal with the model's own explanation, which could echo the selected text. | The log keeps what identifies the cause: the HTTP status, error type and code, the provider's own error message (the reader asked for it, as it is what tells a rejected key from an empty balance), and the request id. The full body is shown only in the dialog, and a refusal's explanation is not logged. | mitigated |
| F12 | medium | **Key redaction in the log was by pattern only** A key in an unusual shape, or a provider message quoting a masked key (sk-proj-****abcd), could get past the pattern. | The key in use is removed from every logged string by its exact value and by its longer pieces, and the pattern also covers masked keys. Unit-tested. | fixed |
| F13 | medium | **A masked or partly quoted key could reach the log** A provider message quoting a masked key with an unfamiliar prefix, or a short piece of the key, could get past the redaction. | Masked tokens of any prefix (****, …) are removed, and so is every 6-character run of the key in use. For a rejected key the log keeps only the status, type, code, and request id, not the provider's message. | fixed |
| F14 | medium | **Provider free text in the always-on log** The always-on API error log kept the provider's message for every kind of error, including requests about the reader's own texts, where it could echo part of the text. | For the reader's own texts, a rejected key, or a refusal, the log keeps a fixed summary with the status, type, code, and request id only. For bundled texts the provider's own message is kept for other errors (no credit, rate limits, bad requests), because it is what tells the cause apart, as the reader asked. | mitigated |
| F15 | medium | **Key pieces could survive redaction between two replacements** Redaction replaced key pieces one after another, so a short run of the key could remain between two replacements, and the patterns ran on the already-changed text. | Every pattern match and every 6-character run of the key in use is found on the original text, overlapping spans are merged, and each merged span is replaced once; asterisks, bullets (•, ●), and ellipses between characters count as masks. Exact unit tests restored. | fixed |
| F16 | low | **Masks on one side of a key, and short key ends** A key shown as "…wxyz" or "ab12…", or a few characters of the key in use beside a mask ("****wxyz"), could reach the log. | One-sided ellipses next to key characters count as masks (ordinary text like "Retrying..." is left alone), middle dots count as mask characters, and any 3-to-5-character start or end of the key in use beside a mask is removed. Unit-tested. | fixed |

</details>

<details>
<summary><strong>Red and blue team audit, 2026-11-28</strong> (8 fixed, 1 mitigated, 1 accepted)</summary>

No HTML injection and no way for an API key to leak were found. Ten findings: the most serious was that a crafted backup file could switch on online voices for your own texts. Eight are fixed, one mitigated, one accepted.

*Method:* Red team: an independent reviewer with the code and a threat model but not the authors' view of it, attacking the app, the backup format, the API-key handling, the headers and live server, the deploy script, and the supply chain, with proofs of concept run locally. Blue team: dependency audit, live header and TLS checks, then every finding fixed, tested, and recorded here. *Scope:* The whole repository at e44fbb7 and the live site (GET and HEAD only): app/, core/, scripts/, rebuild.sh, utenat.config.ts, the generated nginx config.

| | Severity | Issue | Fix | Status |
| --- | --- | --- | --- | --- |
| R1 | medium | **A crafted backup could switch on online voices for your own texts** Restoring a backup wrote its settings unchecked, and Say it trusted any value: a file sent to you could turn on online voices (and voices for your own texts), choose a vendor voice, pick the most expensive AI model, fake the usage count, or set a text size that made the reader unusable. Proven with a proof of concept against the real restore code. | The online-voice consents moved to localStorage with an exact "true" check, like the API keys and the own-text consent, so no file can carry them. A restore now accepts only known settings, each checked for type and range, and drops everything else; text size and spacing are clamped when loaded. Unit-tested with a doctored backup. | fixed |
| R2 | medium | **The live server runs an older nginx config** utenat.com still sends the earlier headers: no HSTS (Strict-Transport-Security), no Cross-Origin-Opener-Policy, a content security policy that blocks Modern meaning, and 404s under /_nuxt/ and /data/ cached for a year. Without HSTS, a first visit over a hostile network could be served a look-alike page asking for a key. | HSTS (one year, no preload) and Cross-Origin-Opener-Policy added to the config; the year-long cache now applies only to files that exist. Every deploy now compares the live security headers with the config and fails loudly when they differ. The new nginx config was pasted into Forge the same day; the live headers now match the config exactly (checked by curl and by every deploy). | fixed |
| R3 | medium | **A damaged backup could empty the browser and then say nothing changed** A backup whose date could not be read was accepted; after replacing every table, recording the date failed, and the page reported that nothing in the browser had changed. | A backup without a readable date is refused before anything is touched, and the restore never fails after the tables are replaced. Unit-tested. | fixed |
| R4 | medium | **Rollback could make a failed release live** A release that failed its checks was kept for inspection under the same name pattern as good ones, and rebuild.sh --rollback chose the newest release that was not live, so it could publish the failed one; rolling back twice flipped between two releases. | A failed release is renamed with .failed; rollback chooses the newest good release older than the live one, so repeated rollbacks go further back; failed releases are pruned separately. Tested on sample release directories. | fixed |
| R5 | low | **Scripts allowed with 'unsafe-inline'** The content security policy allowed any inline script. No injection point was found, but if one ever appeared the policy would not stop it. | Every generated page now carries its own policy naming the SHA-256 hash of each of its inline scripts (an import map, the color-mode loader, Nuxt's config), without 'unsafe-inline'. The browser enforces it alongside the header, so only the build's own inline scripts can run. Browser-tested on every page, with a check for policy violations. | fixed |
| R6 | low | **The pnpm used at deploy was not pinned by hash** Corepack downloads pnpm on the droplet by version only. | package.json pins pnpm 12.16.1 by its SHA-512 hash, so Corepack verifies what it downloads. | fixed |
| R7 | info | **The deploy check server took its host from the environment** scripts/serve-static.mjs listens on 127.0.0.1 unless HOST says otherwise; a HOST=0.0.0.0 in the droplet's environment would have exposed the pre-switch check. | rebuild.sh starts it with HOST=127.0.0.1 explicitly. | fixed |
| R8 | info | **Copied error details can quote part of a rejected key** A provider's answer to a rejected key may quote a few of its characters, and Copy error details copies the provider's answer in full. | Shown on purpose (the reader asked for every detail of an error); a note beside the button now says so. The full key is never shown or copied. | mitigated |
| R9 | info | **Two statements in the design document did not match the app** docs/DESIGN.md said live explanation is announced "at first use" (it is disclosed where the key is entered), and did not mention the diagnostic headers the Anthropic SDK adds to each request. | Both corrected in docs/DESIGN.md. | fixed |
| R10 | info | **Build-time-only issues** The source files' SHA-256 hashes are recorded but not checked by the converters; pnpm audit reports one moderate advisory (minimatch, GHSA-g3hv-75wg-m249) reached only through the build tools (nitropack's archiver), never shipped to the browser. | Accepted: the sources are committed and reviewed in git, and the build only ever uses its own glob patterns. Revisit when the build tools update. | accepted |

*Checked and held up:*

- No HTML injection: no v-html, innerHTML, eval, or new Function in app/ or core/ (the Mermaid diagrams on the Technical page are drawn in strict mode from fixed text in the page); pasted texts, backup titles, model answers, and provider errors are all rendered as text.
- API keys: only in localStorage or sessionStorage, never in IndexedDB or a backup, never in the page, URLs, or logs; no-referrer and noopener on outside links.
- A backup cannot point AI requests at another server: the provider and model are checked against the configured lists.
- No prototype pollution through a backup file.
- No request to any other origin from any page (Playwright), and no content security policy violations.
- The static server refused every path traversal tried (../, %2e%2e, ..%2f, %00, bad escapes).
- nginx: every header on every response including errors; dotfiles denied; the repository, logs, and lock files are outside the web root.
- rebuild.sh: no eval; branch names and commit messages are never executed; one deploy at a time; the live switch is atomic.
- Supply chain: every package pinned by integrity hash; only esbuild may run install scripts.
- No secrets anywhere in the git history.
- Say it never uses the browser's default voice, and online voices are off by default.

</details>

<details>
<summary><strong>Modern meaning review, 2026-11-28</strong> (4 fixed)</summary>

Four findings, all about keeping a visitor's own pasted texts from being sent to an AI provider without consent, and about the size of what is sent. All fixed the same day.

*Method:* Automated security review of the commits that added Modern meaning (live calls to Anthropic and OpenAI on the visitor's own API key). *Scope:* app/composables/useMeaning.ts, app/components/MeaningDialog.vue, core/meaning.ts, the reader page.

| | Severity | Issue | Fix | Status |
| --- | --- | --- | --- | --- |
| M1 | medium | **Own-text consent restorable from a backup file** The consent to send your own texts was an ordinary setting, so a crafted backup file, once restored, could switch it on. | The consent is kept per browser in localStorage, like the API keys, outside backups; only the exact value "true" counts. | fixed ([e44fbb7](https://github.com/cschweda/utenat/commit/e44fbb7)) |
| M2 | medium | **Own-text check could fail open while the page loaded** Whether a text was your own came from page metadata that loads separately; until it arrived, a pasted text looked like a bundled one. | Decided from the text being sent, and checked again inside the call itself. | fixed ([e44fbb7](https://github.com/cschweda/utenat/commit/e44fbb7)) |
| M3 | medium | **Own text could be passed off as a bundled one** A crafted backup could store one of your own texts labelled as a Shakespeare play, and the consent check trusted the label. | The check also uses the address the text was opened at (/mine/…), which no file can forge; restoring a backup forces every stored text's label back to "your own". Unit-tested. | fixed |
| M4 | low | **Context sent with a selection had no size cap** Context was limited by line count only; very long prose lines could send far more text than intended. | Capped in characters as well (meaning.contextChars), trimmed at line boundaries, nearest the selection kept. Unit-tested. | fixed ([e44fbb7](https://github.com/cschweda/utenat/commit/e44fbb7)) |

</details>

<details>
<summary><strong>Say it and deploy review, 2026-11-28</strong> (2 fixed)</summary>

Two findings, both fixed the same day.

*Method:* Automated security review of the commits for milestone 5 (Say it) and the deploy check server. *Scope:* app/composables/useSayIt.ts, app/speech/engine.ts, scripts/serve-static.mjs.

| | Severity | Issue | Fix | Status |
| --- | --- | --- | --- | --- |
| S1 | medium | **Say it could fall back to an online voice** Chrome loads its voice list late. Pressing Play before it arrived spoke with no voice set, and the browser's default can be an online voice, sending the text to the vendor without the opt-in. | Say it fails closed: it speaks only with a resolved, permitted voice, checked for every chunk, and says so when voices are still loading. Browser-tested. | fixed ([002a5c6](https://github.com/cschweda/utenat/commit/002a5c6)) |
| S2 | low | **Deploy check server listened on every interface** The server rebuild.sh starts to check a release listened on all interfaces; a malformed URL escape crashed it; its path guard accepted a sibling directory sharing the root's prefix. | Bound to 127.0.0.1; a malformed URL answers 400; the path guard requires a separator after the root. | fixed ([a180163](https://github.com/cschweda/utenat/commit/a180163)) |

</details>
<!-- security-audits:end -->

## Licenses

- **Code:** MIT; see `LICENSE`.
- **Notes on Shakespeare:** CC BY-SA 4.0, in their own folder; see `libraries/shakespeare-notes/LICENSE.md`.
- **Shakespeare text:** CC BY-NC 3.0, credited to Folger Digital Texts.
- ***The Waste Land*:** public domain in the United States only; see `sources/eliot/LICENSE.md`.
- **Donne, Milton, Blake, Whitman, and the King James Bible:** public domain (Grierson's 1912 Donne; the 1674 *Paradise Lost*; Blake's Copy Z and manuscripts; the 1769 text, whose printing the Crown restricts in the United Kingdom).
- **Fonts:** SIL Open Font License 1.1, with the license texts in `assets/fonts/`.
