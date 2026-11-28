# Word id maps

One file per converted poem work (`<library>-<work>.json`), written by `pnpm convert` (`scripts/convert-poems.ts`). For every section it lists each line (and any heading or Argument) with the id of its first word; the line's tokens are that id, +10, +20, and so on. A rebuild matches lines by their text and reuses their ids, so saved passages keep pointing at the same words. A new or changed line gets new ids above `next`; ids are never reused.

Commit these files with the work they belong to, and never edit them by hand. `scripts/poems.test.ts` fails if a map is out of date.
