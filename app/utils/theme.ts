import utenat from '~~/utenat.config'

/** The three themes (design/tokens.css): dark by default, light, and high contrast. */
export type Theme = 'dark' | 'light' | 'contrast'
export const THEMES: Theme[] = ['dark', 'light', 'contrast']
export const themeName: Record<Theme, string> = { dark: 'dark', light: 'light', contrast: 'high contrast' }

/** The browser chrome color for each theme (utenat.config.ts, theme.chrome). */
export const themeColor: Record<Theme, string> = utenat.theme.chrome

/** The theme the Theme button switches to: dark, then light, then high contrast, then dark. */
export function otherTheme(theme: Theme): Theme {
  return THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]!
}

/** A stored color-mode value as a theme; anything unknown is the default. */
export function asTheme(v: string | undefined): Theme {
  return THEMES.includes(v as Theme) ? v as Theme : utenat.theme.default
}
