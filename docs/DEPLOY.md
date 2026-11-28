# Deploying utenat.com

Utenat is static files. Laravel Forge builds them on the droplet on every push to `main`, and nginx serves them. `rebuild.sh` at the root of the repository does the work: it builds, checks the new release on a spare port, and switches a `live` symlink to it only if every check passes. Run `./rebuild.sh --help` for the details.

**State on 28 November 2026: live.** utenat.com is served from the droplet (`68.183.96.208`), with a Let's Encrypt certificate that Forge renews, www redirecting to the bare domain, and Push to deploy on. Steps 1 to 6 below are done. They stay here as the record of how the site was set up, and for setting it up again.

## Order

1. Put the repository on GitHub.
2. DNSimple: point utenat.com at the droplet.
3. Forge: create the site, connect the repository, set the deploy script and nginx.
4. First deploy, with the public check off.
5. Forge: Let's Encrypt certificate.
6. Turn on Quick Deploy and the public check, then deploy again.

Steps 2 and 3 don't depend on each other. Do DNS first, so it propagates while you set up Forge.

## 1. GitHub

Done: <https://github.com/cschweda/utenat>, public, default branch `main`. Forge deploys from it.

## 2. DNSimple

In DNSimple, open utenat.com, then **DNS** → **Records**.

1. **Remove the Netlify records:**
   - the two A records for `utenat.com` pointing at `75.2.60.5` and `99.83.231.61`;
   - the CNAME `www` → `utenat.netlify.app`.

   If the domain's **Connected services** (one-click services) lists Netlify, remove it there instead; that removes the same records.
2. **Add:**
   - `A` · name blank (the apex, utenat.com) · content: the droplet's IPv4 address (Forge shows it on the server page) · TTL 300 while moving, 3600 once it works.
   - `CNAME` · name `www` · content `utenat.com` · TTL 300.
   - If the droplet has IPv6, an `AAAA` record for the apex as well; otherwise skip it.

No CAA records exist, so Let's Encrypt is not restricted.

Check from any machine. Both commands should print the droplet's address:

```bash
dig +short utenat.com
dig +short www.utenat.com
```

## 3. Forge

On the droplet's server page, **New site**:

| Setting | Value |
| --- | --- |
| Root domain | `utenat.com` |
| Aliases | `www.utenat.com` |
| Project type | Static HTML (no PHP needed) |
| Web directory | `/live` |
| Website isolation | Off, so it runs as the `forge` user, which already has nvm for w1913. If you turn it on, install nvm and Node 24 for the new user. |

Then, on the new site:

**Repository:** GitHub, `cschweda/utenat`, branch `main`. Leave Composer off.

**Node:** as the site's user on the droplet, run `nvm install 24` once. `rebuild.sh` loads nvm itself and checks the version against `.nvmrc`. `./rebuild.sh --check` from the checkout confirms Node, pnpm, git, and disk space without changing anything.

**Deploy script:** replace Forge's default with:

```bash
cd "$FORGE_SITE_PATH"
git pull origin "$FORGE_SITE_BRANCH"
UTENAT_PUBLIC_URL=none bash rebuild.sh
```

`UTENAT_PUBLIC_URL=none` skips the final check through `https://utenat.com`, which can't pass until the certificate exists (step 6 removes it).

**Nginx:** Forge's **Edit Nginx configuration** shows only the inside of the site's `server` block; Forge keeps `listen`, `server_name`, `root`, and the certificate lines outside it. Replace everything in the editor with `deploy/nginx/utenat.conf`. That file is generated from `utenat.config.ts` (`headers` and `deploy.forgeSiteId`) by `pnpm nginx-conf`. After changing those settings, regenerate it, commit it, and paste it into Forge again; a test fails if the committed file drifts from the config. It keeps Forge's own lines (the SSL settings, the `include forge-conf/…/server/*` line, the logs, and the dotfile rule) and adds the headers, the caching, and the `200.html` fallback for deep links. Forge runs `nginx -t` before reloading, so a mistake is refused rather than taking the site down.

The `3525803` in the `include` and `error_log` lines is this site's Forge id. If the site is ever recreated, take the new id from the editor before pasting.

## 4. First deploy

Press **Deploy now**. The log ends with `Deployed Utenat v… (commit)`. Before DNS reaches you, check from your Mac by addressing the droplet directly:

```bash
curl -s -H 'Host: utenat.com' http://DROPLET_IP/version.json
```

## 5. SSL

Once `dig +short utenat.com` prints the droplet's address: **SSL** → **Let's Encrypt**, for `utenat.com` and `www.utenat.com`. Forge redirects HTTP to HTTPS when the certificate is active. After it activates, check that your nginx additions are still in the HTTPS `server` block.

## 6. Auto-deploy on push

1. Remove `UTENAT_PUBLIC_URL=none` from the deploy script, leaving `bash rebuild.sh`. Every deploy now also checks that `https://utenat.com/version.json` names the commit just deployed.
2. Turn on **Quick Deploy** (deploy when code is pushed to `main`).
3. Push a commit, or press **Deploy now**, and confirm:

```bash
curl -s https://utenat.com/version.json
curl -sI https://utenat.com | grep -i -E 'content-security|cache-control'
```

## Day to day

- **Settings:** the deploy settings (public address, releases kept, check port, log folder, smoke paths) are in `utenat.config.ts`, under `site` and `deploy`. `rebuild.sh` reads them through `scripts/config-get.ts`.

- **Pushing to `main` deploys.** A failed build or a failed check leaves the live site as it was, and Forge marks the deploy failed. The log is in Forge and in `~/deploy-logs/utenat/`.
- **Rolling back:** on the droplet, `cd ~/utenat.com && ./rebuild.sh --rollback` points `live` at the previous release at once. The next push deploys normally.
- **Rebuilding the same commit:** `./rebuild.sh --force`.
- **Releases:** the newest five are kept in `releases/`, gitignored.
