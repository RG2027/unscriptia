#!/usr/bin/env bash
# Runs on GitHub: sends backend and frontend of one commit to the server and starts them there.
#   send.sh <commit>     needs VPS_HOST VPS_USER VPS_PORT SSHPASS, ~/.ssh/known_hosts and a built web/dist
set -euo pipefail
BASE=/home/rahul/apps/unscriptia/backend     # must match UN_BASE and UN_FRONT in /etc/unscriptia-deploy.conf on the server
FRONT=/home/rahul/apps/unscriptia/frontend
cd "$(dirname "$0")/.."
[ -n "${VPS_HOST:-}" ] && [ -n "${VPS_USER:-}" ] && [ -n "${SSHPASS:-}" ] || { echo "::error::A secret is empty: VPS_HOST, VPS_USER or VPS_PASSWORD"; exit 1; }
[ -f web/dist/index.html ] || { echo "::error::The web app is not built"; exit 1; }
SSH="ssh -p ${VPS_PORT:-22} -o StrictHostKeyChecking=yes -o ServerAliveInterval=15 -o ServerAliveCountMax=8"
ID=$(date -u +%Y%m%d%H%M%S)
echo "$1" >REVISION
echo "$1" >web/dist/REVISION

# Some machines of GitHub find no way to the server, however long they try, while others get in at once: mostly those that
# GitHub rents from Amazon (9 of 16, and 1 of 46 in its own data centres; Dec 2026). So this one knocks twice and then says so with code 75. Nothing has happened by then, and the workflow goes on with another machine.
code=0
# shellcheck disable=SC2086
sshpass -e $SSH -o ConnectTimeout=12 -o ConnectionAttempts=2 "$VPS_USER@$VPS_HOST" \
  "test -f /etc/unscriptia-deploy.conf || { echo 'Server is not set up yet: run deploy/setup_server.sh'; exit 1; }; mkdir -p $BASE/releases/$ID $FRONT/releases/$ID" || code=$?
if [ "$code" = 255 ]; then  # ssh itself failed
  site=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 https://unscriptia.com/api/health) || true
  if [ "$site" = 200 ]; then why="It opens the website, but the way for deploys (SSH) is closed for it"; else why="Neither the website nor SSH answers it"; fi
  echo "::notice::This machine of GitHub has no way to the server (above: what SSH says). $why. Nothing was changed, the old version is still running."; exit 75
fi
[ "$code" = 0 ] || exit "$code"

# The new version goes into its own folders; no file of the running version is touched.
# .env and the world are never sent: the server keeps its own.
send() { # from to [more rsync options]
  for i in 1 2 3; do
    sshpass -e rsync -rlpzc --delete --timeout=120 --exclude='/.env' --exclude='/.env.*' "${@:3}" \
      --link-dest=../../current/ -e "$SSH -o ConnectTimeout=20 -o ConnectionAttempts=6" "$1" "$VPS_USER@$VPS_HOST:$2/releases/$ID/" && return
    echo "rsync attempt $i failed, retrying..."; sleep 10
  done
  echo "::error::Files did not reach the server. The old version is still running."; exit 1
}
send ./ "$BASE" --exclude=/.git --exclude=/.github --exclude=/.venv --exclude=/.cache --exclude=/.ok --exclude=/web --exclude=/data --exclude=/docs \
  --exclude=/server/tests --exclude=__pycache__ --exclude=.pytest_cache --exclude='*.sqlite3*'
send web/dist/ "$FRONT"

# shellcheck disable=SC2086
sshpass -e $SSH -o ConnectTimeout=20 -o ConnectionAttempts=6 "$VPS_USER@$VPS_HOST" "bash $BASE/releases/$ID/deploy/release.sh activate $ID"
