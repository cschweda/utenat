import { plainText, textFileName, unique, zip } from '../../core/export.ts'
import { allTexts, getText } from '~/storage/repo'

/** Your own texts saved as files on this device: one as .txt, or all in a .zip. */
export function useTextExport() {
  /** What happened, in words, for a status line. */
  const said = ref('')
  const failed = ref(false)
  async function attempt(work: () => Promise<string>) {
    said.value = ''
    failed.value = false
    try {
      said.value = await work()
    }
    catch (e) {
      failed.value = true
      said.value = 'The file could not be made. Nothing was changed.'
      debugLog('error', 'Saving texts as files failed', { error: String(e) })
    }
  }
  const one = (id: string) => attempt(async () => {
    const t = await getText(useDb(), id)
    if (!t) throw new Error('No such text')
    const name = textFileName(t.title, t.author, t.script?.fountain ? 'fountain' : 'txt')
    downloadFile(name, t.raw ?? plainText(t.file), 'text/plain;charset=utf-8')
    return `Saved ${name}.`
  })
  const all = () => attempt(async () => {
    const texts = await allTexts(useDb())
    if (!texts.length) return 'You have no texts of your own yet.'
    const names = unique(texts.map(t => textFileName(t.title, t.author, t.script?.fountain ? 'fountain' : 'txt')))
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const name = `utenat-texts-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.zip`
    downloadFile(name, zip(texts.map((t, i) => ({ name: names[i]!, text: t.raw ?? plainText(t.file) })), now), 'application/zip')
    return `Saved ${name}: ${texts.length} ${texts.length === 1 ? 'text' : 'texts'}.`
  })
  return { one, all, said: readonly(said), failed: readonly(failed) }
}
