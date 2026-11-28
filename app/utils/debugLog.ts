import utenat from '../../utenat.config.ts'

// The debug log (utenat.config.ts, debug): kept in this browser only and never sent
// anywhere. Errors from an AI provider are always recorded, so the cause of a failed
// Modern meaning (a rejected key, no credit, a rate limit…) can always be seen in
// Settings; everything else (successful requests, Say it problems, backups, app errors)
// is recorded only once the visitor turns the log on. Never an API key and never the
// visitor's text: callers pass neither, and anything shaped like a key or token is
// removed here as well.

const LOG = 'utenat-debug-log'
const ON = 'utenat-debug-on'

export interface DebugEntry {
  /** When, as an ISO time. */
  t: string
  kind: 'meaning' | 'say' | 'backup' | 'error'
  msg: string
  data?: Record<string, unknown>
}

const SECRET = /\b(sk-[^\s"'`,;)]*[A-Za-z0-9*]|Bearer\s+[A-Za-z0-9._~+/=-]{8,}|[A-Za-z0-9_-]{32,})/g
/**
 * Any key- or token-shaped text removed, masked ones too ("sk-proj-****abcd", "AIza••••Xy9"),
 * and every run of 6 or more characters of the keys in `secrets` (the key in use). The spans
 * are all found on the original text, merged where they touch or overlap, and each merged
 * span is replaced once, so no fragment of a key is left between two replacements.
 */
export function redact(s: string, secrets: readonly string[] = []): string {
  const spans: [number, number][] = []
  for (const re of [SECRET, MASKED]) {
    for (const m of s.matchAll(re)) if (m[0]) spans.push([m.index!, m.index! + m[0].length])
  }
  const maskChar = /[*•●·….]/
  for (const secret of secrets.filter(x => x && x.length >= 6)) {
    for (let i = 0; i + 6 <= secret.length; i++) {
      const piece = secret.slice(i, i + 6)
      for (let at = s.indexOf(piece); at >= 0; at = s.indexOf(piece, at + 1)) spans.push([at, at + 6])
    }
    // A short start or end of the key beside a mask ("sk-p…" or "****wxyz") identifies it too.
    for (let n = 3; n <= 5; n++) {
      for (const piece of [secret.slice(0, n), secret.slice(-n)]) {
        for (let at = s.indexOf(piece); at >= 0; at = s.indexOf(piece, at + 1)) {
          if (maskChar.test(s[at - 1] ?? '') || maskChar.test(s[at + n] ?? '')) spans.push([at, at + n])
        }
      }
    }
  }
  if (!spans.length) return s
  spans.sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const [a, b] of spans) {
    const last = merged[merged.length - 1]
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else merged.push([a, b])
  }
  let out = ''
  let at = 0
  for (const [a, b] of merged) {
    out += `${s.slice(at, a)}[redacted]`
    at = b
  }
  return out + s.slice(at)
}
// Asterisks or dots-as-bullets mask a key on their own; an ellipsis only between characters
// ("abc…xyz"), so an ordinary trailing "..." in a message is left alone.
const MASKED = new RegExp([
  '[A-Za-z0-9_.-]*(?:\\*{2,}|[•●·]+)[A-Za-z0-9_-]*', // sk-proj-****abcd, AIza••••Xy9
  '[A-Za-z0-9_.-]+(?:…|\\.{3,})[A-Za-z0-9_-]+', //     abc…xyz
  '(?:…|\\.{3,})[A-Za-z0-9_-]+', //                    …abcd (a key's last characters)
  '[A-Za-z0-9_-]*\\d[A-Za-z0-9_-]*(?:…|\\.{3,})', //  ab12… (a key's first characters)
].join('|'), 'g')
let secretsNow: readonly string[] = []
function clean(v: unknown, depth = 0): unknown {
  if (typeof v === 'string') return redact(v, secretsNow).slice(0, 4000)
  if (depth > 4 || v === null || typeof v !== 'object') return v
  if (Array.isArray(v)) return v.slice(0, 50).map(x => clean(x, depth + 1))
  return Object.fromEntries(Object.entries(v).slice(0, 50).filter(([k]) => !/key|token|authorization|secret/i.test(k)).map(([k, x]) => [k, clean(x, depth + 1)]))
}

export function debugOn(): boolean {
  return import.meta.client && localStorage.getItem(ON) === 'true'
}
export function setDebugOn(v: boolean) {
  if (v) localStorage.setItem(ON, 'true')
  else localStorage.removeItem(ON)
}
export function debugEntries(): DebugEntry[] {
  if (!import.meta.client) return []
  try {
    const list = JSON.parse(localStorage.getItem(LOG) ?? '[]')
    return Array.isArray(list) ? list as DebugEntry[] : []
  }
  catch {
    return []
  }
}
export function clearDebugLog() {
  localStorage.removeItem(LOG)
}

/**
 * Adds an entry if the log is on, or always when `always` is set (errors from an AI
 * provider). Keeps the newest entries within the configured limits.
 */
export function debugLog(kind: DebugEntry['kind'], msg: string, data?: Record<string, unknown>, opts: { always?: boolean, secrets?: readonly string[] } = {}) {
  if (!import.meta.client || (!opts.always && !debugOn())) return
  secretsNow = opts.secrets ?? []
  const entry: DebugEntry = { t: new Date().toISOString(), kind, msg: redact(msg, secretsNow).slice(0, 1000), ...(data ? { data: clean(data) as Record<string, unknown> } : {}) }
  secretsNow = []
  const list = [...debugEntries(), entry].slice(-utenat.debug.maxEntries)
  let text = JSON.stringify(list)
  while (text.length > utenat.debug.maxChars && list.length > 1) {
    list.shift()
    text = JSON.stringify(list)
  }
  try {
    localStorage.setItem(LOG, text)
  }
  catch { /* storage full: the log is best effort */ }
}

/** The log as a downloadable file, with the version that is running and the browser it ran in. */
export function debugFile(version?: { version?: string, commit?: string }): Blob {
  const about = { app: 'utenat', version: version?.version, commit: version?.commit, page: location.pathname, userAgent: navigator.userAgent, exported: new Date().toISOString() }
  return new Blob([JSON.stringify({ about, entries: debugEntries() }, null, 2)], { type: 'application/json' })
}
