# Jordanhardee.com guestbook

Guestbook.exe on the site (`index.html`, `css/style.css`, `js/guestbook.mjs`)
talks to `server.py`, a small Python (standard library only) service on the
Biblio VPS. Caddy sends `https://biblio.jordanhardee.com/api/guestbook*` to it
on `127.0.0.1:8791`, and those requests are left out of Caddy's access log.

## Install or update

From the Mac (safe to re-run; entries are kept):

```sh
curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/master/infrastructure/guestbook/setup-vps.sh | ssh root@100.96.43.17 'bash -s'
```

To install exactly a commit you've reviewed (so a later push to `master` can't
change what runs as root on the VPS), fetch the script from that commit and pass
it along:

```sh
C=<commit>; curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/$C/infrastructure/guestbook/setup-vps.sh | ssh root@100.96.43.17 "bash -s -- $C"
```

The service runs as its own unprivileged account in a systemd sandbox: no
capabilities, read-only system, only its own data folder writable, a syscall
allow-list, and no network except Caddy on localhost (it can't open outside
connections). `systemd-analyze security` rates it 1.1 out of 10 (lower is safer).

It creates the unprivileged `jordanhardee-guestbook` account and a hardened
systemd service, adds one marked block to the `biblio.jordanhardee.com` site in
the Caddyfile (first original kept as `Caddyfile.before-guestbook`), and puts
the previous Caddy config back if Caddy rejects it or the route doesn't answer.

## Moderating

```sh
ssh root@100.96.43.17 guestbook list          # newest 30 entries, any status
ssh root@100.96.43.17 guestbook pending       # posts waiting for approval
ssh root@100.96.43.17 guestbook approve 12    # publish a held post
ssh root@100.96.43.17 guestbook hide 12       # take it off the site, keep it
ssh root@100.96.43.17 guestbook delete 12     # delete for good
ssh root@100.96.43.17 guestbook mode review   # hold every new post for approval
ssh root@100.96.43.17 guestbook mode open     # publish new posts at once
ssh root@100.96.43.17 guestbook export        # everything as JSON (a backup)
```

In `open` mode (the default), every post appears at once; remove anything you
don't want with `hide` or `delete`. `review` mode is only there as an emergency
switch if bots ever get through.

## How abuse is kept out

- **Proof-of-work CAPTCHA** in the [ALTCHA](https://altcha.org) format. The
  server issues an HMAC-signed SHA-256 puzzle; the browser brute-forces it in a
  Web Worker (about a second); the server checks the answer, the signature,
  that it is under 10 minutes old, at least 4 seconds old, and never used before.
  It's self-hosted: no third-party script, cookie or tracking.
- **Rate limits** per visitor (1 post per 30 s, 3 per hour, 8 per day; 30
  puzzles per 10 min) and site-wide (30 posts per hour, 150 per day). Visitor
  addresses are kept only in memory as keyed hashes, never on disk.
- **Honeypot** field hidden from people; anything that fills it is discarded
  while being told it worked.
- **Limits and cleanup**: name ≤ 40 characters, message ≤ 600 characters and
  < 12 lines, 4 KB request cap (8 KB at Caddy), control and invisible/bidi
  characters stripped, duplicate messages refused.
- **No HTML ever**: entries are stored and served as plain text and the page
  inserts them with `textContent`. The API sends `Content-Security-Policy:
  default-src 'none'` and only allows the site's origins to post.

No CAPTCHA can fully stop a determined person driving a real browser or an AI
agent; proof of work makes each post cost compute and the rate limits cap how
many get through. If that's ever not enough, switch to `mode review`.

## Files on the VPS

- Program: `/usr/local/lib/jordanhardee-guestbook/server.py`
- Data: `/var/lib/jordanhardee-guestbook/guestbook.sqlite3` and `hmac.key`
- Service: `systemctl status jordanhardee-guestbook`, logs with
  `journalctl -u jordanhardee-guestbook`

## Test locally

```sh
node --test tests/guestbook.test.mjs
```
