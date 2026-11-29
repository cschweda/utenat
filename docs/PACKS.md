# Packs, cast recordings, and table reads (phase 7): design

**Status: approved by Chris on 29 November 2026, all eight decisions. Being built in the order below.**

## Why this needs a design first

Until now every file Utenat reads was made by the person opening it. A pack is made by someone else. That changes three things:

1. **The format is a promise.** Once packs are in people's mail and shared drives, they must open for years. A mistake in the format cannot be recalled.
2. **The contents are not trusted.** A pack must not be able to change or remove anything the person already has, reach the network, or freeze the page.
3. **It carries other people's work and voices.** A copyrighted script, or a recording of a castmate, leaves the device inside it.

## What people do

- **A director** marks cuts and writes notes in a play or a script, and saves a **cast pack**.
- **An actor** opens it, takes a part, and learns and rehearses with the cuts made. Their progress stays on their device.
- **An actor records their own lines** and saves a **lines file** for the director.
- **The director adds the lines files** and saves the pack again. Everyone now rehearses against their castmates.
- **Or the company records one read-through**, and somebody taps along to mark where each line begins.

Utenat never sends any of it. People pass the files themselves.

## What is in a pack

| In it | Not in it, ever |
| --- | --- |
| For a bundled work: its name, edition, and source hash, not its text | Progress, results, review dates |
| For a script of your own: the text as typed, how it is read, and its word ids | Your own notes and saved questions |
| Cuts, as ranges of word ids | Passages and beats, unless the director ticks them |
| The director's notes, each on its words | Settings, API keys, permissions |
| Recordings of lines, and marked table reads, if ticked | Any other text of yours |

The export screen lists exactly this before saving, with the size, and says in one sentence that sharing a script you do not own the rights to is your responsibility. For a recording it says that a file once given cannot be taken back, and to ask the people in it first.

## The file

A `.utenatpack`: an uncompressed zip. Backups stay `.utenat`, so the two are never confused; each screen names the other if given the wrong one.

```
pack.json
audio/0001.m4a
audio/0002.m4a
```

```jsonc
{
  "app": "utenat",
  "kind": "cast",                  // or "lines", an actor's file for the director
  "format": 1,
  "pack": "k3m9…",                 // random; the same through every revision
  "revision": 4,
  "title": "Spring production",
  "made": "2026-12-01T18:00:00Z",
  "work": { "id": "shakespeare/macbeth", "sourceVersion": "b3ec…" },
  "text": null,                    // for a script: { title, author, raw, script, ids }
  "cuts": [{ "from": "w0066730", "to": "w0067010" }],
  "notes": [{ "id": "…", "from": "w…", "to": "w…", "text": "…" }],
  "clips": [{ "from": "w…", "to": "w…", "by": "Ana", "audio": "0001", "ms": 3140 }],
  "reads": [{ "audio": "0002", "section": "1.7", "marks": [{ "w": "w0066730", "ms": 0 }] }]
}
```

- **Everything is tied to word ids**, as saved passages are, so it survives a rebuild of the texts.
- **The text of a bundled work is not copied.** Its pack is small, and the Folger text's terms are untouched.
- **A newer format is refused in words.** A field the app does not know is ignored, so fields can be added without breaking older copies.
- **Uncompressed only.** Audio does not compress, and this rules out zip bombs. A pack that another program has recompressed is refused, with a message saying so.

## Opening a pack

Opening shows what it holds and who made it, then **Add this pack**. It becomes an entry of its own under **Packs** in the library; it never merges into, or overwrites, anything else.

- **A new revision** replaces the old one in place. Words that stay keep the actor's progress, by the same code that edits a text (`core/edit.ts`), with the same warning before anything would be lost. An older revision asks first.
- **A pack's text cannot be edited.** **Make my own copy** puts it in My texts.
- **Deleting a pack** says what goes with it, and leaves your own texts alone.
- **A bundled work that has changed** since the pack was made still opens; cuts and notes whose words are gone are listed, not guessed at.

**Cuts** disappear from the reader, drills, Say it, and Rehearse, with a thin rule where they were; **Show cuts** brings them back, struck through and never drilled. Cuts belong to the pack: the play itself, and passages made from it elsewhere, are unaffected. A line cut in part is drilled by what is left.

## Recording lines, and adding them

Record already takes a line at a time. An actor presses **Save my lines for the director**: a file of `kind: "lines"` with only their part's clips and the name they type.

The director adds lines files to the pack. Where two people recorded the same line, both are kept and the director chooses. In Rehearse a castmate's clip is played in place of a device voice, with the line always shown as text.

## Table reads

1. Record in the app, or choose an audio file.
2. It plays with the script alongside. **Space or a tap at the start of each line** stores the time.
3. A review pass plays each line from its mark; **earlier** and **later** nudge it by a tenth of a second. A line can be marked missing.
4. Rehearse plays from one mark to the next. The file is never cut up or encoded again, so nothing is lost.

