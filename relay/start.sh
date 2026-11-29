#!/usr/bin/env bash
# Starts the relay on the droplet, as a Forge daemon: `bash relay/start.sh` (docs/LINK.md).
# A daemon is started without a login shell, so it finds Node through nvm itself.
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1
REPO="$(pwd -P)"

export HOME="${HOME:-$(eval echo "~$(id -un)")}"
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh" --no-use > /dev/null 2>&1
  nvm use > /dev/null 2>&1
fi

WANT="$(tr -dc '0-9' < .nvmrc)"
NODE="$(command -v node)"
if [ -z "$NODE" ] || [ "$("$NODE" --version | grep -oE '[0-9]+' | head -1)" != "$WANT" ]; then
  echo "The relay needs Node $WANT: run \`nvm install $WANT\` as this user."
  exit 1
fi

# If it crashed, a core file would hold its memory. None is written.
ulimit -c 0
# It may read the files in relay/ and the settings, write no file, and start no other program.
exec "$NODE" --permission --allow-fs-read="$REPO/relay/*" --allow-fs-read="$REPO/utenat.config.ts" --allow-fs-read="$REPO/package.json" relay/server.ts
