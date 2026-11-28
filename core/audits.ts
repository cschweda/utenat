// The security audit record (security/audits.json): its shape, and the README section
// written from it. Framework-free, so the Security page and the README script share it.

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info'

export interface Finding {
  id: string
  severity: Severity
  title: string
  /** What was wrong, and what an attacker could do. */
  issue: string
  /** What was done. */
  fix: string
  status: 'fixed' | 'mitigated' | 'accepted' | 'open'
  /** The commit that fixed it, when there is one. */
  ref?: string
}

export interface Audit {
  id: string
  date: string
  title: string
  method: string
  scope: string
  summary: string
  findings: Finding[]
  /** Things checked that held up. */
  verified: string[]
}

export const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium', 'low', 'info']

/** Findings counted by status, for a one-line summary ("4 fixed, 1 accepted"). */
export function tally(a: Audit): string {
  const counts = new Map<string, number>()
  for (const f of a.findings) counts.set(f.status, (counts.get(f.status) ?? 0) + 1)
  return [...counts].map(([s, n]) => `${n} ${s}`).join(', ') || 'no findings'
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')

function findingsTable(a: Audit, repo: string): string {
  if (!a.findings.length) return 'No findings.'
  const rows = a.findings.map(f => `| ${f.id} | ${f.severity} | **${cell(f.title)}** ${cell(f.issue)} | ${cell(f.fix)} | ${f.status}${f.ref ? ` ([${f.ref}](${repo}/commit/${f.ref}))` : ''} |`)
  return ['| | Severity | Issue | Fix | Status |', '| --- | --- | --- | --- | --- |', ...rows].join('\n')
}

function auditBody(a: Audit, repo: string): string {
  return [
    `${a.summary}`,
    '',
    `*Method:* ${a.method} *Scope:* ${a.scope}`,
    '',
    findingsTable(a, repo),
    ...(a.verified.length ? ['', '*Checked and held up:*', '', ...a.verified.map(v => `- ${v}`)] : []),
  ].join('\n')
}

/** The README's Security section body: the newest audit in full, older ones collapsed. */
export function auditsMarkdown(audits: Audit[], repo: string): string {
  const [latest, ...older] = audits
  if (!latest) return 'No audits yet.'
  return [
    `Every security audit and what was done about each finding is kept in \`security/audits.json\` and shown on the site's [Security page](https://utenat.com/security).`,
    '',
    `### Latest: ${latest.title}, ${latest.date} (${tally(latest)})`,
    '',
    auditBody(latest, repo),
    ...older.flatMap(a => ['', '<details>', `<summary><strong>${a.title}, ${a.date}</strong> (${tally(a)})</summary>`, '', auditBody(a, repo), '', '</details>']),
  ].join('\n')
}

export const README_START = '<!-- security-audits:start (written by `pnpm security-readme` from security/audits.json; do not edit by hand) -->'
export const README_END = '<!-- security-audits:end -->'

/** The README with its Security section replaced by the current record. */
export function withAudits(readme: string, audits: Audit[], repo: string): string {
  const a = readme.indexOf(README_START)
  const b = readme.indexOf(README_END)
  if (a < 0 || b < a) throw new Error('README has no security-audits markers')
  return `${readme.slice(0, a + README_START.length)}\n${auditsMarkdown(audits, repo)}\n${readme.slice(b)}`
}
