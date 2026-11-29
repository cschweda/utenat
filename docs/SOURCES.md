# Sources: the step 0 check

28 November 2026. Everything below was read from the live Folger site and from the downloaded files. Nothing is quoted from memory.

**Status: approved 28 November 2026.** The schema, the id scheme, and Folger XML as the input are approved. Shared lines follow Folger's numbering (risk 1); `DESIGN.md` and `UI.md` are updated to match.

**Summary.** The license is as described. Use **Folger XML** as the converter's input. Its word ids are stable, it never renumbers, and it marks verse, prose, shared lines, stage directions, emendations, and text found in only one early printing. One finding contradicts `DESIGN.md`: Folger gives each share of a split verse line **its own line number**. I need your decision on that before the schema is final (risk 1).

## 1. The license

From <https://www.folger.edu/copyright-policy/>, under "Restrictions → The Folger Shakespeare":

> The texts of Shakespeare's works found on this site are from the Folger Digital Texts collection. Folger Digital Texts is licensed under a Creative Commons Attribution-NonCommercial 3.0 Unported license. This means that anyone who wants to read, search, share, remix, transform, and build on Folger Digital Texts is free to do so, under two very important conditions:
>
> **Attribution:** Any time you create a new version or distribute Folger Digital Texts in a form other than the ones we make available here, you must credit Folger Digital Texts as the original source, provide a link to the Creative Commons license, and state whether any changes were made to the content.
>
> **NonCommercial:** It's important to us that the resources we make freely available through Folger Digital Texts remain free. That means that you may not use the material from Folger Digital Texts for commercial purposes.

And under "Other restrictions":

> None of the software, HTML code, and other code on the Folger website is included in the Creative Commons license.

Each XML file says the same in its own header: `<licence target="http://creativecommons.org/licenses/by-nc/3.0/deed.en_US">Distributed under a Creative Commons Attribution-NonCommercial 3.0 Unported License</licence>`.

**Differences from the summary in the kickoff:** none in substance. Two things to know:

- **The rest of folger.edu is a different license.** Content on Folger websites other than the Shakespeare texts is CC BY-SA 4.0 (share-alike, commercial use allowed). Nothing from the site pages (synopses, essays, glossaries) may be copied into Utenat under the text license. We don't plan to copy any of it.
- **The download zip contains Folger code.** The Folger XML zip also holds `fdt.xsl`, two CSS files, and PNG images: Folger's own rendering code, which the license excludes. Only the `.xml` text files were extracted and kept; the zips stay out of the repository.

**Credit line.** For the app's About page, the reader's footer, and `libraries/shakespeare/LICENSE.md`:

> Shakespeare texts from **Folger Digital Texts** (The Folger Shakespeare), edited by Barbara A. Mowat and Paul Werstine, Folger Shakespeare Library, <https://www.folger.edu/explore/shakespeares-works/>. Licensed under [CC BY-NC 3.0](https://creativecommons.org/licenses/by-nc/3.0/). **Changed:** converted from Folger XML to JSON for reading and memorizing; the words, spelling, and punctuation are not altered; Folger's notes, front matter, and revision history are left out.

A short form for tight spaces such as the phone footer: "Text: Folger Digital Texts, CC BY-NC 3.0, converted for Utenat", linking to the About page.

## 2. What the files encode

Downloaded from <https://www.folger.edu/explore/shakespeares-works/download/> (the "XML" and "TEISimple XML" links for Macbeth):

| File | Kept at | Size | SHA-256 |
| --- | --- | --- | --- |
| Folger XML | `sources/folger/folger-xml/Mac.xml` | 2,275,306 bytes | `b3ec245a…3305270` |
| TEI Simple | `sources/folger/tei-simple/Mac.xml` | 2,722,297 bytes | `a078b85a…f4b10e8d27` |

I also downloaded Hamlet's Folger XML to the scratchpad, not the repository, because Macbeth survives only in the Folio and has no early-printing variants to examine. The Hamlet figures below come from that file.

### Comparison

