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

It downloads Ergo 2.19.1 from its GitHub release and refuses to install it
unless the file's SHA-256 matches the one pinned in the script. It writes the
config with `configure.py` (Ergo's own defaults, with only the changes below),
runs it as an unprivileged account in a systemd sandbox (no outbound network,
syscall filter, read-only system) and adds an `irc.jordanhardee.com` site to
Caddy, which gets the HTTPS certificate. Run it again any time; registered
nicknames and channels are kept.

## What's different from Ergo's defaults

- Listens only on `127.0.0.1:8097`, as a WebSocket. **No raw IRC port**
  (6667/6697) is opened; only the website's chat reaches it, through Caddy.
- Only pages on `https://jordanhardee.com` may connect (WebSocket origin check).
- No IRC operators and no WEBIRC gateways (Ergo's example ones are removed).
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

After installing, Jordan should sign on, register his screen name
(`/msg NickServ REGISTER password`) and then `/msg ChanServ REGISTER #lobby`,
so nobody else can take over or lock the public room.

## Running it

- Status and logs: `systemctl status jordanhardee-irc`, `journalctl -u jordanhardee-irc`
- Config: `/usr/local/lib/jordanhardee-irc/ergo.yaml` (rewritten on each setup run)
- Data: `/var/lib/jordanhardee-irc/ircd.db`
- Message of the day: `/usr/local/lib/jordanhardee-irc/ergo.motd` (kept across runs)
- To become an IRC operator later, run `ergo genpasswd` on the VPS and add an
  `opers` block to `configure.py`.
