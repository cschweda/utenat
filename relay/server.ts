// Runs the relay: `node relay/server.ts`, as a daemon on the droplet (docs/LINK.md).
// It logs starting, stopping, and faults, never anything about a link or who used it.

import utenat from '../utenat.config.ts'
import { makeRelay } from './relay.ts'

const { server, sweep } = makeRelay({ ...utenat.link, origin: process.env.LINK_ORIGIN ?? utenat.site.url })
server.on('error', (e) => {
  console.error('The relay could not run:', (e as NodeJS.ErrnoException).code)
  process.exit(1)
})
server.listen(Number(process.env.LINK_PORT ?? utenat.link.port), '127.0.0.1', () => console.log('The relay has started.'))
setInterval(sweep, 5000)
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => {
  console.log('The relay has stopped.')
  process.exit(0)
})
