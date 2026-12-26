#!/usr/bin/env bash
# shellcheck disable=SC2034
# Run once on the server. Safe to run again: it keeps what was set before and applies what you change.
#   sudo UN_EMAIL=you@example.com bash deploy/setup_server.sh
# Pass any other value that differs on the same line:
#   UN_EMAIL     for the HTTPS certificate; giving it accepts the terms of Let's Encrypt. Not needed if certbot has an account here
#   UN_DOMAIN    default unscriptia.com; www.<domain> leads to it
#   UN_API_PORT  default: 8870 if it is free, otherwise the next free one. Never 8862
#   UN_PYTHON    default: the Python 3.12 of this server
#   UN_CERT      folder with fullchain.pem and privkey.pem, to use instead of Let's Encrypt
#   UN_USER      default rahul (GitHub's VPS_USER must be this user or root)
# It adds only things with the name "unscriptia". It installs no system packages and changes no file, service
# or Python environment of Dynavids or another app. nginx is reloaded, never restarted.
set -euo pipefail
umask 022
CONF=/etc/unscriptia-deploy.conf
SITE=zz-unscriptia.conf   # the last name in the folder, so it never becomes the default site of nginx
WEBROOT=/var/www/unscriptia-certificate
here=$(cd "$(dirname "$0")" && pwd)
bad() { echo "Stopped: $*" >&2; exit 1; }
say() { echo "- $*"; }
was() { [ ! -f $CONF ] || sed -n "s/^$1=//p" $CONF | tail -n1; }
[ "$(id -u)" = 0 ] || bad "run it with sudo"

# --- look first, change nothing ---
UN_USER=${UN_USER:-$(was UN_USER)};     UN_USER=${UN_USER:-rahul}
UN_BASE=${UN_BASE:-$(was UN_BASE)};     UN_BASE=${UN_BASE:-/home/rahul/apps/unscriptia/backend}     # if you change these two, change them in deploy/send.sh too
UN_FRONT=${UN_FRONT:-$(was UN_FRONT)};  UN_FRONT=${UN_FRONT:-/home/rahul/apps/unscriptia/frontend}
UN_DOMAIN=${UN_DOMAIN:-$(was UN_DOMAIN)}; UN_DOMAIN=${UN_DOMAIN:-unscriptia.com}
UN_CERT=${UN_CERT:-$(was UN_CERT)}
UN_PYTHON=${UN_PYTHON:-$(was UN_PYTHON)}
UN_EMAIL=${UN_EMAIL:-}
UN_VENV=$UN_BASE/env3.12
UN_API_HOST=127.0.0.1
UN_API_PREFIX=/api
UNSCRIPTIA_MODE=public
UNSCRIPTIA_ORIGIN=https://$UN_DOMAIN
UNSCRIPTIA_DATA=$UN_BASE/data