One recording covers one scene, so that a slip costs a scene and not an evening. Marking by the line is the only way offered: nothing is recognized, and no sound leaves the device. As everywhere, a keyboard alone is enough, and the recording can be slowed or stopped while marking (WCAG 2.2, no forced timing).

## Sizes, measured

Measured on 29 November 2026, at 150 words a minute, every line of the play. Chrome's recorder was measured with a test tone; speech may differ, and phones must be measured before the settings are fixed.

| | Length | Recorded as now (14.5 kB/s) | Asked for 32 kb/s (3.9 kB/s) |
| --- | --- | --- | --- |
| *Macbeth* | 110 min | 96 MB | 26 MB |
| *Hamlet* | 198 min | 172 MB | 46 MB |

- **Utenat records speech at four times the size it needs to.** Asking for 32 kb/s is a small change, worth making before packs.
- **Most mail stops at about 25 MB**, so a pack can be saved for chosen scenes only, and shows its size first.
- **What plays everywhere.** AAC (`.m4a`) plays in every current browser; WebM does not play on older iPhones. Where a browser can record AAC it should; a pack holding anything else says which devices may not play it. This must be tried on real phones.

## Storage

Database version 5, adding two tables and changing none: `packs` (what the pack says, without its audio) and `packAudio` (`id`, `packId`). Passages, reviews, and notes made in a pack use the ordinary tables, under the work id `pack/<id>`.

**Backups (format 6)** hold packs but leave their audio out unless **Include cast recordings** is ticked: a backup is one JSON file held in memory, and 46 MB of audio becomes 62 MB of text in it. Without the audio, the pack says to open its file again. Your own recordings are always in a backup, as now.

## Trust

The rules, each to have a test that tries to break it:

1. **Nothing in a pack can touch anything outside it.** Its ids are kept under `pack/<id>`; no table is cleared; all of it is written in one transaction or none is.
2. **It can give no permission.** A pack's text counts as your own text: online voices and AI need the same second opt-in. Directors' notes are never sent to an AI.
3. **Text is text.** No HTML, links, styles, or images. Every string is checked for type and length.
4. **No path is used.** Audio is found by its number in `pack.json`; a name in the zip is never a place to write.
5. **Limits before reading:** the number of entries, the size of each, the total, and the sizes the zip claims against what is there. The checksum must match.
6. **Audio is what it says.** The first bytes must be those of an allowed type; it is only ever given to an audio element, from a `blob:` address, under the existing content security policy.
7. **Nothing can stall the page:** every reader linear, and timed on the worst input at the largest size allowed. (The freeze found on 29 November is why this is a rule.)
8. **No address in a pack is ever requested.** There is nowhere in the format to put one.

A red and blue team review follows, as for Modern meaning, before packs are switched on. `packsOff` in `utenat.config.ts` turns off the screens for opening and making them.

## Rights

- **Folger (CC BY-NC 3.0):** a pack for a bundled play holds no Folger text, so nothing new is licensed. Cuts are a list of places.
- **Scripts in copyright:** Utenat holds and sends nothing; the person who makes the pack is told, once, that it is theirs to answer for.
- **Voices:** a recording is of a person. The screen says to ask. There is no way to recall a file.

## Scripts in scenes

`DESIGN.md` says that a Fountain file's scene headings become sections. **As built in phase 6 they did not;** since 7.0 they do, in scripts too. It matters here, since cuts, table reads, and packs all go by the scene. A script already added gets its scenes when it is next saved with Edit, and its word ids do not change.

## Order of work

Each is shipped, tested, and usable before the next.

| | | Changes storage |
| --- | --- | --- |
| 7.0 | Scenes in scripts and Fountain files; recordings at a quarter of the size | No |
| 7.1 | Packs without sound: cuts, notes, making, opening, revisions; the security review | Yes, version 5 |
| 7.2 | Cast recordings: lines files, and adding them | No |
| 7.3 | Table reads | No |
| 7.4 | Final Draft (`.fdx`) import, refusing any file that declares a DOCTYPE | No |

**Recommended against, for now:**

- **Public-domain cast recordings.** They follow other editions, so their words differ from the Folger text, line by line. Marking one play takes an evening, and the result plays the wrong words.
- **Silence detection.** A pause in a speech sounds like its end, in verse above all. The timed run and one key cover it. Worth trying only once somebody has asked.
- **The Drafter handoff.** It cannot be designed until what Drafter exports is known. If it writes Fountain, it works today.

## Decisions asked for

1. **The file:** an uncompressed zip, `.utenatpack`.
2. **Packs are separate and read-only**, under Packs, with Make my own copy.
3. **Bundled texts are named, not copied.**
4. **Directors' notes travel; your own never do.**
5. **Database version 5**, two tables, none changed.
6. **Backups leave cast audio out** unless ticked.
7. **Record at about 32 kb/s**, AAC where the browser can, from 7.0. Recordings already made stay as they are.
8. **The order above, and the three things left out.**
