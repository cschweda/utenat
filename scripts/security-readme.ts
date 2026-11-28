// Writes the README's Security section from security/audits.json:
//   node scripts/security-readme.ts
import { readFileSync, writeFileSync } from 'node:fs'
import type { Audit } from '../core/audits.ts'
import { withAudits } from '../core/audits.ts'

export const REPO = 'https://github.com/cschweda/utenat'
export const audits = () => (JSON.parse(readFileSync('security/audits.json', 'utf8')) as { audits: Audit[] }).audits

if (import.meta.main) {
  writeFileSync('README.md', withAudits(readFileSync('README.md', 'utf8'), audits(), REPO))
  console.log('README.md: Security section written from security/audits.json')
}
