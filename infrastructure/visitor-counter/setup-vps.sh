#!/bin/bash
# One-time setup of the jordanhardee.com visitor counter on the VPS.
# Run from the Mac:
#   curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/master/infrastructure/visitor-counter/setup-vps.sh | ssh root@100.96.43.17 'bash -s'
# Safe to run again: it updates the counter and leaves the counts alone.
set -euo pipefail
RAW="https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/master/infrastructure/visitor-counter/server.py"
CADDYFILE=/etc/caddy/Caddyfile
BACKUP=/etc/caddy/Caddyfile.before-site-counter

echo "1/4 Installing the counter program..."
curl -fsSL "$RAW" -o /usr/local/bin/jordanhardee-visitor-counter.new
python3 -m py_compile /usr/local/bin/jordanhardee-visitor-counter.new
chmod 755 /usr/local/bin/jordanhardee-visitor-counter.new
mv /usr/local/bin/jordanhardee-visitor-counter.new /usr/local/bin/jordanhardee-visitor-counter
rm -rf /usr/local/bin/__pycache__

echo "2/4 Starting it as a background service (listens only on this machine)..."
cat > /etc/systemd/system/jordanhardee-visitors.service <<'UNIT'
[Unit]
Description=jordanhardee.com visitor counter (count only)
After=network.target
[Service]
ExecStart=/usr/bin/python3 /usr/local/bin/jordanhardee-visitor-counter
Environment=VISITS_DB=/var/lib/jordanhardee-visitors/visits.sqlite3
DynamicUser=yes
StateDirectory=jordanhardee-visitors
Restart=on-failure
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable jordanhardee-visitors.service >/dev/null 2>&1
systemctl restart jordanhardee-visitors.service
for i in $(seq 1 20); do
  curl -fs http://127.0.0.1:8787/api/visits >/dev/null 2>&1 && break
  sleep 0.5
done
curl -fs http://127.0.0.1:8787/api/visits >/dev/null || { echo "The counter did not start:"; journalctl -u jordanhardee-visitors -n 20 --no-pager; exit 1; }

echo "3/4 Pointing https://biblio.jordanhardee.com/api/visits at it (not logged)..."
[ -f "$BACKUP" ] || cp "$CADDYFILE" "$BACKUP"
cp "$CADDYFILE" "$CADDYFILE.pre-counter-edit"
python3 - "$CADDYFILE" <<'PY'
import pathlib, sys
p = pathlib.Path(sys.argv[1]); t = p.read_text()
if 'jordanhardee.com visitor counter' in t:
    sys.exit(print('Caddy is already set up for the counter'))
head = 'biblio.jordanhardee.com {\n'
assert t.count(head) == 1, 'biblio.jordanhardee.com site block not found in the Caddyfile'
block = '''    # jordanhardee.com visitor counter (count only, requests not logged)
    skip_log /api/visits
    handle /api/visits {
        reverse_proxy 127.0.0.1:8787
    }

'''
p.write_text(t.replace(head, head + block))
PY
restore() {
  cp "$CADDYFILE.pre-counter-edit" "$CADDYFILE"; systemctl reload caddy || true
  echo "$1 The old Caddy config was put back, so Biblio is unchanged."
  echo "The counter service is still installed but unused. Send this output to Claude."; exit 1
}
caddy validate --config "$CADDYFILE" --adapter caddyfile >/dev/null 2>&1 || restore "Caddy rejected the new config."
systemctl reload caddy

echo "4/4 Checking it from the outside..."
sleep 1
reply=$(curl -fs -H 'Origin: https://jordanhardee.com' https://biblio.jordanhardee.com/api/visits || true)
echo "$reply" | grep -q '"total"' || restore "The public address did not answer with a count (got: ${reply:0:80})."
rm -f "$CADDYFILE.pre-counter-edit"
echo "Done. Counter is live: $reply"
