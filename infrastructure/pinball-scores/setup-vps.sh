#!/bin/bash
# Install or update the shared 3D Pinball high-score table on the VPS.
# Run from the Mac:
#   curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/master/infrastructure/pinball-scores/setup-vps.sh | ssh root@100.96.43.17 'bash -s'
#   or pinned to a reviewed commit:  ... | ssh root@100.96.43.17 'bash -s -- <commit>'
# Safe to run again: it updates the program and keeps every score.
set -euo pipefail
# Optional first argument: the commit (or branch) to install from. Pin it to a
# commit you've reviewed so a later push to master can't change what runs here.
REF="${1:-master}"
case "$REF" in *[!A-Za-z0-9._/-]*|"") echo "Invalid commit or branch: $REF" >&2; exit 1;; esac
RAW="https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/$REF/infrastructure/pinball-scores/server.py"
SVC=jordanhardee-pinball
APP_DIR=/usr/local/lib/$SVC
STATE=/var/lib/$SVC
PORT=8792
CADDYFILE=/etc/caddy/Caddyfile
BACKUP=/etc/caddy/Caddyfile.before-pinball
MARK='# jordanhardee.com pinball scores'

echo "1/5 Creating an unprivileged account for the pinball scores..."
id -u "$SVC" >/dev/null 2>&1 || useradd --system --no-create-home --home-dir "$STATE" --shell /usr/sbin/nologin "$SVC"

echo "2/5 Installing the pinball scores program..."
mkdir -p "$APP_DIR"
curl -fsSL "$RAW" -o "$APP_DIR/server.py.new"
python3 -m py_compile "$APP_DIR/server.py.new"
chmod 644 "$APP_DIR/server.py.new"
mv "$APP_DIR/server.py.new" "$APP_DIR/server.py"
rm -rf "$APP_DIR/__pycache__"
cat > /usr/local/bin/pinball-scores <<EOF
#!/bin/sh
# Manage the jordanhardee.com pinball high scores. Run "pinball-scores help" for commands.
exec runuser -u $SVC -- env PINBALL_STATE=$STATE /usr/bin/python3 $APP_DIR/server.py admin "\$@"
EOF
chmod 755 /usr/local/bin/pinball-scores

echo "3/5 Starting it as a background service (listens only on this machine)..."
cat > /etc/systemd/system/$SVC.service <<UNIT
[Unit]
Description=jordanhardee.com 3D Pinball high scores
After=network.target
[Service]
User=$SVC
Group=$SVC
ExecStart=/usr/bin/python3 $APP_DIR/server.py
Environment=PINBALL_STATE=$STATE PINBALL_PORT=$PORT PYTHONDONTWRITEBYTECODE=1
StateDirectory=$SVC
StateDirectoryMode=0700
UMask=0077
Restart=on-failure
RestartSec=2
MemoryMax=96M
TasksMax=64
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
SystemCallArchitectures=native
# Only Caddy on this machine may talk to it, and it can't open connections out:
# even a compromised process couldn't reach the internet or the tailnet.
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
for i in $(seq 1 20); do
  curl -fs http://127.0.0.1:$PORT/api/pinball >/dev/null 2>&1 && break
  sleep 0.5
done
curl -fs http://127.0.0.1:$PORT/api/pinball >/dev/null || { echo "The pinball scores service did not start:"; journalctl -u $SVC -n 20 --no-pager; exit 1; }

echo "4/5 Pointing https://biblio.jordanhardee.com/api/pinball at it (not logged)..."
[ -f "$BACKUP" ] || cp "$CADDYFILE" "$BACKUP"
cp "$CADDYFILE" "$CADDYFILE.pre-pinball-edit"
restore() {
  cp "$CADDYFILE.pre-pinball-edit" "$CADDYFILE"; systemctl reload caddy || true
  echo "$1 The old Caddy config was put back, so Biblio is unchanged."
  echo "The pinball scores service is still installed but unused. Send this output to Claude."; exit 1
}
python3 - "$CADDYFILE" "$MARK" "$PORT" <<'PY' || restore "Could not add the pinball scores route."
import pathlib, sys
p, mark, port = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
t = p.read_text()
if mark in t:
    sys.exit(print('Caddy is already set up for the pinball scores'))
head = 'biblio.jordanhardee.com {\n'
if t.count(head) != 1:
    sys.exit('biblio.jordanhardee.com site block not found in the Caddyfile')
block = f'''    {mark} (requests not logged)
    skip_log /api/pinball*
    handle /api/pinball* {{
        request_body {{
            max_size 4KB
        }}
        reverse_proxy 127.0.0.1:{port}
    }}

'''
p.write_text(t.replace(head, head + block))
PY
caddy validate --config "$CADDYFILE" --adapter caddyfile >/dev/null 2>&1 || restore "Caddy rejected the new config."
systemctl reload caddy

echo "5/5 Checking it from the outside..."
sleep 1
reply=$(curl -fs -H 'Origin: https://jordanhardee.com' https://biblio.jordanhardee.com/api/pinball || true)
echo "$reply" | grep -q '"scores"' || restore "The public address did not answer (got: ${reply:0:80})."
curl -fs https://biblio.jordanhardee.com/ >/dev/null || restore "Biblio itself stopped answering."
rm -f "$CADDYFILE.pre-pinball-edit"
echo "Done. Shared pinball high scores are live. Manage them with: ssh root@100.96.43.17 pinball-scores help"
pinball-scores list 5
