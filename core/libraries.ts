// Which libraries the site has: every one in utenat.config.ts not switched off there.

export function librariesOn<T extends object>(all: T, off: readonly string[]): [keyof T & string, T[keyof T]][] {
  for (const id of off) if (!Object.hasOwn(all, id)) throw new Error(`librariesOff names "${id}", which is not a library`)
  return (Object.entries(all) as [keyof T & string, T[keyof T]][]).filter(([id]) => !off.includes(id))
}