for f in release.sh world.py unscriptia-ctl systemd/unscriptia-api.service nginx/http.conf nginx/https.conf; do [ -f "$here/$f" ] || bad "the file $f is missing next to setup_server.sh"; done
id "$UN_USER" >/dev/null 2>&1 || bad "user $UN_USER does not exist"
for v in "$UN_BASE" "$UN_FRONT" ${UN_CERT:+"$UN_CERT"}; do [[ "$v" =~ ^/[A-Za-z0-9._/-]+$ ]] || bad "a full path without spaces and special characters is needed: $v"; done
for b in rsync curl flock visudo runuser systemctl nginx ss openssl getent; do command -v $b >/dev/null || bad "$b is not installed"; done
[[ $UN_DOMAIN =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || bad "this is not a domain name: $UN_DOMAIN"
[[ $UN_DOMAIN != www.* ]] || bad "give the domain without www."

if [ -z "$UN_PYTHON" ]; then
  for p in /usr/bin/python3.12 /usr/local/bin/python3.12; do [ ! -x $p ] || { UN_PYTHON=$p; break; }; done
fi
if [ -z "$UN_PYTHON" ] && [ -x /home/rahul/apps/env3.12/bin/python ]; then   # the Python that env3.12 was made from; that environment itself is only asked
  UN_PYTHON=$(/home/rahul/apps/env3.12/bin/python -I -B -c 'import os, sys; print(os.path.realpath(sys._base_executable))' 2>/dev/null || true)
fi
[ -n "$UN_PYTHON" ] || bad "Python 3.12 was not found. On Ubuntu 24.04: sudo apt install python3.12 python3.12-venv"
[[ $UN_PYTHON =~ ^/[A-Za-z0-9._/-]+$ ]] || bad "UN_PYTHON needs a full path"
as_user() { runuser -u "$UN_USER" -- "$@"; }
as_user "$UN_PYTHON" -I -B -c 'import sys; sys.exit(sys.version_info[:2] != (3, 12))' || bad "$UN_PYTHON is not Python 3.12, or $UN_USER cannot run it"
as_user "$UN_PYTHON" -I -B -c 'import sys; sys.exit(sys.prefix != sys.base_prefix)' || bad "$UN_PYTHON is the environment of another app. Unscriptia makes its own from the Python of the system"
as_user "$UN_PYTHON" -I -B -c 'import venv, ensurepip' 2>/dev/null || bad "$UN_PYTHON cannot make an environment. On Ubuntu: sudo apt install python3.12-venv"

if [ ! -e $CONF ]; then
  for p in /etc/systemd/system/unscriptia-api.service /usr/local/sbin/unscriptia-ctl /etc/sudoers.d/unscriptia-deploy; do
    [ ! -e $p ] || bad "$p already exists and was not changed. Check it first"
  done
  for d in "$UN_BASE" "$UN_FRONT"; do
    [ ! -e "$d" ] || [ -z "$(find "$d" -mindepth 1 -maxdepth 1 ! -name .env ! -name data -print -quit)" ] || bad "$d already has files in it and was not changed. Check it first"
  done
fi
[ ! -e "$UNSCRIPTIA_DATA/world.sqlite3" ] || grep -qE '^UNSCRIPTIA_SECRET=.{32,}' "$UN_BASE/.env" 2>/dev/null \
  || bad "there is a world in $UNSCRIPTIA_DATA but $UN_BASE/.env has no UNSCRIPTIA_SECRET. Put your copy of .env back first: a new secret makes the saved AI keys unreadable"

busy() { [ -n "$(ss -Hltn "sport = :$1")" ]; }
old_port=$(was UN_API_PORT)
UN_API_PORT=${UN_API_PORT:-$old_port}
if [ -z "$UN_API_PORT" ]; then
  for p in $(seq 8870 8899); do busy "$p" || busy $((p + 10000)) || { UN_API_PORT=$p; break; }; done
  [ -n "$UN_API_PORT" ] || bad "no free port from 8870 to 8899. Choose one with UN_API_PORT"
fi
[[ $UN_API_PORT =~ ^[0-9]{4,5}$ ]] && [ "$UN_API_PORT" -ge 1024 ] && [ "$UN_API_PORT" -le 55535 ] || bad "UN_API_PORT needs a number from 1024 to 55535"
[ "$UN_API_PORT" != 8862 ] || bad "port 8862 belongs to the Dynavids API, also while that is stopped"
[ "$UN_API_PORT" = "$old_port" ] || ! busy "$UN_API_PORT" || bad "port $UN_API_PORT is used by another program"

nginx -t 2>/dev/null || bad "the nginx settings of this server already have an error (see: sudo nginx -t). Correct that first; nothing was changed"
nginx_text=$(nginx -T 2>/dev/null)
names=$(awk -v own="$SITE" '/^# configuration file /{ other = index($0, own) == 0 } other && $1 == "server_name"' <<<"$nginx_text" | tr -s ' \t;' '\n')
if grep -qxF -e "$UN_DOMAIN" -e "www.$UN_DOMAIN" <<<"$names"; then bad "another nginx site already uses $UN_DOMAIN. Nothing was changed"; fi
[ -z "$UN_CERT" ] || { [ -f "$UN_CERT/fullchain.pem" ] && [ -f "$UN_CERT/privkey.pem" ]; } || bad "$UN_CERT has no fullchain.pem and privkey.pem"

# --- settings first, so that a second run knows what is its own; then folders and .env ---
unit=/etc/systemd/system/unscriptia-api.service
before=$(cat $CONF $unit 2>/dev/null | sha256sum || true)
{ for k in UN_BASE UN_FRONT UN_VENV UN_PYTHON UN_USER UN_API_HOST UN_API_PORT UN_API_PREFIX UN_DOMAIN UN_CERT UNSCRIPTIA_MODE UNSCRIPTIA_ORIGIN UNSCRIPTIA_DATA; do echo "$k=${!k}"; done; } >$CONF.new
chmod 644 $CONF.new; mv $CONF.new $CONF

group=$(id -gn "$UN_USER")
for d in "$(dirname "$UN_BASE")" "$(dirname "$UN_FRONT")"; do [ -d "$d" ] || install -d -o "$UN_USER" -g "$group" "$d"; done
install -d -o "$UN_USER" -g "$group" "$UN_BASE" "$UN_BASE/releases" "$UN_BASE/envs" "$UN_BASE/logs" "$UN_FRONT" "$UN_FRONT/releases"
install -d -m 700 -o "$UN_USER" -g "$group" "$UNSCRIPTIA_DATA"
if ! grep -qE '^UNSCRIPTIA_SECRET=.{32,}' "$UN_BASE/.env" 2>/dev/null; then
  (umask 077; { [ ! -f "$UN_BASE/.env" ] || sed '/^UNSCRIPTIA_SECRET=/d' "$UN_BASE/.env"; echo "UNSCRIPTIA_SECRET=$(openssl rand -hex 32)"; } >"$UN_BASE/.env.new")
  mv "$UN_BASE/.env.new" "$UN_BASE/.env"
  say "A new secret key is in $UN_BASE/.env. Keep a copy somewhere safe: without it the saved AI keys cannot be read"
fi
chown "$UN_USER:$group" "$UN_BASE/.env"; chmod 600 "$UN_BASE/.env"

# --- the service, and the one right of the deploy user ---
sed -e "s#/home/rahul/apps/unscriptia/backend#$UN_BASE#g" -e "s#^User=.*#User=$UN_USER#" "$here/systemd/unscriptia-api.service" >$unit
install -m 755 -o root -g root "$here/unscriptia-ctl" /usr/local/sbin/unscriptia-ctl
echo "$UN_USER ALL=(root) NOPASSWD: /usr/local/sbin/unscriptia-ctl" >/etc/sudoers.d/.unscriptia-deploy.new
visudo -cqf /etc/sudoers.d/.unscriptia-deploy.new
chmod 440 /etc/sudoers.d/.unscriptia-deploy.new; mv /etc/sudoers.d/.unscriptia-deploy.new /etc/sudoers.d/unscriptia-deploy
systemctl daemon-reload
if [ ! -e "$UN_BASE/current" ]; then say "The service unscriptia-api is ready. It starts with the first version that GitHub sends"
elif [ "$before" != "$(cat $CONF $unit | sha256sum)" ]; then systemctl restart unscriptia-api; say "Unscriptia was restarted with the changed settings"; fi

# --- nginx and HTTPS ---
if [ -d /etc/nginx/sites-available ] && grep -qE '^[[:space:]]*include[[:space:]].*sites-enabled/\*' <<<"$nginx_text"; then
  file=/etc/nginx/sites-available/$SITE link=/etc/nginx/sites-enabled/$SITE
else
  file=/etc/nginx/conf.d/$SITE link=''
fi
site() { # site CERTIFICATE_FOLDER: writes our own site, and takes it back if nginx does not accept it
  local text old=''
  text=$(cat "$here/nginx/http.conf"; [ -z "$1" ] || cat "$here/nginx/https.conf")
  text=$(sed -e "s|@DOMAIN@|$UN_DOMAIN|g" -e "s|@PORT@|$UN_API_PORT|g" -e "s|@CERT@|$1|g" <<<"$text")
  [ -e /proc/net/if_inet6 ] || text=$(grep -vF '[::]' <<<"$text")
  [ ! -f "$file" ] || old=$(cat "$file")
  printf '%s\n' "$text" >"$file"
  [ -z "$link" ] || ln -sfn "$file" "$link"
  if ! nginx -t; then
    if [ -n "$old" ]; then printf '%s\n' "$old" >"$file"; else rm -f "$file" ${link:+"$link"}; fi
    bad "nginx does not accept the new site. It was taken back; the other sites run on unchanged"
  fi
  systemctl reload nginx
}
covers() { [[ $(openssl x509 -in "$1/fullchain.pem" -noout -checkhost "$2") == *"does match"* ]]; }
fits() { openssl x509 -in "$1/fullchain.pem" -noout -checkend 0 >/dev/null 2>&1 && covers "$1" "$UN_DOMAIN" && covers "$1" "www.$UN_DOMAIN"; }
leads_here() { # does this name lead to this server?
  local a mine
  mine=" $(hostname -I) "
  a=$(getent ahostsv4 "$1" | awk '{ print $1; exit }') || true
  [ -n "$a" ] && [[ $mine == *" $a "* ]]
}
https=no issued=/etc/letsencrypt/live/unscriptia
if [ -n "$UN_CERT" ]; then
  fits "$UN_CERT" || bad "the certificate in $UN_CERT is not valid for $UN_DOMAIN and www.$UN_DOMAIN"
  site "$UN_CERT"; https=yes
elif [ -f $issued/fullchain.pem ] && fits $issued; then
  site $issued; https=yes
elif ! leads_here "$UN_DOMAIN" || ! leads_here "www.$UN_DOMAIN"; then
  say "NOT YET: $UN_DOMAIN and www.$UN_DOMAIN do not both lead to this server. Set both DNS records, wait, and run this command again"
elif ! command -v certbot >/dev/null; then
  say "NOT YET: certbot is missing. Install it (sudo apt install certbot) and run this command again"
else
  install -d -m 755 $WEBROOT
  site ''
  account=()
  [ -z "$UN_EMAIL" ] || account=(--agree-tos --no-eff-email --email "$UN_EMAIL")
  if [ -z "$UN_EMAIL" ] && [ -z "$(find /etc/letsencrypt/accounts -name regr.json 2>/dev/null)" ]; then
    say "NOT YET: certbot has no account on this server. Run this command again with UN_EMAIL=you@example.com"
  elif certbot certonly --non-interactive --webroot -w $WEBROOT --cert-name unscriptia --keep-until-expiring --renew-with-new-domains \
      -d "$UN_DOMAIN" -d "www.$UN_DOMAIN" --deploy-hook "systemctl reload nginx" ${account[@]+"${account[@]}"}; then
    site $issued; https=yes
  else
    say "NOT YET: Let's Encrypt gave no certificate (reason above). Correct it and run this command again"
  fi
fi
[ $https = no ] || say "HTTPS is ready for $UN_DOMAIN. www.$UN_DOMAIN leads to it"
cat <<END
Setup complete. Settings: $CONF
  Backend   $UN_BASE
  Frontend  $UN_FRONT
  World     $UNSCRIPTIA_DATA
  .env      $UN_BASE/.env
  Address   $UN_API_HOST:$UN_API_PORT (only nginx reaches it)
END
