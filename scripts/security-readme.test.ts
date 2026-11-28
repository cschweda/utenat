import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { auditsMarkdown, withAudits } from '../core/audits.ts'
import type { Audit } from '../core/audits.ts'
import { audits, REPO } from './security-readme.ts'

describe('the security audit record', () => {
  it('is newest first, every finding has an issue, a fix, and a known status', () => {
    const list = audits()
    expect(list.map(a => a.date)).toEqual([...list.map(a => a.date)].sort().reverse())
    for (const a of list) {
      for (const f of a.findings) {
        expect(f.issue && f.fix, `${a.id} ${f.id}`).toBeTruthy()
        expect(['fixed', 'mitigated', 'accepted', 'open']).toContain(f.status)
      }
    }
  })

  it('is in the README as it stands (run `pnpm security-readme` if not)', () => {
    const readme = readFileSync('README.md', 'utf8')
    expect(withAudits(readme, audits(), REPO)).toBe(readme)
  })

  it('shows the newest audit in full and collapses the rest', () => {
    const a = (id: string, date: string): Audit => ({ id, date, title: `T${id}`, method: 'm', scope: 's', summary: 'x', findings: [{ id: 'F1', severity: 'low', title: 't', issue: 'i | pipe', fix: 'f', status: 'fixed' }], verified: [] })
    const md = auditsMarkdown([a('2', '2026-12-01'), a('1', '2026-11-01')], REPO)
    expect(md).toContain('### Latest: T2, 2026-12-01 (1 fixed)')
    expect(md).toContain('<details>\n<summary><strong>T1, 2026-11-01</strong> (1 fixed)</summary>')
    expect(md).toContain('i \\| pipe')
  })
})
