#!/bin/bash
# Install or update the jordanhardee.com chat server (Ergo IRC, WebSocket only)
# on the VPS. IONOS confirmed in writing (December 2026) that a small personal
# IRC server with public and invite-only rooms is allowed on the VPS plan, as
# long as it isn't branded as an IONOS service. irc.jordanhardee.com needs a
# DNS A record pointing at the VPS.
#
# Run from the Mac, pinned to a commit you've reviewed:
#   C=<commit>; curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/$C/infrastructure/irc/setup-vps.sh | ssh root@100.96.43.17 "bash -s -- $C"
# Safe to run again: it keeps registered nicknames and channels.
set -euo pipefail
REF="${1:-master}"
case "$REF" in *[!A-Za-z0-9._/-]*|"") echo "Invalid commit or branch: $REF" >&2; exit 1;; esac
CONFIGURE="https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/$REF/infrastructure/irc/configure.py"
# Ergo release, pinned with the SHA-256 published in its checksums file.
VERSION=2.19.1
TARBALL="ergo-$VERSION-linux-x86_64.tar.gz"
SHA256=c275f2de8e8eb074c38707136392290172400b5b78616cb9f660351527924b47
SVC=jordanhardee-irc
APP_DIR=/usr/local/lib/$SVC
STATE=/var/lib/$SVC
PORT=8097
DOMAIN=irc.jordanhardee.com
CADDYFILE=/etc/caddy/Caddyfile
BACKUP=/etc/caddy/Caddyfile.before-irc
MARK='# jordanhardee.com chat (IRC over WebSocket)'

[ "$(uname -m)" = x86_64 ] || { echo "This script installs the x86_64 build of Ergo; this VPS is $(uname -m)." >&2; exit 1; }

echo "1/6 Creating an unprivileged account for the chat server..."
id -u "$SVC" >/dev/null 2>&1 || useradd --system --no-create-home --home-dir "$STATE" --shell /usr/sbin/nologin "$SVC"

echo "2/6 Downloading Ergo $VERSION and checking its fingerprint..."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl -fsSL "https://github.com/ergochat/ergo/releases/download/v$VERSION/$TARBALL" -o "$work/$TARBALL"
echo "$SHA256  $work/$TARBALL" | sha256sum -c --quiet - || { echo "Ergo's download did not match its published fingerprint. Nothing was installed." >&2; exit 1; }
tar -xzf "$work/$TARBALL" -C "$work"
curl -fsSL "$CONFIGURE" -o "$work/configure.py"

echo "3/6 Installing it..."
src="$work/ergo-$VERSION-linux-x86_64"
mkdir -p "$APP_DIR"
install -m 755 "$src/ergo" "$APP_DIR/ergo.new"
rm -rf "$APP_DIR/languages"; cp -r "$src/languages" "$APP_DIR/languages"
[ -f "$APP_DIR/ergo.motd" ] || install -m 644 "$src/ergo.motd" "$APP_DIR/ergo.motd"
python3 "$work/configure.py" "$src/default.yaml" "$APP_DIR/ergo.yaml.new"
chmod 644 "$APP_DIR/ergo.yaml.new"
mv "$APP_DIR/ergo.new" "$APP_DIR/ergo"
mv "$APP_DIR/ergo.yaml.new" "$APP_DIR/ergo.yaml"
install -d -o "$SVC" -g "$SVC" -m 700 "$STATE"
if [ ! -f "$STATE/ircd.db" ]; then
  runuser -u "$SVC" -- "$APP_DIR/ergo" initdb --conf "$APP_DIR/ergo.yaml" --quiet
fi

