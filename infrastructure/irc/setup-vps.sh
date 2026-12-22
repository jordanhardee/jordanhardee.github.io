#!/bin/bash
# Install or update the jordanhardee.com chat server (Ergo IRC, WebSocket only)
# on the VPS (Debian 13). IONOS confirmed in writing (December 2026) that a
# small personal IRC server with public and invite-only rooms is allowed on
# the VPS plan, as long as it isn't branded as an IONOS service.
# irc.jordanhardee.com needs a DNS A record pointing at the VPS.
#
# Ergo comes from Debian's own "ergochat" package, so unattended-upgrades keeps
# it patched; whenever the package is upgraded, the chat server rebuilds its
# config from the new defaults and restarts by itself.
#
# Run from the Mac, pinned to a commit you've reviewed:
#   C=<commit>; curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/$C/infrastructure/irc/setup-vps.sh | ssh root@100.96.43.17 "bash -s -- $C"
# Safe to run again: it keeps registered nicknames and channels.
set -euo pipefail
REF="${1:-master}"
case "$REF" in *[!A-Za-z0-9._/-]*|"") echo "Invalid commit or branch: $REF" >&2; exit 1;; esac
CONFIGURE="https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/$REF/infrastructure/irc/configure.py"
SVC=jordanhardee-irc
LIB=/usr/local/lib/$SVC        # the config builder and the upgrade hook
CONF=/etc/$SVC                 # ergo.yaml (rebuilt) and ergo.motd (yours to edit)
STATE=/var/lib/$SVC            # registered names and channels
PORT=8097
DOMAIN=irc.jordanhardee.com
CADDYFILE=/etc/caddy/Caddyfile
BACKUP=/etc/caddy/Caddyfile.before-irc
MARK='# jordanhardee.com chat (IRC over WebSocket)'

grep -q '^ID=debian' /etc/os-release || { echo "This script expects Debian." >&2; exit 1; }

echo "1/7 Installing Debian's ergochat package (kept up to date by unattended-upgrades)..."
# The package would start its own server with Ergo's sample config (which
# listens on IRC ports); stop that from happening while it installs.
had_policy=no; [ -e /usr/sbin/policy-rc.d ] && had_policy=yes
if [ $had_policy = no ]; then printf '#!/bin/sh\nexit 101\n' > /usr/sbin/policy-rc.d; chmod 755 /usr/sbin/policy-rc.d; fi
cleanup() { [ $had_policy = no ] && rm -f /usr/sbin/policy-rc.d; rm -rf "${work:-}"; }
trap cleanup EXIT
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ergochat python3 >/dev/null
[ $had_policy = no ] && rm -f /usr/sbin/policy-rc.d
# Keep the package's own service off for good; ours runs it instead.
for unit in $(dpkg -L ergochat | grep -E '/systemd/system/[^/]+\.(service|socket)$' | xargs -rn1 basename); do
  systemctl disable --now "$unit" >/dev/null 2>&1 || true
  systemctl mask "$unit" >/dev/null 2>&1 || true
done
echo "   ergochat $(dpkg-query -W -f='${Version}' ergochat)"

echo "2/7 Creating an unprivileged account for the chat server..."
id -u "$SVC" >/dev/null 2>&1 || useradd --system --no-create-home --home-dir "$STATE" --shell /usr/sbin/nologin "$SVC"
install -d -m 755 "$LIB" "$CONF"
install -d -o "$SVC" -g "$SVC" -m 700 "$STATE"

echo "3/7 Writing the config builder and the upgrade hook..."
work=$(mktemp -d)
curl -fsSL "$CONFIGURE" -o "$work/configure.py"
install -m 644 "$work/configure.py" "$LIB/configure.py"
[ -f "$CONF/ergo.motd" ] || cat > "$CONF/ergo.motd" <<'MOTD'
Welcome to the jordanhardee.com chat!
Be nice. /join #room makes a room, /private locks it, /invite Name lets someone in.
MOTD
chmod 644 "$CONF/ergo.motd"
# refresh: find the package's binary and default config, rebuild ergo.yaml from
# them, and (with --restart) restart the server. If the new defaults can't be
# converted, the last working config is kept and the server stays up.
cat > "$LIB/refresh" <<'REFRESH'
#!/bin/bash
set -euo pipefail
SVC=jordanhardee-irc; LIB=/usr/local/lib/$SVC; CONF=/etc/$SVC; STATE=/var/lib/$SVC
files=$(dpkg -L ergochat)
bin=$(printf '%s\n' "$files" | grep -E '^/usr/s?bin/[^/]+$' | while read -r f; do [ -x "$f" ] && echo "$f"; done | head -1 || true)
[ -n "$bin" ] || { echo "refresh: no ergochat program found in the package" >&2; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
src=""
for f in $(printf '%s\n' "$files" | grep -E '/default\.yaml(\.gz)?$') $(printf '%s\n' "$files" | grep -E '^/etc/.*\.yaml$'); do
  [ -f "$f" ] || continue
  case "$f" in *.gz) zcat "$f" > "$tmp/default.yaml";; *) cp "$f" "$tmp/default.yaml";; esac
  grep -q '^network:' "$tmp/default.yaml" && { src=$f; break; }
