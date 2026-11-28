import utenat from '~~/utenat.config'

export type Theme = 'dark' | 'light'

/** The browser chrome color for each theme (utenat.config.ts, theme.chrome). */
export const themeColor: Record<Theme, string> = utenat.theme.chrome

export function otherTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark'
}