| What | Folger XML | TEI Simple |
| --- | --- | --- |
| Word ids | Every `w`, `pc` (punctuation), and `c` (space) has one: `w0066730`, `p0066860`, `c0066740` | `w` and `pc` only: `fs-mac-0066730`. **Same numbers**: all 18,172 words match in order and text |
| Headwords | None | `lemma` and a MorphAdorner part of speech on 16,478 words (`lemma="thank"` on "thanks") |
| Spaces and punctuation | Explicit tokens. A space is `<c> </c>`; punctuation attached to a word has no `c` before it; a dash joins with no space (`both.—Go`). A line break is a new line milestone, with no token for it | `<c> </c>` with no id |
| Line numbers | `<milestone unit="ftln" n="1.7.1" xml:id="ftln-0457" corresp="#w… #c… …">`: act.scene.line, a through-line number, and the exact tokens of the line | `<l n="1.7.1" xml:id="ftln-0457">` wrapping the tokens; prose uses `<lb n=…>` |
| Verse or prose | Per line: `ana="#verse"` (2,119), `#short` (174), `#prose` (163) | Implied by `l` versus `p`; 172 `l@ana` |
| Shared verse lines | `prev="#ftln-0006"` and `next="#ftln-0007"` on the line milestones; **each share has its own number** | `part="I"` and `part="F"`, with some `prev` and `next`; the counts don't pair up cleanly (224 initial, 204 final) |
| Stage directions | `<stage n="SD 1.2.48.1" type="exit" who="#…">`, words with ids, inside or between speeches; `rend="inline"` when inside a line | `<stage>`, 251 against 216 (some are split) |
| Early printings | Standoff pointers over token ids. In Hamlet, `<ptr ana="#texta" target="#w… …">` is "text from the Folio not found in the Second Quarto" (318) and `#textb` is "lines from the Second Quarto not found in the Folio" (29). Each play defines the labels in its own `<interp>` | Not marked |
| Emendations | `<ptr type="emendation" ana="#emend">`, 124 in Macbeth and 228 in Hamlet | Not marked |
| Revision history | `<app><rdg wit="#print #adobe">,</rdg></app>` records Folger's earlier readings; 41 in Macbeth | Not present |
| Version | `<edition n="0.9.2.1">`, dated "July, 2016" (Hamlet: 0.9.2.2) | `<edition n="0.5">An early release. Some encoding choices remain to be refined or extended.</edition>` |

### Samples

Macbeth 1.7.1, Folger XML, shortened:

```xml
<sp xml:id="sp-0457" who="#Macbeth_Mac">
<speaker xml:id="spk-0457"><w xml:id="w0066720">MACBETH</w></speaker>
<ab xml:id="ab-0457">
<milestone unit="ftln" xml:id="ftln-0457" n="1.7.1" ana="#verse" corresp="#w0066730 #c0066740 … #w0066920"/>
<w xml:id="w0066730" n="1.7.1">If</w>
<c xml:id="c0066740" n="1.7.1"> </c>
<w xml:id="w0066750" n="1.7.1">it</w>
…
<w xml:id="w0066850" n="1.7.1">done</w>
<pc xml:id="p0066860" n="1.7.1">,</pc>
<c xml:id="c0066870" n="1.7.1"> </c>
```

A shared line, Macbeth 1.1.6 and 1.1.7 ("Where the place?" / "Upon the heath."):

```xml
<milestone unit="ftln" xml:id="ftln-0006" n="1.1.6" ana="#verse" next="#ftln-0007" corresp="…"/>
… FIRST WITCH: Where the place?
<sp xml:id="sp-0007" who="#WITCHES.2_Mac"> …
<milestone unit="ftln" xml:id="ftln-0007" n="1.1.7" ana="#verse" prev="#ftln-0006" corresp="…"/>
… SECOND WITCH: Upon the heath.
```

TEI Simple, the same share:

```xml
<l xml:id="ftln-0006" n="1.1.6" part="I">
  <w xml:id="fs-mac-0000940" n="1.1.6" lemma="where" ana="#crq-q" facs="mac.1.1.0008">Where</w>
```

Prose, Macbeth 1.1.9: `<milestone … n="1.1.9" ana="#prose" …/>` then the tokens of "I come, Graymalkin."

A stage direction inside a speech, Macbeth 1.2.48:

```xml
<w xml:id="w0008680" n="1.2.48">surgeons</w>
<pc xml:id="p0008690" n="1.2.48">.</pc>
<lb xml:id="lb-00610"/>
<stage xml:id="stg-0061.1" n="SD 1.2.48.1" type="exit" who="#SOLDIERS.Captain_Mac #ATTENDANTS.0_Mac">
<w xml:id="w0008700" n="SD 1.2.48.1">The</w> … Attendants …
```