done
if [ -z "$src" ] && "$bin" defaultconfig > "$tmp/default.yaml" 2>/dev/null && grep -q '^network:' "$tmp/default.yaml"; then src="$bin defaultconfig"; fi
[ -n "$src" ] || { echo "refresh: couldn't find Ergo's default config in the package" >&2; exit 1; }
langs=$(printf '%s\n' "$files" | grep -E '\.lang\.json$' | head -1 || true)
args=(--motd "$CONF/ergo.motd" --state "$STATE")
# Account sign-ups stay open only until the owner's account (JordanHardee) exists.
grep -aq 'account.exists jordanhardee' "$STATE/ircd.db" 2>/dev/null || args+=(--allow-registration)
# Room creation stays open only until #lobby is registered; then nobody can make rooms.
grep -aqi '"Name":"#lobby"' "$STATE/ircd.db" 2>/dev/null || args+=(--allow-room-creation)
[ -n "$langs" ] && args+=(--languages "$(dirname "$langs")")
if python3 -I "$LIB/configure.py" "$tmp/default.yaml" "$tmp/ergo.yaml" "${args[@]}"; then
  install -m 644 "$tmp/ergo.yaml" "$CONF/ergo.yaml"
  echo "refresh: config built from $src"
elif [ -f "$CONF/ergo.yaml" ]; then
  echo "refresh: the new defaults couldn't be converted; keeping the last working config" >&2
else
  exit 1
fi
ln -sfn "$bin" "$LIB/ergo"
if [ "${1:-}" = --restart ] && systemctl is-enabled --quiet $SVC 2>/dev/null; then systemctl restart $SVC; echo "refresh: restarted on $(dpkg-query -W -f='${Version}' ergochat)"; fi
REFRESH
chmod 755 "$LIB/refresh"

echo "4/7 Building the config from the package's defaults..."
"$LIB/refresh"
if [ ! -f "$STATE/ircd.db" ]; then
  runuser -u "$SVC" -- "$LIB/ergo" initdb --conf "$CONF/ergo.yaml" --quiet
fi

echo "5/7 Starting it as a background service (listens only on this machine)..."
cat > /etc/systemd/system/$SVC.service <<UNIT
[Unit]
Description=jordanhardee.com chat server (Ergo IRC over WebSocket)
After=network.target
[Service]
User=$SVC
Group=$SVC
ExecStart=$LIB/ergo run --conf $CONF/ergo.yaml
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
# When unattended-upgrades installs a new ergochat, rebuild the config and restart.
cat > /etc/systemd/system/$SVC-upgrade.path <<UNIT
[Unit]
Description=Restart the jordanhardee.com chat server when ergochat is upgraded
[Path]
PathChanged=$(readlink -f "$LIB/ergo")
Unit=$SVC-upgrade.service
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/$SVC-upgrade.service <<UNIT
[Unit]
Description=Rebuild the chat server config and restart it after an ergochat upgrade
[Service]
Type=oneshot
ExecStartPre=/bin/sleep 5
ExecStart=$LIB/refresh --restart
UNIT
systemctl daemon-reload
systemctl enable $SVC.service $SVC-upgrade.path >/dev/null 2>&1
systemctl restart $SVC.service
systemctl restart $SVC-upgrade.path
up() { [ "$(curl -s -o /dev/null -w '%{http_code}' -H 'Origin: https://jordanhardee.com' http://127.0.0.1:$PORT/ || true)" != 000 ]; }
for i in $(seq 1 20); do up && break; sleep 0.5; done
up || { echo "The chat server did not start:"; journalctl -u $SVC -n 30 --no-pager; exit 1; }
if grep -Eq '^[^/]*"origin=Debian,codename=\$\{distro_codename\}-security,label=Debian-Security"' /etc/apt/apt.conf.d/50unattended-upgrades 2>/dev/null; then
  echo "   unattended-upgrades installs Debian security updates, ergochat included."
else
  echo "   Note: couldn't confirm unattended-upgrades takes Debian-Security updates; send this line to Claude."
fi

echo "6/7 Checking that $DOMAIN points at this VPS..."
# A brand-new DNS record can take a few minutes to show up; wait up to 15.
for i in $(seq 1 60); do
  getent ahosts "$DOMAIN" >/dev/null && break
  [ "$i" = 1 ] && echo "   $DOMAIN doesn't resolve yet; waiting for the new DNS record (up to 15 minutes)..."
  sleep 15
done
if ! getent ahosts "$DOMAIN" >/dev/null; then
  echo "$DOMAIN has no DNS record yet. The chat server is installed and running on this"
  echo "machine only. Add an A record for $DOMAIN pointing at this VPS, then run this again."
  exit 0
fi
echo "   $DOMAIN -> $(getent ahosts "$DOMAIN" | awk 'NR==1{print $1}')"

echo "7/7 Serving it as wss://$DOMAIN (HTTPS by Caddy, not logged)..."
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
