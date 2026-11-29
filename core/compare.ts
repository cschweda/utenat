// Record and compare: where in the text a recitation is, at a moment of its recording.
// Nothing is recognized: the place is estimated from how long each line is, and corrected
// wherever the listener says which line is being heard. Framework-free and pure.

/** The listener said that line `i` is being heard at `t` (milliseconds). */
export interface Anchor { t: number, i: number }

/** The line being heard at `t`, of lines with these weights, in a recording `ms` long. */
export function placeAt(weights: readonly number[], anchors: readonly Anchor[], ms: number, t: number): number {
  const n = weights.length
  if (!n) return -1
  let from: Anchor = { t: 0, i: 0 }
  let to: Anchor = { t: Math.max(ms, 1), i: n }
  for (const a of anchors) {
    if (a.t <= t) from = a
    else {
      to = a
      break
    }
  }
  const span = weights.slice(from.i, to.i)
  const total = span.reduce((x, y) => x + y, 0)
  let left = total * Math.max(0, Math.min(1, (t - from.t) / Math.max(1, to.t - from.t)))
  for (let k = 0; k < span.length; k++) {
    left -= span[k]!
    if (left < 0) return from.i + k
  }
  return Math.max(0, Math.min(n - 1, span.length ? to.i - 1 : from.i))
}

/** Adds what the listener said, dropping earlier words of theirs that it contradicts. Kept in order of time. */
export function addAnchor(anchors: readonly Anchor[], a: Anchor): Anchor[] {
  return [...anchors.filter(b => (b.t < a.t && b.i <= a.i) || (b.t > a.t && b.i > a.i)), a].sort((x, y) => x.t - y.t)
}
