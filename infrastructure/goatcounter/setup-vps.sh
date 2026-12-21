#!/bin/bash
# Install or update GoatCounter on the VPS for jordanhardee.com and Biblio.
# Runs as root on the VPS. Start it from the Mac with install-from-mac.sh,
# which copies the prebuilt GoatCounter binary and these files to
# /root/goatcounter-install first. Nothing is built on the VPS.
# Safe to run again: existing counts, sites and the password are kept.
set -euo pipefail
umask 077
cd /

SRC=/root/goatcounter-install
HOME_STATS=stats.jordanhardee.com
BIBLIO_STATS=biblio-stats.jordanhardee.com
LOGIN=${GOATCOUNTER_LOGIN:-admin@jordanhardee.com}
DATA=/var/lib/goatcounter
PUBLIC=/var/lib/goatcounter-public
DB="$DATA/db.sqlite3"
DBURL="sqlite+$DB?_secure_delete=on"
HELPER=/usr/local/lib/goatcounter/goatcounter-helper.py
CADDYFILE=/etc/caddy/Caddyfile
BACKUP="/etc/caddy/Caddyfile.before-goatcounter-$(date +%Y%m%d-%H%M%S)"
gc() { runuser -u goatcounter -- /usr/local/bin/goatcounter "$@"; }
check() { curl -fsS --max-time 10 --resolve "$1:443:127.0.0.1" "https://$1$2"; }

echo "1/7 Checking DNS..."
want=$(getent ahostsv4 biblio.jordanhardee.com | awk '{print $1}' | sort -u | tr '\n' ' ')
missing=""
for host in $HOME_STATS $BIBLIO_STATS; do
  got=$(getent ahostsv4 "$host" | awk '{print $1}' | sort -u | tr '\n' ' ' || true)
  [ -n "$got" ] && [ "$got" = "$want" ] || missing="$missing $host"
done
if [ -n "$missing" ]; then
  echo "These names don't point at this server yet:$missing"
  echo "Add a CNAME record for each one with the target biblio.jordanhardee.com"
  echo "(or an A record for ${want:-the address of this server}), wait a few minutes, then run this again."
  echo "Nothing was changed."
  exit 1
fi

echo "2/7 Installing GoatCounter $("$SRC/goatcounter" version | cut -d';' -f1)..."
id goatcounter >/dev/null 2>&1 || useradd --system --user-group --home-dir "$DATA" --shell /usr/sbin/nologin goatcounter
install -d -m 700 -o goatcounter -g goatcounter "$DATA"
install -d -m 755 -o goatcounter -g goatcounter "$PUBLIC"
install -m 755 "$SRC/goatcounter" /usr/local/bin/goatcounter.new
mv /usr/local/bin/goatcounter.new /usr/local/bin/goatcounter
install -D -m 755 "$SRC/goatcounter-helper.py" "$HELPER"

echo "3/7 Creating the two sites (if they don't exist yet)..."
systemctl stop goatcounter 2>/dev/null || true
PASSWORD=""
if ! gc db show site -db "$DBURL" -find "$HOME_STATS" >/dev/null 2>&1; then
  PASSWORD=$(head -c 24 /dev/urandom | base64 | tr -d '/+=' | cut -c1-24)
  gc db create site -createdb -db "$DBURL" -vhost "$HOME_STATS" -user.email "$LOGIN" -user.password "$PASSWORD" >/dev/null
fi
if ! gc db show site -db "$DBURL" -find "$BIBLIO_STATS" >/dev/null 2>&1; then
  gc db create site -db "$DBURL" -vhost "$BIBLIO_STATS" -link "$HOME_STATS" >/dev/null
fi
# Also keep per-visit rows (a random session ID, page, country, browser and
# time; never an IP address) so visitors can be counted once a day across
# pages, not once per page. Settings are cached, so this runs while stopped.
runuser -u goatcounter -- python3 - "$DB" "$HOME_STATS" "$BIBLIO_STATS" <<'PY'
import sqlite3, sys
c = sqlite3.connect(sys.argv[1])
c.execute("update sites set settings = json_set(settings, '$.collect', "
          "json_extract(settings, '$.collect') | 256) where cname in (?, ?)", sys.argv[2:4])
c.commit()
PY
chown goatcounter:goatcounter "$DATA"/db.sqlite3*
chmod 600 "$DATA"/db.sqlite3*

echo "4/7 Starting GoatCounter as the unprivileged goatcounter user (localhost only)..."
cat > /etc/systemd/system/goatcounter.service <<UNIT
[Unit]
Description=GoatCounter web analytics (no cookies, no IP addresses stored)
After=network.target

[Service]
User=goatcounter
Group=goatcounter
WorkingDirectory=$DATA
ExecStart=/usr/local/bin/goatcounter serve -listen 127.0.0.1:8081 -tls http -automigrate -db $DBURL -email-from goatcounter@$HOME_STATS
# GoatCounter saves open sessions (IP + browser keys) on shutdown; delete them.
ExecStopPost=/usr/bin/python3 $HELPER --db $DB scrub
Restart=on-failure
RestartSec=5
UMask=0077
MemoryMax=300M
NoNewPrivileges=yes
CapabilityBoundingSet=
AmbientCapabilities=
ProtectSystem=strict
ReadWritePaths=$DATA
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectKernelLogs=yes
ProtectControlGroups=yes
ProtectClock=yes
ProtectHostname=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictNamespaces=yes
RestrictRealtime=yes
RestrictSUIDSGID=yes
LockPersonality=yes
SystemCallArchitectures=native
SystemCallFilter=@system-service
IPAddressDeny=any
IPAddressAllow=localhost

