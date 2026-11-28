import utenat from '~~/utenat.config'
import { getSetting, setSetting } from '~/storage/repo'

type Range = { min: number, max: number, default: number, step: number }
const clamp = (v: number, r: Range) => Math.round(Math.min(r.max, Math.max(r.min, v)) * 100) / 100

const textScale = ref<number>(utenat.reader.textScale.default)
const lineSpacing = ref<number>(utenat.reader.lineSpacing.default)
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
    getSetting(db, 'textScale', textScale.value).then((v) => { if (!touched.textScale) textScale.value = v })
    getSetting(db, 'lineSpacing', lineSpacing.value).then((v) => { if (!touched.lineSpacing) lineSpacing.value = v })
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
  }
}
