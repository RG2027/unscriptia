#!/usr/bin/env bash
# Runs on the server. GitHub Actions calls it on every deploy.
#   release.sh activate <id>     start a new release (check first, then backend and frontend together)
#   release.sh restart           restart the same code, e.g. after changing .env
#   release.sh rollback          go back to the previous release
#   release.sh status
#   release.sh backup            save an extra copy of the world now
#   release.sh make-admin <name> give a user the admin page
set -Eeuo pipefail
# shellcheck source=/dev/null
source /etc/unscriptia-deploy.conf   # UN_BASE UN_FRONT UN_VENV UN_PYTHON UN_USER UN_API_HOST UN_API_PORT UN_API_PREFIX UN_DOMAIN UNSCRIPTIA_*
CTL=/usr/local/sbin/unscriptia-ctl
say() { echo "==> $*" || true; }   # GitHub may be gone; the work goes on
die() { echo "::error::$*" || true; exit 1; }

if [ "$(id -un)" != "$UN_USER" ]; then
  [ "$(id -u)" = 0 ] || die "Run this script as $UN_USER, not as $(id -un)."
  [ "${1:-}" = activate ] && [[ "${2:-}" =~ ^[0-9]{14}$ ]] && chown -R "$UN_USER:" "$UN_BASE/releases/$2" "$UN_FRONT/releases/$2"
  exec runuser -u "$UN_USER" -- bash "$0" "$@"
