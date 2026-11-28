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

const SECRET = /\b(sk-[A-Za-z0-9_-]{6,}|Bearer\s+[A-Za-z0-9._-]{8,}|[A-Za-z0-9_-]{32,})/g
/** Any key- or token-shaped text, removed. */
export function redact(s: string): string {
  return s.replace(SECRET, '[redacted]')
}
function clean(v: unknown, depth = 0): unknown {
  if (typeof v === 'string') return redact(v).slice(0, 4000)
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
export function debugLog(kind: DebugEntry['kind'], msg: string, data?: Record<string, unknown>, opts: { always?: boolean } = {}) {
  if (!import.meta.client || (!opts.always && !debugOn())) return
  const entry: DebugEntry = { t: new Date().toISOString(), kind, msg: redact(msg).slice(0, 1000), ...(data ? { data: clean(data) as Record<string, unknown> } : {}) }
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
