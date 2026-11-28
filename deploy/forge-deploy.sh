# Laravel Forge deploy script for utenat.com. Paste into the site's "Deploy Script".
#
# Builds the static site, copies it into a new release folder, and swaps the
# `live` symlink to it in one step, so visitors never see a half-written build.
# Set the Forge site's Web Directory to `/live`.
#
# Needs Node 24 on the server. pnpm comes from Corepack, pinned by the
# "packageManager" field in package.json, so no global pnpm install is needed.
set -euo pipefail

cd "$FORGE_SITE_PATH"
git pull origin "$FORGE_SITE_BRANCH"

corepack pnpm install --frozen-lockfile
corepack pnpm generate

release="releases/$(date +%Y%m%d%H%M%S)"
mkdir -p releases
cp -R .output/public "$release"
ln -sfn "$release" live.tmp && mv -Tf live.tmp live

# Keep the five newest releases.
ls -1dt releases/* | tail -n +6 | xargs -r rm -rf

echo "Deployed $release"
