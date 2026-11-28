# Utenat — Roadmap

Later-phase material moved out of `DESIGN.md` so that file stays about what is being built. Phase numbers refer to the Phases section of `DESIGN.md`. The libraries are phase 8, except Donne and Milton, which come in phase 1, and scene mode is phase 6. None of this is in scope for phases 1 or 2.

## Libraries

Public-domain authors ship as bundled libraries with the full reader. Everything else goes in a private library that never leaves the device.

| Order | Library | Contents | Rights |
| --- | --- | --- | --- |
| 1 | Shakespeare | Everything: the plays, the sonnets, the poems | Folger text, CC BY-NC 3.0 |
| 2 | Yeats, early | Poems published through 1930 | US public domain by date |
| 3 | King James Bible | Psalms, Ecclesiastes, and Job first; then the rest | US public domain; Crown rights in the UK |
| 4 | Donne | The poems; text in phase 1 | Clear |
| 5 | Herbert and Marvell | The poems | Clear |
| 6 | Milton | The poems, *Paradise Lost* first; text in phase 1 | Clear |
| 7 | Blake | The poems, *Songs of Innocence and of Experience* first; text only, without the illuminated plates | Clear |
| 8 | Wordsworth | The poems, with the whole *Prelude* in the 1850 text | Clear |
| 9 | Coleridge | The poems | Clear |
| 10 | Keats | The poems, the odes first | Clear |
| 11 | Hopkins | The poems | Clear |
| 12 | Whitman | *Leaves of Grass* | Clear |
| 13 | Dickinson | The poems as printed in the 1890s editions | Clear for those editions only |
| 14 | Lincoln | The Gettysburg Address, the Second Inaugural, other speeches | Clear |
| 15 | Marlowe, Jonson, Webster | The major plays | Old texts clear; Folger's edited texts reported as openly licensed, to confirm |
| 16 | Chaucer | *The Canterbury Tales* first | Clear in older editions |
| 17 | Frost, early | Poems published through 1930 | US public domain by date |
| 18 | Eliot, early | *The Waste Land* and the other poems published through 1930, with Eliot's own notes as a tier | US public domain by date |
| 19 | Pound, early | Poems published through 1930, title by title | US public domain by date |
|  | My texts | Anything the user uploads, pastes, or types: Shepard, Mamet, *Four Quartets*, later Yeats and Frost, a speech | Private; never shipped |

Shakespeare comes first, with Donne and Milton as text in phase 1. Of the rest, Yeats and the King James Bible are fixed as the next two. The order after that is a placeholder to rearrange. Every bundled library gets word glosses where the language needs them, stored paraphrase, and explain selection.

Notes on each:

- **Shakespeare.** The Folger Shakespeare files are converted once, at build time, into one data file per work. Speakers, line numbers, and verse or prose come from the Folger encoding.
- **Donne and Milton.** Both are long out of copyright and both reward glossing, so the reader applies unchanged. Each needs a clean public-domain edition chosen and converted, which is milestone 9 of phase 1. Glosses and paraphrase for them follow in phase 8.
- **Shepard.** Long prose monologues. Beats follow the order of thoughts, which is the hard part to hold.
- **Mamet.** Fast dialogue. The dashes, ellipses, repetitions, and half-finished lines are the rhythm, so the drills hold the user to them and cue work matters most.
- **A library is a folder.** Adding an author later means adding texts, glosses, and a license file, with no change to the app.

Libraries with a caveat:

- **By date: Yeats, Frost, Eliot, Pound.** Only what each published through 1930 is bundled. United States works published in 1930 or earlier are in the public domain as of 1 January 2026 ([Duke Center for the Study of the Public Domain](https://web.law.duke.edu/cspd/publicdomainday/2026/)). Later Yeats and Frost, *Four Quartets*, and Pound's later Cantos belong in My texts only.
- **Check each title.** A poem is included only once its first publication date is confirmed.
- **US only.** Frost, Eliot, and Pound are still protected in countries that count from the author's death, and the King James Bible is under Crown rights in the UK. Because the app is served worldwide, these libraries may need to be an optional download with a notice. Yeats's status outside the US needs its own check.
- **Dickinson.** The freely usable texts are the 1890s editions, whose editors changed her punctuation and some wording. The faithful modern texts are in copyright. The library says so on its first screen.
- **King James Bible.** Chapter and verse serve as section and line numbers. It is prose, drilled a verse at a time.
- **Chaucer.** Middle English needs a gloss on most lines, so this is the largest glossing job of any library.
- **Lincoln.** Prose speeches, split into sentences, with beats marked by paragraph.

## Scene mode

In scene mode the user picks a part, the app delivers everyone else's lines, and it stops at theirs. All the practice modes above apply to the user's own lines.

How the app knows the user has finished a line, in order of build effort:

1. **Tap or key.** The default. The user presses once when done.
2. **Timed gap.** The app waits a length of time based on the line's word count and a pace setting.
3. **Silence detection.** The microphone's volume level, not its words, tells the app the user stopped talking. No recognition and no audio leaves the device. Experiments phase.

Cue drills:

- **Cue only.** The app gives just the last few words of the preceding line, then waits. This trains the pickup without sitting through the whole scene.
- **My lines only.** The app skips other parts and runs the user's lines back to back.
- **Full run.** Everything in order at performance pace.

Cast packs:

- A director or stage manager prepares one file: the script, cuts, notes, and any recorded audio.
- Each cast member opens the file and picks their role. Their progress stays on their own device.
- The file travels by email, shared drive, or USB stick. The app never transmits it.