Passages found in one early printing only, Hamlet: `<ptr xml:id="ptr-0546" type="emendation" ana="#textb" target="#w0017440 #w0017450 #c0017460 …"/>`.

### Versions we can record

The files are not consistent about their own dates. For Macbeth, the download page says "Last updated: Jul 31, 2015", the header says "July, 2016", and the file inside the zip is dated 3 April 2020. **Record the header's edition number and the SHA-256 of the source file.** The hash is the stamp that actually identifies the text.

### Recommendation: Folger XML

1. It is the only format that marks Folio-only and Quarto-only text, and emendations. The kickoff requires keeping that marking for Hamlet and Lear.
2. Each line is given as the exact list of its tokens, with verse, prose, or short line and its shared-line links. The converter reads structure directly instead of inferring it.
3. It is the more mature encoding: edition 0.9.2.x, against TEI Simple's 0.5 "early release".
4. Spaces carry ids too, so rebuilding the exact text is plain concatenation.

TEI Simple's one advantage is its lemmas, a plausible bridge to the lexicon in phase 2. The word ids are the same numbers, so a phase 2 build step can read lemmas from TEI Simple and attach them by id, with no change to the phase 1 data. Both files are kept in `sources/folger/` for that reason.

## 3. Proposed data schema

**Needs your approval: hard to reverse.**

One file per work, `libraries/shakespeare/macbeth.json`. Tokens are stored once, as parallel arrays. Everything else is a range of **token indices** inside the file, which keeps it small. Saved user data (passages, beats, review state) points at **word ids**, never indices. The loader builds the id-to-index map when a work opens.

```jsonc
{
  "schema": 1,
  "work": {
    "id": "shakespeare/macbeth", "title": "Macbeth", "author": "William Shakespeare",
    "library": "shakespeare", "kind": "play",
    "source": { "name": "Folger Digital Texts", "format": "folger-xml", "file": "Mac.xml",
                "edition": "0.9.2.1", "date": "July, 2016", "sha256": "b3ec245a…" },
    "license": "CC BY-NC 3.0"
  },
  "speakers": [["Macbeth_Mac", "MACBETH"], ["WITCHES.1_Mac", "FIRST WITCH"], ["?", ""]],
  "tok": {
    "k": "wswspw…",          // kind per token: w word, p punctuation, s space (always " ")
    "id": [66730, 20, 20, …], // numeric part of the Folger id, delta-encoded (mostly 10)
    "t": ["If", "it", …]      // text of w and p tokens only; spaces are implied by "s"
  },
  "sections": [["1.7", 1, 7, 17850, 19420]],                // label, act, scene, from, to
  "lines":    [["1.7.1", 457, "v", 17860, 17879, 0, 0, 0]], // n, ftln, v|s|p, from, to, prev, next, continues
  "speeches": [[0, 17858, 18950]],                          // speaker index, from, to
  "stage":    [["SD 1.7.0", "entrance", 17800, 17830, 0]],  // n, type, from, to, inline 0|1
  "units":    [[17860, 17879]],                             // drill units, see below
  "marks":    [["texta", 1200, 1290]],                      // texta | textb | emend | gap
  "markLabels": { "texta": "text from the Folio not found in the Second Quarto" }  // from the file's <interp>
}
```

**Rebuilding the exact text.** A line's text is the concatenation of its tokens from `from` to `to`, with each `s` token as one space. Lines are joined by line breaks. This reproduces the source exactly. Folger 1.7.1 rebuilds as `If it were done when ’tis done, then ’twere well`, curly apostrophes included. The prototype checked this for all seven lines of 1.7.

**Drill units** are computed at build time and stored, so they never shift between app versions. Verse and short lines give one unit per line. A shared line is already two lines in Folger, so each speaker's share is its own unit. Prose gives one unit per sentence within a speech, split after `.`, `?`, or `!` followed by a space. Stage direction tokens are never inside a unit.

**Room for phase 2.** Lemmas and scansion go in sidecar files keyed by word id: `macbeth.lemma.json` (built from TEI Simple) and `macbeth.scansion.json` (syllable count and stresses per word). The phase 1 file and its shape don't change, and a reader who never opens the gloss never downloads it.

