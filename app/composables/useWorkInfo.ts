import { libraries } from '~/libraries'
import utenat from '~~/utenat.config'
import { getText } from '~/storage/repo'

export interface WorkInfo {
  title: string
  author: string
  libraryTitle: string
  /** The credit line a bundled text's license requires; none for your own texts. */
  credit?: string
  license?: string
  licenseUrl?: string
  mine: boolean
  /** What one section is called: "scene", "book", "poem". */
  sectionNoun: string
}

type Library = (typeof utenat.libraries)[keyof typeof utenat.libraries]

/** Title, author, and library for a work's pages: from the config for bundled works, from storage for your own. */
export function useWorkInfo(library: Ref<string>, slug: Ref<string>) {
  const info = ref<WorkInfo>()
  const missing = ref(false)
  watch([library, slug], async ([lib, s]) => {
    info.value = undefined
    missing.value = false
    if (lib === 'mine') {
      const row = import.meta.client ? await getText(useDb(), s) : undefined
      if (!row) {
        missing.value = true
        return
      }
      info.value = { title: row.title, author: row.author, libraryTitle: utenat.mine.title, mine: true, sectionNoun: 'part' }
      return
    }
    const l = (Object.fromEntries(libraries()) as Record<string, Library>)[lib]
    const w = (l?.works as readonly { slug: string, title: string, author: string, kind?: string }[] | undefined)?.find(x => x.slug === s)
    if (!l || !w) {
      missing.value = true
      return
    }
    info.value = { title: w.title, author: w.author, libraryTitle: l.title, credit: l.credit, license: l.license, licenseUrl: l.licenseUrl, mine: false, sectionNoun: w.kind === 'poem' ? 'poem' : l.sectionNoun }
  }, { immediate: true })
  return { info, missing }
}
