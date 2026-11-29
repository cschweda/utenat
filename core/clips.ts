// Until 29 November 2026 a clip recorded after another, in one go, was stored with the one
// before it in front: two whole recordings in one file, of which the last is the line's own.
// Nothing of it was lost, so it is put right by leaving out what comes before. Framework-free.

const is = (b: Uint8Array, at: number, text: string) => [...text].every((c, i) => b[at + i] === c.charCodeAt(0))
/** A WebM file begins with an EBML header, which names the kind of document in its first bytes. */
const webmAt = (b: Uint8Array, i: number) => {
  if (b[i] !== 0x1A || b[i + 1] !== 0x45 || b[i + 2] !== 0xDF || b[i + 3] !== 0xA3) return false
  for (let k = i + 4; k < i + 64 && k + 4 <= b.length; k++) if (is(b, k, 'webm')) return true
  return false
}
/** An MP4 file begins with a box named ftyp: its length, its name, and a brand of four letters. */
const mp4At = (b: Uint8Array, i: number) => {
  const size = (b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!
  return is(b, i + 4, 'ftyp') && size >= 16 && size <= 256 && size % 4 === 0 && i + size <= b.length && [8, 9, 10, 11].every(k => b[i + k]! >= 0x20 && b[i + k]! < 0x7F)
}

/** Where a clip's own recording begins: 0 unless it has another whole one in front. */
export function ownStart(b: Uint8Array): number {
  const at = webmAt(b, 0) ? webmAt : mp4At(b, 0) ? mp4At : undefined
  if (!at) return 0
  let last = 0
  for (let i = 1; i + 12 <= b.length; i++) if (at(b, i)) last = i
  return last
}
