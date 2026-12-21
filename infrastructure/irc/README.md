# Chat server: irc.jordanhardee.com

JH Messenger on the desktop (`js/messenger.js`) is an IRC client. It talks
IRC over a WebSocket to `wss://irc.jordanhardee.com/`, served by
[Ergo](https://ergo.chat) on the VPS behind Caddy.

**Not installed yet.** IONOS needs to give written permission to run IRC on
the VPS first. Until then the Sign On window says the chat server isn't online
yet.

## When IONOS says yes

1. Add a DNS **A record** for `irc.jordanhardee.com` pointing at the VPS's
   public IP (same as `biblio.jordanhardee.com`).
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

## Running it

- Status and logs: `systemctl status jordanhardee-irc`, `journalctl -u jordanhardee-irc`
- Config: `/usr/local/lib/jordanhardee-irc/ergo.yaml` (rewritten on each setup run)
- Data: `/var/lib/jordanhardee-irc/ircd.db`
- Message of the day: `/usr/local/lib/jordanhardee-irc/ergo.motd` (kept across runs)
- To become an IRC operator later, run `ergo genpasswd` on the VPS and add an
  `opers` block to `configure.py`.