[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/goatcounter-export.service <<UNIT
[Unit]
Description=Publish GoatCounter visitor totals and countries
After=goatcounter.service

[Service]
Type=oneshot
User=goatcounter
Group=goatcounter
Nice=10
ExecStart=/usr/bin/python3 $HELPER --db $DB export --out $PUBLIC --site home=$HOME_STATS --site biblio=$BIBLIO_STATS
NoNewPrivileges=yes
CapabilityBoundingSet=
ProtectSystem=strict
ReadWritePaths=$DATA $PUBLIC
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
PrivateNetwork=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictNamespaces=yes
LockPersonality=yes
UNIT
cat > /etc/systemd/system/goatcounter-export.timer <<'UNIT'
[Unit]
Description=Publish GoatCounter visitor totals every 5 minutes

[Timer]
OnBootSec=2min
OnCalendar=*:0/5
Persistent=true

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable goatcounter.service >/dev/null 2>&1
systemctl restart goatcounter.service
ok=0
for i in $(seq 1 30); do
  curl -fs -o /dev/null -H "Host: $HOME_STATS" http://127.0.0.1:8081/count.js && ok=1 && break
  sleep 1
done
if [ $ok != 1 ]; then
  echo "GoatCounter did not start:"; journalctl -u goatcounter -n 30 --no-pager
  echo "Caddy and the old counters were not changed. Send this output to Claude."; exit 1
fi
systemctl start goatcounter-export.service
systemctl enable --now goatcounter-export.timer >/dev/null 2>&1
ls "$PUBLIC/home/visitors.json" "$PUBLIC/biblio/visitors.json" >/dev/null

echo "5/7 Pointing Caddy at it (backup: $BACKUP)..."
cp -p "$CADDYFILE" "$BACKUP"
restore() {
  cp -p "$BACKUP" "$CADDYFILE"; systemctl reload caddy || true
  echo "$1"
  echo "The old Caddy config was put back, so both sites and the old counters work as before."
  echo "GoatCounter is installed but not reachable from outside. Send this output to Claude."; exit 1
}
python3 "$SRC/caddy_edit.py" "$CADDYFILE" || restore "Could not edit the Caddyfile."
caddy validate --config "$CADDYFILE" --adapter caddyfile >/dev/null 2>&1 || restore "Caddy rejected the new config."
systemctl reload caddy || restore "Caddy did not reload."

echo "6/7 Checking from the outside (HTTPS certificates can take a minute)..."
check biblio.jordanhardee.com / >/dev/null || restore "Biblio stopped answering."
for host in $HOME_STATS $BIBLIO_STATS; do
  ok=0
  for i in $(seq 1 24); do check "$host" /count.js >/dev/null 2>&1 && ok=1 && break; sleep 5; done
  [ $ok = 1 ] || restore "https://$host did not answer within 2 minutes."
done
[[ "$(check biblio.jordanhardee.com /visitors.json || true)" == *'"total"'* ]] || restore "Biblio's visitors.json is not being served."
[[ "$(check "$HOME_STATS" /visitors.json || true)" == *'"total"'* ]] || restore "jordanhardee.com's visitors.json is not being served."

echo "7/7 Retiring the old visitor counters..."
mkdir -p /root/old-visitor-counters
curl -fs --max-time 5 http://127.0.0.1:8787/api/visits > /root/old-visitor-counters/jordanhardee-final.json 2>/dev/null || rm -f /root/old-visitor-counters/jordanhardee-final.json
[ -f /var/www/biblio/visitors.json ] && mv /var/www/biblio/visitors.json /root/old-visitor-counters/biblio-final.json
for unit in jordanhardee-visitors.service biblio-visitors.timer biblio-visitors.service; do
  systemctl disable --now "$unit" >/dev/null 2>&1 || true
  rm -f "/etc/systemd/system/$unit"
done
systemctl daemon-reload
rm -f /usr/local/bin/jordanhardee-visitor-counter /usr/local/bin/biblio-visitor-counter
# The old data held hashed IP addresses (Biblio's log) and hashed session IDs;
# only the final totals above are kept.
rm -rf /var/lib/biblio-visitors /var/lib/private/jordanhardee-visitors /var/lib/jordanhardee-visitors
rm -f /var/log/caddy/biblio-access*.log*
rm -rf "$SRC"

echo
echo "Done. GoatCounter is live."
echo "  jordanhardee.com dashboard: https://$HOME_STATS"
echo "  Biblio dashboard:           https://$BIBLIO_STATS  (or use the site switcher at the top)"
if [ -n "$PASSWORD" ]; then
  echo
  echo "  Log in with:  $LOGIN"
  echo "  Password:     $PASSWORD"
  echo "  Save this password in your password manager now. It is not stored anywhere else."
  echo "  Then turn on two-factor login under your user menu > Password & MFA."
fi
echo "Old counter totals were saved in /root/old-visitor-counters on the VPS."
