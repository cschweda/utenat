#!/usr/bin/env bash
# =====================================================================
# rebuild.sh: build and publish the current checkout of Utenat.
#
# Laravel Forge runs it on every push to main (Quick Deploy). The Forge
# deploy script is only:
#
#   cd "$FORGE_SITE_PATH"
#   git pull origin "$FORGE_SITE_BRANCH"
#   bash rebuild.sh
#
# By hand, from the checkout on the droplet:
#
#   ./rebuild.sh              build and publish the checkout's HEAD
#   ./rebuild.sh --check      preflight only; changes nothing
#   ./rebuild.sh --force      rebuild even if HEAD is already live
#   ./rebuild.sh --rollback   switch back to the previous release
#
# Utenat is static files, so there is no server process to restart. A
# deploy builds the site, copies it into releases/<time>-<commit>, checks
# that release on a spare port, and only then points the `live` symlink
# at it in one step. nginx serves `live` (Forge Web Directory: /live).
#
#   1. Preflight: Node from .nvmrc (through nvm, which a non-interactive
#      shell does not load), pnpm through Corepack, git, curl, disk space.
#   2. Build: pnpm install --frozen-lockfile, pnpm generate.
#   3. Release: copy .output/public, add version.json (version and commit).
#   4. Check the release before it goes live: the required files exist,
#      then scripts/serve-static.mjs serves it on a spare port and every
#      smoke path must answer 200, with version.json naming this commit.
#      A release that fails here never goes live.
#   5. Switch `live` to the new release.
#   6. Public check through nginx at UTENAT_PUBLIC_URL: version.json must
#      name this commit. A failure is reported but not rolled back (the
#      files are fine; it points at nginx or DNS).
#   7. Keep the newest releases; prune the rest.
#
# Settings come from utenat.config.ts (site.url and deploy.*), read through
# scripts/config-get.ts. Environment variables override them for one run:
#   UTENAT_PUBLIC_URL    public address checked at the end; "none" skips it
#   UTENAT_CHECK_PORT    spare port for the pre-switch check
#   UTENAT_KEEP          releases to keep
#   UTENAT_LOG_DIR       deploy logs
# =====================================================================

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$REPO_DIR"

MODE="deploy"
FORCE=0
for _arg in "$@"; do
  case "$_arg" in
    --check)    MODE="check" ;;
    --rollback) MODE="rollback" ;;
    --force)    FORCE=1 ;;
    -h|--help)  sed -n '2,45p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $_arg (try --help)"; exit 2 ;;
  esac
done

# Node from .nvmrc. Before `set -u`: nvm's scripts reference unset variables.
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh" > /dev/null 2>&1
  nvm use > /dev/null 2>&1 || nvm install > /dev/null 2>&1 || true
fi

set -Eeuo pipefail

# One setting from utenat.config.ts, or the fallback if Node or the file is unavailable
# (the preflight then reports what is missing).
cfg() { node "$REPO_DIR/scripts/config-get.ts" "$1" 2> /dev/null || echo "$2"; }

PUBLIC_URL="${UTENAT_PUBLIC_URL:-$(cfg site.url https://utenat.com)}"
[ "$PUBLIC_URL" = "none" ] && PUBLIC_URL=""
CHECK_PORT="${UTENAT_CHECK_PORT:-$(cfg deploy.checkPort 4180)}"
KEEP="${UTENAT_KEEP:-$(cfg deploy.keepReleases 5)}"
LOG_DIR="${UTENAT_LOG_DIR:-$HOME/$(cfg deploy.logDir deploy-logs/utenat)}"
RELEASES="$REPO_DIR/releases"
LIVE="$REPO_DIR/live"
SMOKE_PATHS="$(cfg deploy.smokePaths "/ /200.html /version.json")"
WANT_NODE="$(tr -dc '0-9' < "$REPO_DIR/.nvmrc" 2> /dev/null || true)"
WANT_NODE="${WANT_NODE:-24}"

# One log per run, kept for the last 30 runs.
if [ "$MODE" != "check" ]; then
  mkdir -p "$LOG_DIR"
  LOG_FILE="$LOG_DIR/rebuild-$(date +%Y%m%dT%H%M%S).log"
  ls -1t "$LOG_DIR"/rebuild-*.log 2> /dev/null | tail -n +31 | xargs rm -f 2> /dev/null || true
  exec > >(tee -a "$LOG_FILE") 2>&1
  echo "Deploy log: $LOG_FILE"
fi

# One deploy at a time.
if [ "$MODE" != "check" ]; then
  mkdir -p "$RELEASES"
  exec 9> "$RELEASES/.rebuild.lock"
  if command -v flock > /dev/null 2>&1 && ! flock -n 9; then
    echo "ERROR: another rebuild.sh is already running."
    exit 1
  fi