**How ids stay stable.** The ids are Folger's own. The Folger files show their policy: they never renumber.
- A token added in a revision gets an id in between, ending in 5 (`c0004205`, `p0031205`; 18 in Macbeth).
- A deleted token keeps its id with empty text, and an `app` records the old reading (8 in Hamlet, such as an "aside" taken out of a stage direction).

Rebuilding from the same file gives identical ids, because the converter only reads them. Empty tokens are dropped from the output; their ids are never reused. If Folger publishes a new edition, saved records carry the edition and hash they were made against. On a mismatch, the app checks that each saved range's first and last word still read the same, and flags any that don't.

**Size.** I prototyped this shape in a throwaway script (not app code) against the real files:

| Play | Tokens | Words | Lines | Speeches | JSON | gzip |
| --- | --- | --- | --- | --- | --- | --- |
| Macbeth | 35,356 | 17,291 | 2,456 | 649 | 365 KB | 76 KB |
| Hamlet | 63,346 | 30,731 | 4,175 | 1,138 | 647 KB | 130 KB |

Measured after milestone 2, with drill units and marks: Macbeth 429 KB (98 KB gzipped), King Lear 661 KB (149 KB), Hamlet 752 KB (**166 KB gzipped**), above the estimate of 140 KB. Still fine for loading when a play opens and caching it.

**Converter test baselines**, corrected in milestone 2 (see section 5): the 2,456 lines first reported for Macbeth counted three alternate lineations twice.

| Play | Acts | Scenes | Speeches | Lines | Words |
| --- | --- | --- | --- | --- | --- |
| Macbeth | 5 | 28 | 649 | 2,453 | 17,291 |
| Hamlet | 5 | 20 | 1,138 | 4,167 | 30,724 |
| King Lear | 5 | 26 | 1,064 | 3,645 | 26,403 |
| As You Like It | 5 | 23 (with the Epilogue) | 815 | 2,862 | 22,276 |
| Richard II | 5 | 19 | 555 | 2,862 | 22,683 |
| Richard III | 5 | 25 | 1,078 | 3,765 | 29,619 |

The tests take these from the XML by pattern matching, not through the converter's parser.

### The same shape beyond Shakespeare

You asked for Donne, Milton, and pasted texts. The shape doesn't assume a play or the Folger:

- **A poem collection** (Donne's *Songs and Sonnets*, Milton's shorter poems) is a work per poem or one work per collection. Sections are poems or stanzas, there is one speaker (the sole voice), every line is verse, and units are lines.
- ***Paradise Lost*** is one work with twelve sections (the books) and line numbers like `9.1`. That matches how it is cited.
- **Pasted or uploaded texts** (a Shepard monologue, for example) get the same shape, built in the browser at import. They have one speaker, lines from the file's line breaks, and sentence units for unbroken prose. Ids are minted once at import and stored only in IndexedDB and backups.
- **Sources without ids**, which covers every public-domain edition of Donne and Milton: the converter mints ids once, in steps of 10 like Folger's, and commits a small id map beside the source. A rebuild reuses the map, so ids never move. That id map is the only extra piece those libraries need.

## 4. Open risks and contradictions

