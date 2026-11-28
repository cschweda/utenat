export type Theme = 'dark' | 'light'

/** The browser chrome color for each theme: the page color from design/tokens.css. */
export const themeColor: Record<Theme, string> = {
  dark: '#0B0B0C',
  light: '#F4F4F2',
}

export function otherTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark'
}
