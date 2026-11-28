// Lines up two versions of one text, word by word: each word of `a` with the word of `b` it
// is, or -1. Words seen once in both are matched first, in order (patience diff); the
// stretches between are filled in by longest common subsequence. Framework-free.

export function align(a: readonly string[], b: readonly string[]): Int32Array {
  const out = new Int32Array(a.length).fill(-1)
  const solve = (a0: number, a1: number, b0: number, b1: number) => {
    while (a0 < a1 && b0 < b1 && a[a0] === b[b0]) out[a0++] = b0++
    while (a0 < a1 && b0 < b1 && a[a1 - 1] === b[b1 - 1]) out[--a1] = --b1
    if (a0 >= a1 || b0 >= b1) return
    // Runs of three words, then two, then one, that occur once in each stretch.
    for (const n of [3, 2, 1]) {
      const at = (w: readonly string[], from: number, to: number) => {
        const m = new Map<string, number>()
        for (let i = from; i + n <= to; i++) {
          const k = w.slice(i, i + n).join(' ')
          m.set(k, m.has(k) ? -1 : i)
        }
        return m
      }
      const A = at(a, a0, a1)
      const B = at(b, b0, b1)
      const pairs = [...A].flatMap(([k, i]) => (i >= 0 && (B.get(k) ?? -1) >= 0 ? [[i, B.get(k)!] as const] : []))
      if (!pairs.length) continue
      // The longest increasing run of pairs.
      const tails: number[] = []
      const prev = new Int32Array(pairs.length).fill(-1)
      pairs.forEach(([, j], k) => {
        let lo = 0
        let hi = tails.length
        while (lo < hi) {
          const mid = (lo + hi) >> 1
          if (pairs[tails[mid]!]![1] < j) lo = mid + 1
          else hi = mid
        }
        if (lo) prev[k] = tails[lo - 1]!
        tails[lo] = k
      })
      const run: (readonly [number, number])[] = []
      for (let k = tails.at(-1)!; k >= 0; k = prev[k]!) run.unshift(pairs[k]!)
      let x = a0
      let y = b0
      for (const [i, j] of run) {
        if (i < x || j < y) continue
        solve(x, i, y, j)
        out[i] = j
        x = i + 1
        y = j + 1
      }
      solve(x, a1, y, b1)
      return
    }
    const n = a1 - a0
    const m = b1 - b0
    if (n * m > 4_000_000) return
    const dp = new Uint16Array((n + 1) * (m + 1))
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * (m + 1) + j] = a[a0 + i] === b[b0 + j] ? dp[(i + 1) * (m + 1) + j + 1]! + 1 : Math.max(dp[(i + 1) * (m + 1) + j]!, dp[i * (m + 1) + j + 1]!)
    for (let i = 0, j = 0; i < n && j < m;) {
      if (a[a0 + i] === b[b0 + j]) out[a0 + i++] = b0 + j++
      else if (dp[(i + 1) * (m + 1) + j]! >= dp[i * (m + 1) + j + 1]!) i++
      else j++
    }
  }
  solve(0, a.length, 0, b.length)
  return out
}