1. **Shared verse lines have two numbers. Decided: follow Folger.** `DESIGN.md` says "A shared verse line is one line and two speeches. It keeps one number." Folger numbers each share separately ("Where the place?" is 1.1.6, "Upon the heath." is 1.1.7) and links them with `prev`/`next`. Macbeth has 601 lines that are part of a shared line. My recommendation is to **follow Folger's numbering**, so that a citation in Utenat matches the Folger edition and site, and to keep the stepped layout through the links. Then `DESIGN.md` changes to "each share is its own numbered line, linked to the others", and `UI.md`'s note that later shares carry no number changes to "each share shows its own number". Drill units are unaffected.
2. **No headwords in the recommended format.** Folger XML has no lemmas. TEI Simple has MorphAdorner's modernized lemmas, which are not Schmidt's headwords. The phase 2 headword match was already unconfirmed and is now a little harder. Phase 1 is unaffected.
3. **One speech has no speaker.** Hamlet 4.5.176 is an `<sp>` with no `who`: an inline "A noise within" and a short line. The converter needs an "unattributed" speaker, shown as `?` above.
4. **Sentence splitting for prose is a heuristic.** Folger doesn't mark sentences, and `?` and `!` sometimes fall mid-sentence in Shakespeare. Units can't be edited in phase 1. The splitter will be tested on Hamlet's prose (1,172 lines), and the odd cases listed.
5. **The mockup sample text isn't Folger's.** `design/ref.js` differs from Folger in Macbeth 1.7.3 (the mockup adds a comma after "consequence"), 1.7.4 (Folger has a comma after "success", the mockup a semicolon), and 1.7.7 (Folger's line continues "But in these cases"). This doesn't affect the look, but `ref.js` should be corrected so the mockups show the real text.
6. **The labels for Folio-only and Quarto-only text differ by play.** In Hamlet, `texta` means Folio-only against the Second Quarto. King Lear will name its own witnesses. The converter must read the labels from each file's `<interp>`, not hard-code them. Lear is not yet downloaded.
7. **Version stamps disagree** between the download page, the header, and the zip; see above. Record the edition and the hash.
8. **Not yet checked:** Hamlet and King Lear in the repository, which happens at milestone 2 as the kickoff orders; and whether TEI Simple's slightly different punctuation and stage-direction counts (3,523 against 3,465; 251 against 216) hide any text differences. They don't matter for phase 1.

## Waiting on you

1. **Approve the schema**, the id scheme, and the choice of Folger XML.
2. **Decide on shared-line numbering** (risk 1).
3. **Commit:** the repository has no commits yet. Should I commit the starter package first and then `sources/folger/`, or will you do the first commit yourself?

## 5. Found while building the converter (milestone 2)

The converter (`scripts/convert-folger.ts`) reads all six plays in the library: Macbeth, Hamlet, King Lear, As You Like It, Richard II, and Richard III. These features of the Folger files shaped it; each has a test in `scripts/convert-folger.test.ts`.

- **Two lineations of some passages.** A few line markers carry `edRef`: `#lemma` is Folger's current text; `#prt2009 #print #adobe` and similar are an older edition's lineation of the same words. Only lines with no `edRef`, or one that includes `#lemma`, count. King Lear has 285 such passages, so ignoring this would show 286 lines twice.
- **Turned-under rows.** A verse line too long for the printed page carries its end onto a row of its own ("Come, let me clutch / thee.", Macbeth 2.1.45–46). Folger numbers the row and marks it `rend="turnunder"`, linked back with `prev`, the same attribute it uses for shared lines. The schema has an eighth line field, `continues`, for this. `prev` and `next` mean only shares spoken by different characters, and the row and the line it finishes are drilled as one unit. **This is an addition to the approved schema.**
- **No space at a printed line break.** Folger stores no space token where a line breaks; the break separates the words. Reading prose as running text across a break needs a space there ("were / porter" → "were porter"). `core/text.ts` adds one when given the line starts. The data itself is unchanged.
- **Editorial blanks.** Hamlet 3.4.190 ("And either ⟨ ⟩ the devil") and 4.1.41 contain a word that is only `<gap/>`. It is kept as an empty word with its Folger id, plus a `gap` mark, so the reader can show the blank and the drills can skip it. **The `gap` mark is also an addition.**
- **Lines inside a stage direction.** Hamlet's dumb show (3.2.145 onward) is numbered line by line inside a `<stage type="dumbshow">`. The lines are kept, shown, and numbered, and never drilled.
- **Line token lists are not always complete.** Each line marker lists its tokens, but a few tokens Folger added in revisions are missing from those lists; Macbeth 2.1.69 leaves out "and" in "Thou sure and firm-set earth". The converter takes a line's range by document position, and each such token's own `n` attribute confirms the line.
- **Ids are not always in reading order.** Folger numbered a few spaces out of sequence (Macbeth 2.3.2: `porter` is `w0106560`, and the space after it is `c0106550`). The delta encoding allows negative steps.
- **One-way shared-line links.** Four links appear on one side only: Macbeth 4.1.163, Hamlet 1.5.175 and 2.1.27, and King Lear 1.4.240. They don't agree on what they mean (Lear's two rows are one speaker's), so a link is kept only where both ends agree. This affects the stepped layout and nothing else.
- **A mislabeled scene.** King Lear 4.4 is encoded as `<div2 type="act">`. Every `div2` inside an act is read as a scene.
- **Labels differ by play.** `texta` means Folio text missing from the Second Quarto in Hamlet, and First Quarto text missing from the Folio in King Lear. Each play's labels are copied from its own file into `markLabels`.
- **Markup inside words.** "heaven-kissing" and Hamlet's "as"es hold `<seg>` and `<hi>` inside the word. The text is read through it.
- **Headings in the text** (As You Like It, Richard III). "Song." and "His oration to his soldiers." are `<label>` elements: printed, never spoken. They go in the stage list with type `label`, so they are shown and never drilled.
- **Prologues and epilogues.** As You Like It's Epilogue is a `div2` numbered "EPI". Its section is labeled "Epilogue", with scene number 0.
- **Current readings inside `<app>`** (Richard III 4.4.27). An `<app>` can hold the current text in a `<rdg wit="#lemma …">` beside an older edition's reading (`#print #adobe`). Only the `#lemma` reading is read; Folger's other readings are left out.
- **Words with no line number.** A Latin word in `<foreign>` ("videlicet", As You Like It 4.1.102) carries no `n` attribute but is spoken text, and is kept.
- **No conversion date in the output.** The schema draft had a `converted` date. It is left out so the same source always produces the same bytes; the source hash identifies the build. The output's `source.date` is the date the source declares.


## 6. Donne and Milton (milestone 9)

Both come from Project Gutenberg plain-text transcriptions, kept unchanged in `sources/gutenberg/` with Gutenberg's license text. Converted by `scripts/convert-poems.ts` (rules in `scripts/poems.ts`, tests in `scripts/poems.test.ts`); what to take from each is in `utenat.config.ts` (`libraries.donne`, `libraries.milton`).

### Choosing the editions

- **Milton.** Gutenberg #26 is *Paradise Lost* in the 1674 twelve-book text, in modern spelling. Every book has the standard line count except Book III, which has one line too many (below). The alternatives were worse: #20 is the 1667 ten-book first edition (not the text people learn); Beeching's *Poetical Works* (#1745) in Gutenberg's copy does not include *Paradise Lost*; and Wikisource's "Paradise Lost (1674)" is the same transcription as #26, with the same extra line in Book III, plus three lines missing from Book IV and one extra in Book IX.
- **Donne.** Gutenberg #48688 is volume 1 (the text) of Grierson's Oxford edition, 1912, in its original spelling. Grierson's is the standard scholarly text of its century and long out of copyright. The spelling is kept ("Goe, and catche a falling starre"); Say it reads it as printed, and the respelling table can be extended where a voice stumbles.

### How the files are read

- **Paradise Lost:** the book headings ("Book I" … "Book XII", flush left; the table of contents lists them indented) divide the text. An indented line begins a verse paragraph and is kept indented. The transcriber's note at the end is left out.
- **Grierson:** a poem is its flush-left heading (italics marked with underscores, e.g. `_The Flea._`), any flush-left subtitle lines, then its lines, indented, until Grierson's notes (indented, in square brackets) or the next flush-left heading. Repeated headings ("Song.", the Holy Sonnets' numerals) are found after an anchor line. Line numbers in the right margin are dropped, and checked against the count. Underscores are dropped. Indentation is kept in steps of two spaces from the poem's own margin, and blank lines become stanza breaks.
- Nothing else is changed. A line containing anything that looks like editorial markup (`[ ] { } ^ * < > |`) fails the conversion.

