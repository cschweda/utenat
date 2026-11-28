import { toStored } from '../../core/ranges.ts'
import type { Work } from '../../core/work.ts'
import { saveConfusion } from '~/storage/repo'

// On unless switched off. In localStorage like the other consents, so restoring a backup
// can never turn it back on; read afresh each time, so another tab's change counts at once.
const OFF = 'utenat-questions-off'

/** Saved questions (utenat.config.ts, confusions). */
export function useConfusions() {
  const on = () => import.meta.client && localStorage.getItem(OFF) !== 'true'
  return {
    on,
    setOn(v: boolean) {
      if (v) localStorage.removeItem(OFF)
      else localStorage.setItem(OFF, 'true')
    },
    /** Keeps an answer, if saving is on and, for your own text, sending it is still allowed. */
    async keep(work: Work, lines: readonly number[], a: { question: string, answer: string, model: string }, mine: boolean): Promise<boolean> {
      if (!on() || !lines.length || (mine && !meaningAllowedForMine())) return false
      const from = work.file.lines[lines[0]!]![3]
      const to = work.file.lines[lines[lines.length - 1]!]![4]
      return saveConfusion(useDb(), toStored(work, from, to), a)
    },
  }
}
