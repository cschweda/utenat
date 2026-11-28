// Prints one setting from utenat.config.ts, for shell scripts (rebuild.sh).
//   node scripts/config-get.ts deploy.keepReleases       → 5
//   node scripts/config-get.ts deploy.smokePaths         → / /200.html …  (arrays: space-separated)
// Exits 1 if the setting does not exist, so a typo fails loudly.
import utenat from '../utenat.config.ts'

//   node scripts/config-get.ts --pairs headers.other     → one "Name<TAB>value" line per entry
const pairs = process.argv[2] === '--pairs'
const path = process.argv[pairs ? 3 : 2] ?? ''
let value: unknown = utenat
for (const key of path.split('.')) value = value != null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined
if (pairs) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    console.error(`No object setting ${path} in utenat.config.ts`)
    process.exit(1)
  }
  for (const [k, v] of Object.entries(value)) console.log(`${k}\t${String(v)}`)
  process.exit(0)
}
if (value === undefined || (typeof value === 'object' && !Array.isArray(value))) {
  console.error(`No setting ${path} in utenat.config.ts`)
  process.exit(1)
}
console.log(Array.isArray(value) ? value.join(' ') : String(value))