fi
export PATH="/usr/local/bin:/usr/bin:/bin:$PATH" HOME; HOME=$(getent passwd "$UN_USER" | cut -d: -f6)
export UN_API_HOST UN_API_PORT UNSCRIPTIA_MODE UNSCRIPTIA_ORIGIN UNSCRIPTIA_DATA
cd "$UN_BASE"
LOGS=$UN_BASE/logs CHECK=$UN_BASE/.check ENVS=$UN_BASE/envs
world() { "$UN_PYTHON" -I "$1/deploy/world.py" "${@:2}"; }
current() { basename "$(readlink "$UN_BASE/current" 2>/dev/null || true)"; }
link() { ln -sfn "$1" "$2.new" && mv -T "$2.new" "$2"; }
point() { # backend, frontend and Python packages change together; the service reads them only when it starts
  link "releases/$1" "$UN_FRONT/current"
  link "$(readlink "$UN_BASE/releases/$1/.venv")" "$UN_VENV"
  link "releases/$1" "$UN_BASE/current"
}
get() { curl -s -m 6 -H "Host: $UN_DOMAIN" "http://127.0.0.1:$1$2" || true; }
good() { # port id: this very version answers, and its page and script come from the same version
  local health page script
  health=$(get "$1" "$UN_API_PREFIX/health")
  [[ $health == *'"ok":true'* && $health == *"\"version\":\"$(cat "$UN_BASE/releases/$2/REVISION")\""* ]] || return 1
  page=$(get "$1" /)
  [ "$page" = "$(cat "$UN_FRONT/releases/$2/index.html")" ] || return 1
  script=$(grep -oE '/assets/[^"]+\.js' <<<"$page" | head -n1 || true)
  [ -n "$script" ] && [ "$(curl -s -m 6 -o /dev/null -w '%{http_code}' -H "Host: $UN_DOMAIN" "http://127.0.0.1:$1$script" || true)" = 200 ]
}
wait_good() { # port id seconds pid(optional): it must come up, and then stay up
  local end=$((SECONDS + $3))
  until good "$1" "$2"; do
    [ $SECONDS -lt $end ] || return 1
    if [ -n "${4:-}" ] && ! kill -0 "$4" 2>/dev/null; then return 1; fi
    sleep 1
  done
  for _ in 1 2 3 4; do sleep 2; good "$1" "$2" || return 1; done
}

packages() { # sets the release's .venv. A changed list gets a new environment next to the old one, so going back always works
  local rel=$1 log=$2 hash env
  hash=$({ "$UN_PYTHON" -V; cat "$rel/server/requirements.txt"; } | sha256sum | cut -c1-16); env=$ENVS/$hash
  if [ ! -e "$env/.ready" ]; then
    say "Installing Python packages"
    rm -rf "$env"
    { "$UN_PYTHON" -I -m venv "$env" \
      && "$env/bin/python" -m pip --isolated install --disable-pip-version-check --no-cache-dir --require-hashes --only-binary :all: -r "$rel/server/requirements.txt" \
      && touch "$env/.ready"; } >>"$log" 2>&1 || die "Package install failed. The old version is still running. Log: $log"
  fi
  ln -sfn "$env" "$rel/.venv"
}

activate() {
  local id=$1 rel=$UN_BASE/releases/$1 front=$UN_FRONT/releases/$1 prev log=$LOGS/deploy-$1.log port=$((UN_API_PORT + 10000)) pid
  prev=$(current)
  [ -f "$rel/server/unscriptia/api/app.py" ] && [ -s "$rel/REVISION" ] && [ -f "$front/index.html" ] || die "Release $id is incomplete. The old version is still running."
  cmp -s "$rel/REVISION" "$front/REVISION" || die "Backend and frontend are not the same version. The old version is still running."
  grep -qE '^UNSCRIPTIA_SECRET=.{32,}' "$UN_BASE/.env" 2>/dev/null || die "$UN_BASE/.env has no UNSCRIPTIA_SECRET. Nothing was changed."
  [ "$(df -Pk "$UN_BASE" | awk 'NR==2 {print $4}')" -gt 2000000 ] || die "Less than 2 GB of disk space is free. Nothing was changed."

  # .env and the world stay on the server, outside the releases. The backend serves the frontend of its own release
  ln -sfn "$UN_BASE/.env" "$rel/.env"
  mkdir -p "$rel/web"; ln -sfn "$front" "$rel/web/dist"
  packages "$rel" "$log"
  cd "$rel"

  # Try the new code on a separate port first, with a private copy of the world. A failure here does not affect live
  say "Checking the new version on a separate port"
  (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null && die "Port $port, used only for the check, is taken by another program. Nothing was changed."
  .venv/bin/python -c 'import sys; sys.path.insert(0, "server"); import unscriptia.api.app; from unscriptia.models import llm; llm.lib()' >>"$log" 2>&1 \
    || die "The new code cannot be loaded: $(tail -n1 "$log" | cut -c1-200). The old version is still running. Log: $log"
  rm -rf "$CHECK"; mkdir -m 700 "$CHECK"
  world "$rel" for-check "$UNSCRIPTIA_DATA" "$CHECK" >>"$log" 2>&1 || die "The world could not be copied. The old version is still running. Log: $log"
  UNSCRIPTIA_DATA=$CHECK UNSCRIPTIA_REAL_WEATHER=0 UNSCRIPTIA_REAL_NEWS=0 UNSCRIPTIA_DECIDE_KEY='' UNSCRIPTIA_R2_ACCOUNT_ID='' UNSCRIPTIA_R2_ACCESS_KEY_ID='' UNSCRIPTIA_R2_SECRET_ACCESS_KEY='' UNSCRIPTIA_R2_BUCKET='' UNSCRIPTIA_R2_PUBLIC_URL='' nice -n 10 .venv/bin/python -m uvicorn unscriptia.api.app:create_app --factory --app-dir server --env-file .env \
    --host 127.0.0.1 --port $port --no-access-log --timeout-graceful-shutdown 5 >>"$log" 2>&1 9>&- & pid=$!
  # shellcheck disable=SC2064
  trap "kill $pid 2>/dev/null || true; wait $pid 2>/dev/null || true; rm -rf '$CHECK'" EXIT
  wait_good $port "$id" 120 $pid || die "The new version failed its check. The old version is still running. Log: $log"
  kill $pid; wait $pid 2>/dev/null || true
  rm -rf "$CHECK"; trap - EXIT

  if ! systemctl is-active -q unscriptia-api && (exec 3<>"/dev/tcp/127.0.0.1/$UN_API_PORT") 2>/dev/null; then
    die "The new version passed its check, but another program is using port $UN_API_PORT. Nothing was changed. Choose another port with setup_server.sh."
  fi

  say "Saving the world"
  world "$rel" save "$UNSCRIPTIA_DATA" >>"$log" 2>&1 || die "The backup failed. The old version is still running. Log: $log"

  say "Switching backend and frontend to the new version"
  cd "$UN_BASE"; point "$id"
  sudo -n $CTL api-restart || true
  if ! wait_good "$UN_API_PORT" "$id" 90 || ! systemctl is-active -q unscriptia-api; then
    back "$prev" "$rel"; die "The new version did not run correctly on the live port. $STATE To inspect: sudo journalctl -u unscriptia-api -n 50"
  fi
  touch "$rel/.ok"; prune
  say "Deploy complete: release $id, commit $(cut -c1-7 "$rel/REVISION")"
}
back() { # put the previous release back; sets STATE
  if [ -z "$1" ]; then
    sudo -n $CTL api-stop || true; rm -f "$UN_BASE/current" "$UN_FRONT/current" "$UN_VENV"
    STATE="This was the first deploy, so there is no previous release to go back to. The service is stopped."; return
  fi
  point "$1"; sudo -n $CTL api-restart || true
  if wait_good "$UN_API_PORT" "$1" 90; then STATE="The old version is running again."; return; fi
  # The new version may have written something that the old one cannot read
  sudo -n $CTL api-stop || true
  world "$2" restore "$UNSCRIPTIA_DATA" || true
  sudo -n $CTL api-restart || true
  if wait_good "$UN_API_PORT" "$1" 90; then STATE="The old version is running again, with the world saved just before this deploy."
  else STATE="Warning: the old version is not responding either."; fi
}
prune() { # keep the last 5 good releases of both folders, and the Python environments they use
  local r e keep; keep=$(cd "$UN_BASE/releases" && ls -d ./*/.ok | cut -d/ -f2 | sort -r | head -n5)
  for r in "$UN_BASE"/releases/* "$UN_FRONT"/releases/*; do
    # A newer number is a version that is being sent right now
    grep -qx "$(basename "$r")" <<<"$keep" || [[ "$(basename "$r")" > "$(current)" ]] || rm -rf "$r"
  done
  for e in "$ENVS"/*; do
    readlink "$UN_BASE"/releases/*/.venv | grep -xF "$e" >/dev/null || rm -rf "$e"
  done
  find "$LOGS" -name 'deploy-*.log' -mtime +60 -delete
}
previous() { # last good release with a different commit
  local r c; c=$(current)
  for r in $(cd "$UN_BASE/releases" && ls -d ./*/.ok | cut -d/ -f2 | sort -r); do
    [[ "$r" < "$c" ]] && ! cmp -s "$UN_BASE/releases/$r/REVISION" "$UN_BASE/releases/$c/REVISION" && { echo "$r"; return; }
  done
}
clone() { # new release number for the same code, backend and frontend
  local id; id=$(date -u +%Y%m%d%H%M%S)
  cp -al "$UN_BASE/releases/$1" "$UN_BASE/releases/$id"; rm -f "$UN_BASE/releases/$id/.ok"
  cp -al "$UN_FRONT/releases/$1" "$UN_FRONT/releases/$id"; echo "$id"
}

case "${1:-}" in
  activate|restart|rollback)
    trap '' HUP PIPE   # a lost connection must not leave a deploy half done
    mkdir -p "$LOGS" "$ENVS"
    exec 9>"$UN_BASE/.lock"; flock -n 9 || die "Another deploy is running." ;;
esac
case "${1:-}" in
  activate) [[ "${2:-}" =~ ^[0-9]{14}$ ]] || die "Invalid release id."; activate "$2" ;;
  restart)  [ -n "$(current)" ] || die "No release is active."; activate "$(clone "$(current)")" ;;
  rollback) [ -n "$(current)" ] && old=$(previous) && [ -n "$old" ] || die "There is no previous good release to go back to."; activate "$(clone "$old")" ;;
  status)   id=$(current); echo "Active release: ${id:-none}"; sudo -n $CTL status
            if [ -n "$id" ] && good "$UN_API_PORT" "$id"; then echo "Healthy: backend and frontend are commit $(cut -c1-7 "releases/$id/REVISION")"
            else echo "NOT healthy"; exit 1; fi ;;
  backup)     world "$UN_BASE/current" backup "$UNSCRIPTIA_DATA" ;;
  make-admin) [ -n "${2:-}" ] || die "Give the user name."; world "$UN_BASE/current" make-admin "$UNSCRIPTIA_DATA" "$2" ;;
  *) sed -n 2,8p "$0"; exit 2 ;;
esac