fi

_stage="preflight"
_server_pid=""
_new_release=""

_stop_server() {
  if [ -n "$_server_pid" ]; then
    kill "$_server_pid" 2> /dev/null || true
    wait "$_server_pid" 2> /dev/null || true
    _server_pid=""
  fi
}

_on_exit() {
  local rc=$?
  _stop_server
  { [ "$rc" -eq 0 ] || [ "$MODE" = "check" ]; } && return 0
  echo ""
  echo "====================================================================="
  echo "  DEPLOY FAILED during: $_stage (exit $rc)"
  case "$_stage" in
    preflight|build|release|release-check)
      echo "  The live site is unchanged: $(readlink "$LIVE" 2> /dev/null || echo 'nothing deployed yet')."
      # Marked failed, so --rollback and pruning never take it for a good release
      # (security audit 2026-11-28, R4).
      if [ -n "$_new_release" ] && [ -d "$_new_release" ]; then
        mv "$_new_release" "${_new_release%.pending}.failed" 2> /dev/null && _new_release="${_new_release%.pending}.failed"
        echo "  The failed release is left for inspection at: $_new_release"
      fi ;;
    switch)
      echo "  The switch may not have completed. Live now: $(readlink "$LIVE" 2> /dev/null || echo '?')"
      echo "  Roll back with: ./rebuild.sh --rollback" ;;
    public-check)
      echo "  The new release is live on the droplet, but $PUBLIC_URL does not serve it."
      echo "  It was NOT rolled back. Check nginx (deploy/nginx/utenat.conf) and DNS:"
      echo "    curl -s $PUBLIC_URL/version.json" ;;
    public-headers)
      echo "  The new release is live, but nginx is not sending the security headers in"
      echo "  utenat.config.ts. Paste deploy/nginx/utenat.conf into Forge (Site, Edit Nginx"
      echo "  configuration), then check: curl -sI $PUBLIC_URL/ | grep -i content-security" ;;
  esac
  [ -n "${LOG_FILE:-}" ] && echo "  Full log: $LOG_FILE"
  echo "====================================================================="
}
trap _on_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Point a symlink at a new target in one step (GNU mv -T; BSD mv -h on macOS).
_swap() {  # $1 = target, $2 = link
  ln -sfn "$1" "$2.tmp"
  mv -Tf "$2.tmp" "$2" 2> /dev/null || mv -hf "$2.tmp" "$2"
}

_http_code() { curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$1" 2> /dev/null || echo "000"; }

# The commit a site's version.json reports, or nothing.
_reported_commit() {
  curl -s --max-time 10 "$1/version.json" 2> /dev/null \
    | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{console.log(JSON.parse(d).commit)}catch{}})' 2> /dev/null || true
}

# Smoke checks: every path answers 200 and version.json names the commit.
_smoke() {  # $1 = label, $2 = base URL, $3 = expected commit
  local label="$1" base="$2" want="$3" code p got waited=0
  [ -n "$want" ] || { echo "Checking $label: no expected commit to check against; refusing."; return 1; }
  printf 'Checking %s' "$label"
  until [ "$(_http_code "$base/")" = "200" ]; do
    [ "$waited" -ge 30 ] && { echo " no answer after ${waited}s."; return 1; }
    printf '.'; sleep 1; waited=$((waited + 1))
  done
  echo ""
  for p in $SMOKE_PATHS; do
    code="$(_http_code "$base$p")"
    echo "  $p -> $code"
    [ "$code" = "200" ] || return 1
  done
  got="$(_reported_commit "$base")"
  echo "  version.json -> ${got:0:12}"
  [ "$got" = "$want" ] || { echo "  expected ${want:0:12}"; return 1; }
}

# ---------------------------------------------------------------------
# 1. Preflight
# ---------------------------------------------------------------------
_fail=0
_need() { command -v "$1" > /dev/null 2>&1 || { echo "ERROR: $1 is not installed. $2"; _fail=1; }; }

echo "Preflight..."
_need git "sudo apt-get install git"
_need curl "sudo apt-get install curl"
_need node "Install Node $WANT_NODE with nvm: nvm install $WANT_NODE"
_need corepack "Node $WANT_NODE includes Corepack; check the Node install."
if command -v node > /dev/null 2>&1; then
  _node_major="$(node --version | grep -oE '[0-9]+' | head -1)"
  if [ "${_node_major:-0}" != "$WANT_NODE" ]; then
    echo "ERROR: node $(node --version) is on PATH; .nvmrc asks for $WANT_NODE."
    echo "  Install nvm for this user, then: nvm install $WANT_NODE && nvm alias default system"
    _fail=1
  fi