echo "4/6 Starting it as a background service (listens only on this machine)..."
cat > /etc/systemd/system/$SVC.service <<UNIT
[Unit]
Description=jordanhardee.com chat server (Ergo IRC over WebSocket)
After=network.target
[Service]
User=$SVC
Group=$SVC
ExecStart=$APP_DIR/ergo run --conf $APP_DIR/ergo.yaml
ExecReload=/bin/kill -HUP \$MAINPID
StateDirectory=$SVC
StateDirectoryMode=0700
UMask=0077
Restart=on-failure
RestartSec=2
LimitNOFILE=4096
MemoryMax=256M
TasksMax=128
NoNewPrivileges=yes
CapabilityBoundingSet=
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
ProtectClock=yes
ProtectHostname=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictNamespaces=yes
RestrictRealtime=yes
RestrictSUIDSGID=yes
LockPersonality=yes
MemoryDenyWriteExecute=yes
SystemCallArchitectures=native
# Only Caddy on this machine may talk to it, and it can't open connections out.
IPAddressDeny=any
IPAddressAllow=localhost
SystemCallFilter=@system-service
SystemCallFilter=~@privileged @resources
SystemCallErrorNumber=EPERM
ProtectKernelLogs=yes
ProtectProc=invisible
ProcSubset=pid
RemoveIPC=yes
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable $SVC.service >/dev/null 2>&1
systemctl restart $SVC.service
up() { [ "$(curl -s -o /dev/null -w '%{http_code}' -H 'Origin: https://jordanhardee.com' http://127.0.0.1:$PORT/ || true)" != 000 ]; }
for i in $(seq 1 20); do up && break; sleep 0.5; done
up || { echo "The chat server did not start:"; journalctl -u $SVC -n 30 --no-pager; exit 1; }

echo "5/6 Checking that $DOMAIN points at this VPS..."
# A brand-new DNS record can take a few minutes to show up; wait up to 15.
for i in $(seq 1 60); do
  getent ahosts "$DOMAIN" >/dev/null && break
  [ "$i" = 1 ] && echo "   $DOMAIN doesn't resolve yet; waiting for the new DNS record (up to 15 minutes)..."
  sleep 15
done
if getent ahosts "$DOMAIN" >/dev/null; then echo "   $DOMAIN -> $(getent ahosts "$DOMAIN" | awk 'NR==1{print $1}')"; fi
if ! getent ahosts "$DOMAIN" >/dev/null; then
  echo "$DOMAIN has no DNS record yet. The chat server is installed and running on this"
  echo "machine only. Add an A record for $DOMAIN pointing at this VPS, then run this again."
  exit 0
fi

echo "6/6 Serving it as wss://$DOMAIN (HTTPS by Caddy, not logged)..."
[ -f "$BACKUP" ] || cp "$CADDYFILE" "$BACKUP"
cp "$CADDYFILE" "$CADDYFILE.pre-irc-edit"
restore() {
  cp "$CADDYFILE.pre-irc-edit" "$CADDYFILE"; systemctl reload caddy || true
  echo "$1 The old Caddy config was put back, so Biblio and the guestbook are unchanged."
  echo "The chat server is still installed but not public. Send this output to Claude."; exit 1
}
python3 - "$CADDYFILE" "$MARK" "$PORT" "$DOMAIN" <<'PY' || restore "Could not add the chat site."
import pathlib, sys
p, mark, port, domain = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
t = p.read_text()
if mark in t:
    sys.exit(print('Caddy is already set up for the chat server'))
block = f'''
{mark}
{domain} {{
    log {{
        output discard
    }}
    request_body {{
        max_size 16KB
    }}
    reverse_proxy 127.0.0.1:{port}
}}
'''
p.write_text(t.rstrip('\n') + '\n' + block)
PY
caddy validate --config "$CADDYFILE" --adapter caddyfile >/dev/null 2>&1 || restore "Caddy rejected the new config."
systemctl reload caddy
sleep 3
code=$(curl -s -o /dev/null -w '%{http_code}' -H 'Origin: https://jordanhardee.com' "https://$DOMAIN/" || true)
[ "$code" != 000 ] || restore "https://$DOMAIN did not answer (Caddy may still be getting its certificate; wait a minute and run this again)."
echo "Done. The chat server is live at wss://$DOMAIN/ for pages on jordanhardee.com."
systemctl is-active $SVC
