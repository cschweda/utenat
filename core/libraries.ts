// Which libraries the site has: every one in utenat.config.ts not switched off there.

export function librariesOn<T extends object>(all: T, off: readonly string[]): [keyof T & string, T[keyof T]][] {
  for (const id of off) if (!Object.hasOwn(all, id)) throw new Error(`librariesOff names "${id}", which is not a library`)
  return (Object.entries(all) as [keyof T & string, T[keyof T]][]).filter(([id]) => !off.includes(id))
}

/** Which works' notes are on: those not named in `off`, where "*" names every one. A name that is not one fails. */
export function notesOn(all: readonly string[], off: readonly string[]): string[] {
  for (const s of off) if (s !== '*' && !all.includes(s)) throw new Error(`scholarlyNotesOff names "${s}", which has no notes`)
  return off.includes('*') ? [] : all.filter(s => !off.includes(s))
}
