// Writes deploy/nginx/utenat.conf from utenat.config.ts (headers and deploy.forgeSiteId).
//   pnpm nginx-conf
// Then paste the file into Forge: Site → Edit Nginx configuration (docs/DEPLOY.md).
// A unit test fails if the committed file and this output drift apart.

import { writeFileSync } from 'node:fs'
import utenat from '../utenat.config.ts'

export const NGINX_CONF = 'deploy/nginx/utenat.conf'

export function nginxConf(): string {
  const { headers, deploy } = utenat
  const id = deploy.forgeSiteId
  const add = (name: string, value: string) => `add_header ${name} "${value}" always;`
  // The year-long cache only for a file that exists: a 404 is answered before the
  // cache is raised, so it stays "no-cache" (security audit 2026-11-28, B3).
  const longLocations = headers.cache.longPaths.map(p => `location ${p} {
    if (!-f $request_filename) { return 404; }
    set $utenat_cache "${headers.cache.long}";
    try_files $uri =404;
}`).join('\n')

  return `# nginx for utenat.com: the body of the site's HTTPS \`server { }\` block, as Forge's
# "Edit Nginx configuration" shows it. Paste this file over everything in that editor.
# Forge keeps \`listen\`, \`server_name\`, \`root\` (…/live, the symlink rebuild.sh points
# at the current release), and the certificate lines outside it.
#
# GENERATED from utenat.config.ts by \`pnpm nginx-conf\`. Edit the config, not this file.
# scripts/serve-static.mjs applies the same rules in the tests. See docs/DEPLOY.md.

ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384;
ssl_prefer_server_ciphers off;
ssl_dhparam /etc/nginx/dhparams.pem;

index index.html;
charset utf-8;

# Cache-Control: checked on every visit by default; the locations below raise it to a
# year for paths whose file names change when their contents do.
set $utenat_cache "${headers.cache.short}";

# Every header is set here, at server level, with \`always\` so error pages get them too.
# No location below uses add_header: one that did would silently drop all of these.
add_header Cache-Control $utenat_cache always;
${add('Content-Security-Policy', headers.contentSecurityPolicy)}
${Object.entries(headers.other).map(([k, v]) => add(k, v)).join('\n')}

gzip on;
gzip_types text/css application/javascript text/javascript application/json application/manifest+json image/svg+xml;

# FORGE CONFIG (DO NOT REMOVE!)
include forge-conf/${id}/server/*;

# Hashed build assets and play data: the file or a plain 404, never the app shell.
${longLocations}

location = /manifest.webmanifest {
    default_type application/manifest+json;
}

# Health check for an uptime monitor: the live release's health.json, or 503 if the
# release has none. Not the app shell, which answers 200 for any path.
location = ${utenat.deploy.healthPath} {
    default_type application/json;
    access_log off;
    try_files /health.json =503;
}

# The relay for linking two devices (docs/LINK.md). Nothing that passes is written to disk
# or logged: bodies are handed straight on, answers are never put in a temporary file.
location ^~ /link/ {
    proxy_pass http://127.0.0.1:${utenat.link.port};
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Connection "";
    proxy_set_header X-Real-IP $remote_addr;
    proxy_request_buffering off;
    proxy_buffering off;
    proxy_max_temp_file_size 0;
    proxy_next_upstream off;
    proxy_read_timeout 40s;
    client_max_body_size ${Math.ceil(utenat.link.pieceBytes / 1024) + 4}k;
    client_body_buffer_size 16k;
    client_body_timeout 15s;
    send_timeout 30s;
    access_log off;
    error_log /dev/null crit;
}

# Everything else: real files first, then 200.html, the client-rendered shell, so a
# deep link such as /shakespeare/macbeth/1.7 survives a reload.
location / {
    try_files $uri $uri/index.html /200.html;
}

location = /favicon.ico { access_log off; log_not_found off; }
location = /robots.txt  { access_log off; log_not_found off; }

access_log off;
error_log  /var/log/nginx/${id}-error.log error;

location ~ /\\.(?!well-known).* {
    deny all;
}
`
}

if (import.meta.main) {
  writeFileSync(NGINX_CONF, nginxConf())
  console.log(`Wrote ${NGINX_CONF}. Paste it into Forge: Site → Edit Nginx configuration.`)
}
