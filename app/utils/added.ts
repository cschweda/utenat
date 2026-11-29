import type { Added } from '~/storage/backup'

// What adding a backup would do, or did, in words: from a file, or from a linked device.
const count = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`

function effects(a: Added): string[] {
  const out: string[] = []
  const say = (n: number, text: string) => n && out.push(text)
  say(a.texts, count(a.texts, 'new text'))
  say(a.passages, count(a.passages, 'new passage'))
  say(a.notes, count(a.notes, 'new note'))
  say(a.recordings, count(a.recordings, 'new recording'))
  say(a.questions, count(a.questions, 'new saved question'))
  say(a.results, count(a.results, 'drill result'))
  say(a.beats, count(a.beats, 'new beat'))
  say(a.marks, `your stress marks for ${count(a.marks, 'line')}`)
  say(a.progress, `progress on ${count(a.progress, 'line')} new here`)
  say(a.settings, count(a.settings, 'setting'))
  say(a.newer.progress, `progress brought up to date on ${count(a.newer.progress, 'line')}`)
  say(a.newer.notes, `newer text for ${count(a.newer.notes, 'note')}, in place of what is here`)
  say(a.newer.marks, `newer stress marks for ${count(a.newer.marks, 'line')}, in place of those here`)
  say(a.newer.recordings, `newer recordings of ${count(a.newer.recordings, 'line')}, in place of those here`)
  return out
}

const left = (a: Added, there = 'in the file') => `${a.differ ? ` ${count(a.differ, 'text')} of yours ${a.differ === 1 ? 'is' : 'are'} different here and ${there}: the one here stays.` : ''}${a.skipped ? ` ${count(a.skipped, 'item')} left out: damaged, or about words that are not in your copy of the text.` : ''}`

export const addedWords = { count, effects, left }
