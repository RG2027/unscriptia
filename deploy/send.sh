#!/usr/bin/env bash
# Runs on GitHub: sends backend and frontend of one commit to the server and starts them there.
#   send.sh <commit>     needs VPS_HOST VPS_USER VPS_PORT SSHPASS, ~/.ssh/known_hosts and a built web/dist
set -euo pipefail
BASE=/home/rahul/apps/unscriptia/backend     # must match UN_BASE and UN_FRONT in /etc/unscriptia-deploy.conf on the server
FRONT=/home/rahul/apps/unscriptia/frontend
cd "$(dirname "$0")/.."
[ -n "${VPS_HOST:-}" ] && [ -n "${VPS_USER:-}" ] && [ -n "${SSHPASS:-}" ] || { echo "::error::A secret is empty: VPS_HOST, VPS_USER or VPS_PASSWORD"; exit 1; }
[ -f web/dist/index.html ] || { echo "::error::The web app is not built"; exit 1; }
SSH="ssh -p ${VPS_PORT:-22} -o StrictHostKeyChecking=yes -o ConnectTimeout=20 -o ConnectionAttempts=6 -o ServerAliveInterval=15 -o ServerAliveCountMax=8"
ID=$(date -u +%Y%m%d%H%M%S)
echo "$1" >REVISION
echo "$1" >web/dist/REVISION

# The way to the server can be closed for some minutes. Then the first step waits and knocks again: nothing has happened yet, so nothing can happen twice.
PAUSE=${UN_PAUSE:-45}
for i in 1 2 3 4 5 6; do
  code=0
  # shellcheck disable=SC2086
  sshpass -e $SSH "$VPS_USER@$VPS_HOST" \
    "test -f /etc/unscriptia-deploy.conf || { echo 'Server is not set up yet: run deploy/setup_server.sh'; exit 1; }; mkdir -p $BASE/releases/$ID $FRONT/releases/$ID" || code=$?
  [ "$code" = 255 ] || break  # 255: ssh itself found no way
  echo "The server does not answer (try $i of 6)"
  [ "$i" -lt 6 ] || { echo "::error::The server did not answer for about 15 minutes. Nothing was changed, the old version is still running."; exit 1; }
  sleep "$PAUSE"
done
[ "$code" = 0 ] || exit "$code"

# The new version goes into its own folders; no file of the running version is touched.
# .env and the world are never sent: the server keeps its own.
send() { # from to [more rsync options]
  for i in 1 2 3; do
    sshpass -e rsync -rlpzc --delete --timeout=120 --exclude='/.env' --exclude='/.env.*' "${@:3}" \
      --link-dest=../../current/ -e "$SSH" "$1" "$VPS_USER@$VPS_HOST:$2/releases/$ID/" && return
    echo "rsync attempt $i failed, retrying..."; sleep 10
  done
  echo "::error::Files did not reach the server. The old version is still running."; exit 1
}
send ./ "$BASE" --exclude=/.git --exclude=/.github --exclude=/.venv --exclude=/.cache --exclude=/.ok --exclude=/web --exclude=/data --exclude=/docs \
  --exclude=/server/tests --exclude=__pycache__ --exclude=.pytest_cache --exclude='*.sqlite3*'
send web/dist/ "$FRONT"

# shellcheck disable=SC2086
sshpass -e $SSH "$VPS_USER@$VPS_HOST" "bash $BASE/releases/$ID/deploy/release.sh activate $ID"