### Findings

- **Book III, a repeated line.** Between "So were I equall’d with them in renown," and "Blind Thamyris, and blind Maeonides," the transcription has "Thy sovran command, that Man should find grace;", a line that belongs about 110 lines later. It is removed, by an entry in `utenat.config.ts` that names the book, line, and exact text; the conversion fails if that text is not there. Every book then has its standard count (798, 1055, 742, 1015, 907, 912, 640, 653, 1189, 1104, 901, 649: 10,565), which the conversion also checks.
- **A margin number off by one.** Grierson's margin prints 35 against the last line of "A Valediction: forbidding mourning", which has nine four-line stanzas: 36 lines. The count is used; the converter reports the disagreement on every run, and a test expects exactly this one.
- **The download can arrive truncated.** The first fetch of #48688 stopped at 262 KB of 1 MB, ending mid-word in the Elegies. The converter requires Gutenberg's start and end markers, so a cut-off file fails instead of quietly missing the Holy Sonnets.

### The Arguments

The Gutenberg *Paradise Lost* has no Arguments, the prose summaries printed before each book since 1668. They come from an 1890 reprint transcribed on Wikisource ("Paradise Lost (1890)"), kept as fetched in `sources/wikisource/paradise-lost-1890-arguments.txt` with each page's revision id. Its verse is not used (its Book II opens "High a throne", for "High on a throne"), and its Arguments have six misreadings, each corrected by an entry in `utenat.config.ts` that names the exact text replaced: "less" for *lest* (IV), "a midst" for *a mist* and "unto" for *into* (IX), "know" for *known* and "fortels" for *foretells* (X), "decrees" for *degrees* (XII). An Argument is shown before the book's first line as text that is never spoken, prompted, or counted, like a stage direction.

