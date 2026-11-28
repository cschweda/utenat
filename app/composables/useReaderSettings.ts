import utenat from '~~/utenat.config'
import { getSetting, setSetting } from '~/storage/repo'

type Range = { min: number, max: number, default: number, step: number }
const clamp = (v: number, r: Range) => Math.round(Math.min(r.max, Math.max(r.min, v)) * 100) / 100

const textScale = ref<number>(utenat.reader.textScale.default)
const lineSpacing = ref<number>(utenat.reader.lineSpacing.default)
/** Stress marks over verse (approximate): off until turned on. */
const stressMarks = ref(false)
/** The Yale Shakespeare's notes: off until turned on. */
const scholarlyNotes = ref(false)
let loaded = false
// A change made before the stored value arrives wins over it.
const touched = { textScale: false, lineSpacing: false }

/**
 * Text size and line spacing, as multiples of the mockups' values, within the ranges
 * in utenat.config.ts (reader). Kept in this browser's storage.
 */
export function useReaderSettings() {
  if (!loaded && import.meta.client) {
    loaded = true
    const db = useDb()
    // Clamped on load as well: a stored value is only a suggestion (security audit 2026-11-28, R1).
    const ok = (v: unknown, r: Range) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, r) : r.default)
    getSetting(db, 'textScale', textScale.value).then((v) => { if (!touched.textScale) textScale.value = ok(v, utenat.reader.textScale) })
    getSetting(db, 'lineSpacing', lineSpacing.value).then((v) => { if (!touched.lineSpacing) lineSpacing.value = ok(v, utenat.reader.lineSpacing) })
    getSetting(db, 'stressMarks', false).then(v => (stressMarks.value = v === true))
    getSetting(db, 'scholarlyNotes', false).then(v => (scholarlyNotes.value = v === true))
  }
  function step(which: 'textScale' | 'lineSpacing', dir: 1 | -1) {
    const r = utenat.reader[which]
    const target = which === 'textScale' ? textScale : lineSpacing
    touched[which] = true
    target.value = clamp(target.value + dir * r.step, r)
    setSetting(useDb(), which, target.value)
  }
  return {
    textScale: readonly(textScale),
    lineSpacing: readonly(lineSpacing),
    ranges: utenat.reader,
    step,
    scholarlyNotes: readonly(scholarlyNotes),
    setScholarlyNotes(v: boolean) {
      scholarlyNotes.value = v
      setSetting(useDb(), 'scholarlyNotes', v)
    },
    stressMarks: readonly(stressMarks),
    setStressMarks(v: boolean) {
      stressMarks.value = v
      setSetting(useDb(), 'stressMarks', v)
    },
  }
}
