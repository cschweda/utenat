import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { inlineHashes, withScriptPolicy } from './csp-hashes.ts'

const sha = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`
const page = '<html><head><meta charset="utf-8"><script type="importmap">{"a":1}</script></head><body><script>window.x=1</script><script type="application/json">{"d":2}</script><script src="/_nuxt/a.js"></script></body></html>'

describe('the per-page script policy', () => {
  it('hashes each inline script that runs, not data blocks or external scripts', () => {
    expect(inlineHashes(page)).toEqual([sha('{"a":1}'), sha('window.x=1')])
  })
  it('goes first in <head>, and is replaced, not doubled, on a second run', () => {
    const once = withScriptPolicy(page)
    expect(once.startsWith('<html><head><meta data-utenat-csp http-equiv="Content-Security-Policy" content="script-src \'self\' ')).toBe(true)
    expect(once).toContain(sha('window.x=1'))
    expect(once).not.toContain('unsafe-inline')
    expect(withScriptPolicy(once)).toBe(once)
  })
})