### Ids

These sources carry no word ids, so the converter mints them once, in steps of 10, and commits them in an id map, `sources/ids/<library>-<work>.json` (see the README there). A rebuild matches each line by its text, in order, and reuses its ids; only a new or changed line gets new ones, from above every id ever handed out. So a correction to one line moves no other line's ids, and saved passages keep pointing at the same words. A test fails if a committed map is out of date.

## 7. Blake

- ***Songs of Innocence and of Experience***, all 45 poems, from **Copy Z** (1826): the copy Blake printed and coloured for Henry Crabb Robinson, now in the Library of Congress, as transcribed on Wikisource. This is Blake's own text, spelling, and punctuation ("Tyger Tyger, burning bright", "I wander thro' each charter'd street"). The two Gutenberg editions were rejected for that reason: #1934 (Astolat Press, 1901) prints "The Tiger" and "chartered", and #574 (no edition named) prints "I wandered through each chartered street", a known corruption.
  - The source of every transcribed page is kept, with its revision id, in `sources/wikisource/blake-songs-copy-z.json`. The converter joins the pages in order and splits them at each plate's heading, so it does not depend on how Wikisource's page sections are cut.
  - `{{em}}` marks an indented line (The Lamb's refrain); `{{em|2}}` two steps; the italic address that opens *A Little Girl Lost* is a block indented two steps. A page that ends mid-stanza ends its last line with `<br>`, so the stanza is kept whole across the page (tested on The Ecchoing Green and Spring). The long s is printed as s.
  - Left out: the inscription engraved in the picture on the *To Tirzah* plate, "It is Raised a Spiritual Body". It is part of the design, not the poem; the converter reports it on every run. Any other markup left in a line fails the conversion.
  - Every poem has its standard length (The Tyger 24, London 16, The Little Girl Lost and Found 52 each).
- ***Auguries of Innocence***, 132 lines, from Blake's fair copy, the **Pickering Manuscript** (c. 1801–1803), as transcribed on Wikisource: Blake's almost unpunctuated text, not the rearranged versions printed after his death.
- **"And did those feet in ancient time"**, from the Preface to *Milton: a Poem* (1804), as printed by Maclagan and Russell (1907) and transcribed on Wikisource. That edition prints the hymn without stanza breaks, and so does Utenat; its margin line numbers are removed.

## 8. Schmidt's Lexicon (phase 2)

- **Text:** Alexander Schmidt, *Shakespeare Lexicon* (Berlin: Reimer, 1902), Perseus:text:1999.03.0079. The printed book is in the public domain in the United States.
- **License of the digital edition: not stated on its own pages.** Published under CC BY-SA 3.0 US, following Perseus's downloads page, at the decision of the maker of Utenat, without waiting for Perseus's answer. The evidence for and against is in `libraries/lexicon/LICENSE.md`. `lexiconOff` takes it off the site.
- **Fetch:** bulk downloads fail (the collection archive is missing; the full-text download stops early), so `scripts/fetch-schmidt.ts` fetches entry by entry, one request every 1.5 seconds. Perseus's robots.txt does not exclude these pages. 20,099 entry names were found. All were fetched and converted, none refused (`scripts/lexicon.ts`).
- **Flaws in Perseus's text.** In about 2,000 entries it repeats the citation before where the print has a new line number (4,575 places), and 60 characters are unreadable. Both are shown as "[?]". Other citations may be wrong.
- **Headwords.** 99.3% of the words of the 42 works find an entry. The rest are mostly names and foreign words. A word's form is matched by rule (`core/lexicon.ts`), so an entry for another word can be offered too.

## 9. All of Shakespeare (phase 4)

Folger's complete XML download, 28 November 2026: 42 works (38 plays, the sonnets, *Venus and Adonis*, *Lucrece*, *The Phoenix and Turtle*). Each file states CC BY-NC 3.0. The six files already here are byte-identical to the ones in it. Only the XML is kept. Checked in `scripts/convert-folger.test.ts` and `scripts/convert-folger-poems.test.ts` against the source by pattern matching.

- **Section addresses.** A prologue, epilogue, or induction of its own: `prologue`, `epilogue`, `induction`. An induction in scenes: `induction.1`. A chorus: its act, `2.chorus`. Nothing already published moved.
- **A comma tagged as a space** (*The Two Noble Kinsmen*, `c0441040`) is read as the comma it is, with the id `p0441040`, which Folger does not use. One token in one file; the test names it.
- **Left out:** the publisher's preface to the 1609 *Troilus and Cressida* (not the play's), FINIS and the printed name after the poems, and the editors' note before the two *Passionate Pilgrim* sonnets.
- **Poems.** One section per sonnet (`18`), the two 1599 versions as `138-pilgrim` and `144-pilgrim`. The dedications and *Lucrece*'s Argument are prose sections. "Threnos" heads a section of its own. Sonnet 99 has fifteen lines and 126 twelve, as printed.

