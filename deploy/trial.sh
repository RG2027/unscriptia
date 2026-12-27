#!/usr/bin/env bash
# A full rehearsal on a throwaway Linux machine of GitHub:  sudo bash deploy/trial.sh <commit>     (web/dist must be built)
# Setup, deploys with the password login, bad versions, going back, HTTPS through nginx; all next to a stand-in for Dynavids.
set -euo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] && [ "$(id -u)" = 0 ] && [ ! -e /etc/unscriptia-deploy.conf ] && [ ! -e /home/rahul ] || { echo "Only for a throwaway machine of GitHub Actions."; exit 1; }
commit=$1 repo=$(cd "$(dirname "$0")/.." && pwd) work=$(mktemp -d) B=/home/rahul/apps/unscriptia/backend F=/home/rahul/apps/unscriptia/frontend
chmod 755 "$work"
ok() { echo "ok   $*"; }
fail() { echo "::error::$*"; journalctl -u unscriptia-api -n 40 --no-pager || true; tail -n 40 $B/logs/*.log || true; exit 1; }
same() { [ "$2" = "$3" ] || fail "$1: expected '$2', got '$3'"; ok "$1"; }

echo "== Dynavids and another site are here first"
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nginx openssh-server python3.12-venv sshpass rsync >/dev/null
useradd -m -s /bin/bash rahul
password=$(openssl rand -hex 12); echo "rahul:$password" | chpasswd
echo 'PasswordAuthentication yes' >/etc/ssh/sshd_config.d/00-trial.conf
systemctl restart ssh
sudo -u rahul mkdir -p /home/rahul/apps/dynavids/backend-live
sudo -u rahul /usr/bin/python3.12 -m venv /home/rahul/apps/env3.12
echo 'DV_API_PORT=8862' >/etc/dynavids-deploy.conf
printf '[Service]\nUser=rahul\nWorkingDirectory=/home/rahul/apps/dynavids/backend-live\nExecStart=/home/rahul/apps/env3.12/bin/python -m http.server 8862 --bind 127.0.0.1\n' >/etc/systemd/system/dynavids-api.service
systemctl daemon-reload; systemctl start dynavids-api
cert() { mkdir -p "$1"; openssl req -x509 -newkey rsa:2048 -nodes -days 2 -keyout "$1/privkey.pem" -out "$1/fullchain.pem" -subj "/CN=$2" -addext "subjectAltName=DNS:$2,DNS:www.$2" 2>/dev/null; }
cert "$work/other" other.test; cert "$work/ours" unscriptia.com
# Some machines of GitHub keep port 443 of another address of their own (127.0.0.2) for themselves. There the web server of this rehearsal takes 443 on the usual address only.
systemctl stop nginx || true
at=; if [ -n "$(ss -Hltn 'sport = :443')" ]; then at=127.0.0.1:; sed -i 's/listen 443 ssl/listen 127.0.0.1:443 ssl/' "$repo/deploy/nginx/https.conf"; echo "port 443 is held on $(ss -Hltn 'sport = :443' | awk '{print $4}' | xargs); using 127.0.0.1:443"; fi
cat >/etc/nginx/sites-available/other.conf <<END
server { listen 80; listen ${at}443 ssl; server_name other.test; ssl_certificate $work/other/fullchain.pem; ssl_certificate_key $work/other/privkey.pem; location / { return 200 "the other site"; } }
END
rm -f /etc/nginx/sites-enabled/default; ln -s /etc/nginx/sites-available/other.conf /etc/nginx/sites-enabled/other.conf
# On a fresh machine port 80 can still be held for a moment by the nginx that the installation started.
for try in 1 2 3 4 5; do
  systemctl reset-failed nginx || true
  systemctl restart nginx && break
  journalctl -u nginx -n 15 --no-pager || true; ss -ltnp 'sport = :80 or sport = :443' || true
  [ "$try" -lt 5 ] || { echo "::error::nginx of the practice machine does not start"; exit 1; }
  sleep 3
done
python3 -m http.server 8870 --bind 127.0.0.1 --directory "$work/ours" >/dev/null 2>&1 &
sleep 1
others() { find /etc/nginx /etc/systemd/system /etc/dynavids-deploy.conf /home/rahul/apps/env3.12 /home/rahul/apps/dynavids -type f ! -name '*unscriptia*' ! -name '*.pyc' -print0 | sort -z | xargs -0 sha256sum | sha256sum; }
ids() { systemctl show -p MainPID --value nginx dynavids-api | xargs; }
other_files=$(others) other_ids=$(ids)

echo "== setup before the domain leads here"
bash "$repo/deploy/setup_server.sh" | tee "$work/setup.txt"
grep -q 'NOT YET: unscriptia.com' "$work/setup.txt" || fail "setup must say that the domain is not ready"
same "a used port is left alone" UN_API_PORT=8871 "$(grep ^UN_API_PORT= /etc/unscriptia-deploy.conf)"
env_file=$(sha256sum $B/.env)
same ".env is private" "600 rahul" "$(stat -c '%a %U' $B/.env)"

echo "== first version, sent the way GitHub sends it"
export VPS_HOST=127.0.0.1 VPS_USER=rahul VPS_PORT=22 SSHPASS=$password HOME=/root
mkdir -p ~/.ssh; ssh-keyscan 127.0.0.1 2>/dev/null >~/.ssh/known_hosts
health() { curl -s --max-time 5 http://127.0.0.1:8871/api/health | python3 -c "import json, sys; print(json.load(sys.stdin)['$1'])"; }
revisions() { echo "$(cat $B/current/REVISION) $(cat $F/current/REVISION)"; }
bash "$repo/deploy/send.sh" "$commit"
same "the version that was sent runs" "$commit" "$(health version)"
same "backend and frontend are the same version" "$commit $commit" "$(revisions)"
same "it runs as rahul" rahul "$(ps -o user= -p "$(systemctl show -p MainPID --value unscriptia-api)" | xargs)"
same "it listens only inside the server" "127.0.0.1:8871" "$(ss -Hltn 'sport = :8871' | awk '{print $4}')"

echo "== setup again, now with HTTPS"
UN_CERT=$work/ours bash "$repo/deploy/setup_server.sh"
for _ in $(seq 60); do [ "$(health version 2>/dev/null || true)" != "$commit" ] || break; sleep 1; done
same ".env stays" "$env_file" "$(sha256sum $B/.env)"
web() { curl -sk --max-time 10 --resolve "$1:443:127.0.0.1" --resolve "$1:80:127.0.0.1" "${@:2}"; }
[[ $(web unscriptia.com https://unscriptia.com/) == *'id="root"'* ]] || fail "the page does not come through nginx"
ok "the page comes through nginx"
same "www leads to the domain" "301 https://unscriptia.com/x" "$(web www.unscriptia.com -o /dev/null -w '%{http_code} %{redirect_url}' https://www.unscriptia.com/x)"
same "http leads to https" "301 https://unscriptia.com/x" "$(web unscriptia.com -o /dev/null -w '%{http_code} %{redirect_url}' http://unscriptia.com/x)"
live=$(python3 - <<'END'
import socket, ssl
c = ssl.create_default_context(); c.check_hostname = False; c.verify_mode = ssl.CERT_NONE
s = c.wrap_socket(socket.create_connection(("127.0.0.1", 443), 10), server_hostname="unscriptia.com")
s.sendall(b"GET /ws HTTP/1.1\r\nHost: unscriptia.com\r\nOrigin: https://unscriptia.com\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n")
print(s.recv(4096).split()[1].decode())
END
)
same "the live connection opens" 101 "$live"

echo "== versions that do not work"
seq=$(health seq)
rsync -a --exclude=node_modules --exclude=/.git "$repo/" "$work/bad/"
bad_app=$work/bad/server/unscriptia/api/app.py
echo 'raise SystemExit("broken on purpose")' >>"$bad_app"
if bash "$work/bad/deploy/send.sh" "$(printf 'b%.0s' $(seq 40))"; then fail "a broken version was reported as good"; fi
same "it was stopped by the check on the separate port" "$commit" "$(health version)"
cp "$repo/server/unscriptia/api/app.py" "$bad_app"
echo 'if "18871" not in __import__("sys").argv: raise SystemExit("broken on the live port only")' >>"$bad_app"
sleep 1
if bash "$work/bad/deploy/send.sh" "$(printf 'c%.0s' $(seq 40))"; then fail "a version that is broken live was reported as good"; fi
same "the old version is back" "$commit" "$(health version)"
same "backend and frontend went back together" "$commit $commit" "$(revisions)"
[ "$(health seq)" -ge "$seq" ] || fail "the world lost events"
ok "the world is still there"

echo "== commands on the server"
release() { sudo -u rahul bash $B/current/deploy/release.sh "$@"; }
release status
release backup
[[ $(release make-admin nobody) == *"Nobody has that name"* ]] || fail "make-admin does not work"
bash "$repo/deploy/send.sh" "$(printf 'd%.0s' $(seq 40))"
release rollback
same "rollback" "$commit $commit" "$(revisions)"
release restart
same "restart keeps the version" "$commit" "$(health version)"
same "the other site still answers" "the other site" "$(web other.test https://other.test/)"
same "nginx and Dynavids were never restarted" "$other_ids" "$(ids)"
same "no file of another app changed" "$other_files" "$(others)"
echo "ALL OK"
