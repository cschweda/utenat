/** Saves a file to this device. Nothing is uploaded. */
export function downloadFile(name: string, data: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  // Not at once: Safari may not have begun to read it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