## 10. King James Version

eBible.org's `eng-kjv` in USFM, the standardized text of 1769, public domain, 28 November 2026 (`sources/ebible/`). 66 books, 1,189 chapters, 31,102 verses; the conversion checks each book's counts and fails on any marker it does not know. Approved by Chris the same day, with a notice about the United Kingdom.

- **Shape.** One work per book, one section per chapter, one line and one drill unit per verse (kind `v`, so each verse stands alone; no stress marks are made). Word ids are minted once and committed in `sources/ids/`.
- **Kept as headings, never drilled:** psalm titles, Psalm 119's Hebrew letters, and the closing notes of the epistles.
- **Added words.** Words the translators supplied carry a new mark, `added`, and are italic in the reader.
- **Paragraph signs** become paragraph breaks. Left out: Strong's numbers, marginal notes, the marking of Jesus's words, the Apocrypha, and front matter.

## 11. Whitman and The Waste Land

- **Whitman:** seventeen poems of *Leaves of Grass*, Project Gutenberg eBook #1322. Sixteen of them were compared with Wikisource's transcription of the 1882 edition (*Cavalry Crossing a Ford* could not be). The Gutenberg text drops or misreads words in 25 places, splits two lines, and has two lines of *Song of Myself* that edition lacks; each is corrected in `utenat.config.ts` (`fixes`), which fails if a correction does not match. Where Wikisource is plainly the misreading, or the reading is arguable, Gutenberg's is kept. A line the transcription wraps is one line again, `--` is a dash, and section numbers are headings, shown and never drilled.
- ***The Waste Land*** (1922): Project Gutenberg eBook #1321, compared line for line with Wikisource's transcription of the 1922 edition: the same lines, with about twenty small differences of spelling, punctuation, and capitals. Gutenberg's readings are kept; the two variant readings its editor lists after the poem are not part of it. The epigraph and dedication are shown, never drilled. Italics and spacing within a line are not kept; Eliot's notes are left out.
- **Its line numbers** are a true count, 1 to 434. The edition's printed numbers agree to 350 and are one lower from 360 to the end.
- **Rights.** Public domain in the United States; under copyright through 2035 in countries of life plus seventy years. Added with a notice and an off switch (`librariesOff`) at Chris's decision, 28 November 2026. The switch does not take the text out of the public repository.
- Neither has stress marks or meter: the verse is mostly free.

## 12. Notes on Shakespeare: the Yale Shakespeare

Approved by Chris, 28 November 2026. Candidates and evidence: `NOTES-SOURCES.md`. The 23 volumes fully proofread on Wikisource, fetched page by page (`scripts/fetch-yale.ts`); the pages are not kept in the repository, each revision is recorded in the fetched file. Converted by `scripts/yale.ts`.

- **How a gloss is placed.** The volume's words are lined up with Folger's (`core/align.ts`). A gloss is kept only if its own words are found there in order, or in exactly one place between the matched words around it, **and** its footnote agrees about the act, scene, and roughly the line. Anything else is left out. Tests shift the footnotes, and swap the play, and check that the glosses are then refused.
- **Not used:** introductions, appendices, notes on stage directions and speakers, and any note whose markup the converter does not know.
- **Rights:** `libraries/shakespeare-notes/LICENSE.md`. Switched off by play, or all at once, with `scholarlyNotesOff`.
- **Shown** when reading, and only when turned on; hidden in the drills.
