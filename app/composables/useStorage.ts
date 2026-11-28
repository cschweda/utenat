import { UtenatDB } from '~/storage/db'

let db: UtenatDB | undefined

/** The one database connection for this tab, opened on first use. */
export function useDb(): UtenatDB {
  db ??= new UtenatDB()
  return db
}
