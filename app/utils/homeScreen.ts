export interface DeviceHints {
  userAgent: string
  maxTouchPoints: number
  /** `navigator.standalone`: true when opened from the iOS Home Screen. */
  standalone?: boolean
}

/**
 * True for Safari on an iPhone or iPad that is not running from the Home Screen.
 * iPadOS reports itself as a Mac, so a Mac with a touch screen counts as an iPad.
 * Other iOS browsers (CriOS, FxiOS, EdgiOS) share WebKit's storage rules but
 * add to the Home Screen differently, so they get the note too.
 */
export function shouldSuggestHomeScreen(d: DeviceHints): boolean {
  if (d.standalone) return false
  const iPhoneOrIPad = /iPhone|iPad|iPod/.test(d.userAgent)
  const iPadAsMac = /Macintosh/.test(d.userAgent) && d.maxTouchPoints > 1
  return iPhoneOrIPad || iPadAsMac
}
