import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import utenat from '../utenat.config.ts'
import { NGINX_CONF, nginxConf } from './nginx-conf.ts'

describe('deploy/nginx/utenat.conf', () => {
  it('matches utenat.config.ts (run `pnpm nginx-conf` and paste it into Forge if not)', () => {
    expect(readFileSync(NGINX_CONF, 'utf8')).toBe(nginxConf())
  })

  it('carries the content security policy from the config', () => {
    expect(nginxConf()).toContain(`add_header Content-Security-Policy "${utenat.headers.contentSecurityPolicy}" always;`)
  })

  it('never uses add_header inside a location, which would drop the server-level headers', () => {
    const locations = nginxConf().match(/^location[^{]*\{[^}]*\}/gm) ?? []
    expect(locations.length).toBeGreaterThan(0)
    for (const l of locations) expect(l).not.toContain('add_header')
  })

  it('serves the health check from the release’s health file, or 503, never the app shell', () => {
    expect(nginxConf()).toContain(`location = ${utenat.deploy.healthPath} {\n    default_type application/json;\n    access_log off;\n    try_files /health.json =503;\n}`)
  })
})