fi
_df_dir="$REPO_DIR"
_free_kb="$(df -Pk "$_df_dir" | awk 'NR==2 {print $4}')"
[ "${_free_kb:-0}" -lt 1048576 ] && echo "WARNING: less than 1 GB free under $_df_dir ($((_free_kb / 1024)) MB)."

if [ "$MODE" = "check" ]; then
  echo ""
  echo "  node      $(node --version 2> /dev/null || echo '?')   (.nvmrc: $WANT_NODE)"
  echo "  pnpm      $(corepack pnpm --version 2> /dev/null || echo '?')"
  echo "  checkout  $(git rev-parse --short=12 HEAD 2> /dev/null || echo 'no commits') on $(git symbolic-ref --quiet --short HEAD 2> /dev/null || echo 'a detached HEAD')"
  echo "  live      $(readlink "$LIVE" 2> /dev/null || echo 'nothing deployed yet')"
  echo ""
  if [ "$_fail" -eq 0 ]; then echo "Preflight passed."; else echo "Preflight FAILED (see errors above)."; fi
  exit "$_fail"
fi
[ "$_fail" -eq 0 ] || exit 1

# Releases that passed their checks, newest first: only a name of the exact form
# <timestamp>-<commit>; .pending (unchecked) and .failed never count (security audit
# 2026-11-28, R4 and its review).
# Under pipefail a list or a filter that finds nothing (ls 2, grep 1) must not fail the deploy.
_good_releases() { { ls -1d "$RELEASES"/*/ 2> /dev/null || true; } | sed 's:/$::' | { grep -E '/[0-9]{8}T[0-9]{6}-[0-9a-f]{12}$' || true; } | sort -r; }
_failed_releases() { { ls -1d "$RELEASES"/*.failed 2> /dev/null || true; } | sort -r; }

# The public site: every smoke path, the commit it reports, and its security headers.
# Used after a deploy and when HEAD is already live, so a re-run checks exactly as much.
_public_checks() {  # $1 = expected commit
  [ -n "$PUBLIC_URL" ] || { echo "Public check skipped (UTENAT_PUBLIC_URL=none)."; return 0; }
  _stage="public-check"
  _smoke "the public site at $PUBLIC_URL" "$PUBLIC_URL" "$1" || return 1
  _stage="public-headers"
  _check_headers
}

# The live site's security headers must be the ones in utenat.config.ts: the content
# security policy and every entry of headers.other. Run after a deploy, and also when
# HEAD is already live, so re-running a deploy that failed here cannot pass by skipping it.
_check_headers() {
  [ -n "$PUBLIC_URL" ] || return 0
  local _h _want _got _drift=0 _resp
  _resp="$(curl -sI --max-time 10 "$PUBLIC_URL/" | tr -d '\r')"
  _hdr() { printf '%s\n' "$_resp" | grep -i "^$1:" | head -1 | sed 's/^[^:]*: //'; }
  _want="$(cfg headers.contentSecurityPolicy '')"
  [ -n "$_want" ] || { echo "  No content security policy in utenat.config.ts to check against."; return 1; }
  _got="$(_hdr Content-Security-Policy)"
  [ "$_got" = "$_want" ] || { echo "  Content-Security-Policy differs from utenat.config.ts"; echo "    live: $_got"; _drift=1; }
  while IFS="$(printf '\t')" read -r _h _want; do
    [ -n "$_h" ] || continue
    _got="$(_hdr "$_h")"
    [ "$_got" = "$_want" ] || { echo "  $_h differs: live '$_got', expected '$_want'"; _drift=1; }
  done <<EOF_HEADERS
$(node "$REPO_DIR/scripts/config-get.ts" --pairs headers.other 2> /dev/null || printf 'X-Config-Unreadable\tmissing')
EOF_HEADERS
  [ "$_drift" -eq 0 ] && echo "  Live security headers match utenat.config.ts."
  return "$_drift"
}

# ---------------------------------------------------------------------
# Rollback: point live at the release before the current one.
# ---------------------------------------------------------------------
if [ "$MODE" = "rollback" ]; then
  _stage="switch"
  _live="$(readlink "$LIVE" 2> /dev/null || true)"
  # The newest good release older than the live one: names start with a timestamp, and a
  # release that failed its checks ends in .failed (security audit 2026-11-28, R4).
  _prev="$(_good_releases | awk -v live="$_live" '$0 < live' | head -1 || true)"
  [ -n "$_prev" ] || { echo "ERROR: no earlier good release to roll back to."; exit 1; }
  echo "Rolling back: $(basename "$_live") -> $(basename "$_prev")"
  # Checked again before it goes back live. The commit it must report comes from its name
  # (timestamp-commit), not only from its own version.json, and its files must be there.
  _stage="release-check"
  _name_sha="${_prev##*-}"
  _file_sha="$(node -p "JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).commit" "$_prev/version.json" 2> /dev/null || true)"
  case "$_file_sha" in
    "$_name_sha"*) ;;
    *) echo "ERROR: $(basename "$_prev") reports commit '${_file_sha:0:12}', not $_name_sha. Not rolling back."; exit 1 ;;
  esac
  for _f in index.html 200.html version.json health.json manifest.webmanifest; do
    [ -s "$_prev/$_f" ] || { echo "ERROR: $(basename "$_prev") is missing $_f. Not rolling back."; exit 1; }
  done
  HOST=127.0.0.1 node scripts/serve-static.mjs "$_prev" "$CHECK_PORT" > /dev/null 2>&1 &
  _server_pid=$!
  _smoke "the rollback release on :$CHECK_PORT" "http://127.0.0.1:$CHECK_PORT" "$_file_sha"
  _stop_server
  _stage="switch"
  _swap "$_prev" "$LIVE"
  touch "$_prev"
  echo "Rolled back. Live: $(basename "$_prev")"
  exit 0
fi

SHA="$(git rev-parse HEAD)"
VERSION="$(node -p "require('$REPO_DIR/package.json').version")"
_live="$(readlink "$LIVE" 2> /dev/null || true)"
if [ "$FORCE" -eq 0 ] && [ -n "$_live" ] && [ "$(cat "$_live/version.json" 2> /dev/null | node -p 'JSON.parse(require("fs").readFileSync(0)).commit' 2> /dev/null || true)" = "$SHA" ]; then
  echo "${SHA:0:12} is already live ($(basename "$_live")). Use --force to rebuild it anyway."
  # Already live: re-running a deploy still runs every public check, so one that failed
  # there cannot pass by skipping it.
  _public_checks "$SHA" || exit 1
  exit 0
fi

# ---------------------------------------------------------------------
# 2. Build
# ---------------------------------------------------------------------
_stage="build"
echo "Building v$VERSION (${SHA:0:12})..."
export CI=1
# Corepack asks before its first download of pnpm; a Forge deploy cannot answer.
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
corepack pnpm install --frozen-lockfile
corepack pnpm generate
for f in index.html 200.html manifest.webmanifest icons/icon-192.png icons/icon-512.png icons/apple-touch-icon.png; do
  [ -s ".output/public/$f" ] || { echo "ERROR: the build has no $f."; exit 1; }
done

# ---------------------------------------------------------------------
# 3. Release
# ---------------------------------------------------------------------
_stage="release"
# Built under .pending and given its real name only after its checks pass, so a deploy
# that is killed part-way leaves nothing rollback could take for a good release.
_release_name="$RELEASES/$(date +%Y%m%dT%H%M%S)-${SHA:0:12}"
_new_release="$_release_name.pending"
cp -R .output/public "$_new_release"
printf '{"version":"%s","commit":"%s","built":"%s"}\n' "$VERSION" "$SHA" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$_new_release/version.json"

# ---------------------------------------------------------------------
# 4. Check the release before it goes live.
# ---------------------------------------------------------------------
_stage="release-check"
HOST=127.0.0.1 node scripts/serve-static.mjs "$_new_release" "$CHECK_PORT" > "$_new_release.check.log" 2>&1 &
_server_pid=$!
_smoke "the new release on :$CHECK_PORT" "http://127.0.0.1:$CHECK_PORT" "$SHA"
_stop_server
rm -f "$_new_release.check.log"
mv "$_new_release" "$_release_name"
_new_release="$_release_name"

# ---------------------------------------------------------------------
# 5. Go live.
# ---------------------------------------------------------------------
_stage="switch"
_swap "$_new_release" "$LIVE"
echo "Live: $(basename "$_new_release")"

# ---------------------------------------------------------------------
# 6. Public check through nginx.
# ---------------------------------------------------------------------
# The headers nginx sends must be the ones in utenat.config.ts; if not, the nginx config in
# Forge is out of date: paste deploy/nginx/utenat.conf (security audit 2026-11-28, R2).
_public_checks "$SHA" || exit 1

# ---------------------------------------------------------------------
# 7. Keep the newest releases (names start with a timestamp), never the live one.
# ---------------------------------------------------------------------
_stage="cleanup"
_live="$(readlink "$LIVE")"
{ _good_releases | tail -n +"$((KEEP + 1))"; _failed_releases | tail -n +3; } \
  | while read -r _old; do
      [ -z "$_old" ] || [ "$_old" = "$_live" ] && continue
      echo "Pruning $(basename "$_old")"
      rm -rf "$_old"
    done

echo ""
echo "Deployed Utenat v$VERSION (${SHA:0:12}): $(git log -1 --format=%s "$SHA")"
