# Chat server: irc.jordanhardee.com

JH Messenger on the desktop (`js/messenger.js`) is an IRC client. It talks
IRC over a WebSocket to `wss://irc.jordanhardee.com/`, served by
[Ergo](https://ergo.chat) on the VPS behind Caddy.

IONOS confirmed in writing (December 2026) that a small personal IRC server
with a public room and invite-only rooms is allowed on the VPS plan, provided
it isn't branded as an official IONOS service and stays within normal
acceptable use.

## Installing

1. Add a DNS **A record** for `irc.jordanhardee.com` pointing at the VPS's
   public IP, `69.48.207.106` (same as `biblio.jordanhardee.com`). DNS for
   jordanhardee.com is at Namecheap: Advanced DNS → Add New Record → A Record,
   Host `irc`, Value `69.48.207.106`. The script waits up to 15 minutes for it.
2. From the Mac, pinned to a commit you've reviewed:

```sh
C=<commit>; curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/$C/infrastructure/irc/setup-vps.sh | ssh root@100.96.43.17 "bash -s -- $C"
```

It installs Ergo from Debian's own `ergochat` package (2.15 in Debian 13), so
**unattended-upgrades keeps it patched** along with the rest of the system.
The package's own service is masked (it would start with Ergo's sample config,
which opens IRC ports); instead the chat server runs as an unprivileged account
in a systemd sandbox (no outbound network, syscall filter, read-only system).
Its config is built by `configure.py` from the package's default config, with
only the changes below. A systemd path unit watches the ergochat program: when
an upgrade replaces it, the config is rebuilt from the new defaults and the
server restarts by itself. If a future release's defaults can't be converted,
the last working config is kept and logged. The script also adds an
`irc.jordanhardee.com` site to Caddy, which gets the HTTPS certificate. Run it
again any time; registered nicknames and channels are kept.

## What's different from Ergo's defaults

- Listens only on `127.0.0.1:8097`, as a WebSocket. **No raw IRC port**
  (6667/6697) is opened; only the website's chat reaches it, through Caddy.
- Only pages on `https://jordanhardee.com` may connect (WebSocket origin check).
- No IRC operators and no WEBIRC gateways (Ergo's example ones are removed).
- Push notifications stay off (they would make the server call other sites).
- Abuse limits per visitor address (Caddy passes the real one; Ergo takes the
  address Caddy added, so a visitor can't fake it): at most 4 connections at
  once, 10 new connections per 10 minutes, 10 rooms each. Ergo's flood control
  (fakelag) stays on.
- New accounts are turned off once JordanHardee exists, so bots can't fill the
  database; visitors chat without accounts.
- History: only the last 25 messages per room (and per private chat) are kept,
  in memory; a restart clears them.
- Network `JordanHardee`, server `irc.jordanhardee.com`.

Kept from Ergo's defaults: hostname cloaking (people can't see each other's IP
addresses), per-IP connection limits and throttling, NickServ registration
without email, message history, and no request logs in Caddy.

## Rooms

Everyone lands in `#lobby`, the public room. In the chat window, `/join #name`
makes or enters a room, `/private` makes the room you're in invite-only
(channel mode `+i`), `/invite Name` lets someone in, `/room #name` switches
which room you're talking in, `/rooms` lists them and `/leave` leaves. Whoever
makes a room is its operator. A room nobody has registered disappears when the
last person leaves; a registered screen name can keep one with
`/msg ChanServ REGISTER #name`.

After installing, claim the owner's name and the public room from the VPS,
so nobody else can take over or lock #lobby. It asks for the password
without showing it:

```sh
C=<commit>; ssh -t root@100.96.43.17 "curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/$C/infrastructure/irc/register-owner.py -o /tmp/register-owner.py && python3 -I /tmp/register-owner.py; rm -f /tmp/register-owner.py"
```

`register-owner.py` registers the account `JordanHardee`, registers `#lobby`
with it as founder and sets the topic. Accounts and channel registrations
don't expire, and the default strict nickname protection renames anyone who
uses JordanHardee without the password. On the site, click Chat Now and type
`/msg NickServ IDENTIFY JordanHardee password`; the server switches you to
JordanHardee.

## Running it

- Status and logs: `systemctl status jordanhardee-irc`, `journalctl -u jordanhardee-irc`
- Upgrades: `journalctl -u jordanhardee-irc-upgrade` shows each automatic
  rebuild and restart after an ergochat upgrade.
- Config: `/etc/jordanhardee-irc/ergo.yaml` (rebuilt on each setup run and upgrade)
- Data: `/var/lib/jordanhardee-irc/ircd.db` (Ergo upgrades its format itself, with a backup)
- Message of the day: `/etc/jordanhardee-irc/ergo.motd` (yours to edit; kept)
- To become an IRC operator later, run `ergochat genpasswd` on the VPS and add an
  `opers` block to `configure.py`.
