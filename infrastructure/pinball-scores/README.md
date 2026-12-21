# Shared 3D Pinball high scores

3D Pinball on the site (`pinball.html`, `js/pinball-scores.js`) shares one
five-row High Scores table between every visitor, kept on the Biblio VPS by
`server.py`: a small Python (standard library only) service. Caddy sends
`https://biblio.jordanhardee.com/api/pinball*` to it on `127.0.0.1:8792`, and
those requests are left out of Caddy's access log.

## Install or update

From the Mac (safe to re-run; scores are kept):

```sh
curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/master/infrastructure/pinball-scores/setup-vps.sh | ssh root@100.96.43.17 'bash -s'
```

To install exactly a commit you've reviewed (so a later push to `master` can't
change what runs as root on the VPS), fetch the script from that commit and pass
it along:

```sh
C=<commit>; curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/$C/infrastructure/pinball-scores/setup-vps.sh | ssh root@100.96.43.17 "bash -s -- $C"
```

The service runs as its own unprivileged account in a systemd sandbox: no
capabilities, read-only system, only its own data folder writable, a syscall
allow-list, and no network except Caddy on localhost (it can't open outside
connections). `systemd-analyze security` rates it 1.1 out of 10 (lower is safer).

It creates the unprivileged `jordanhardee-pinball` account and a hardened
systemd service, adds one marked block to the `biblio.jordanhardee.com` site in
the Caddyfile (first original kept as `Caddyfile.before-pinball`), and puts the
previous Caddy config back if Caddy rejects it or the route doesn't answer.

## Managing scores

```sh
ssh root@100.96.43.17 pinball-scores list       # top 30, shown and hidden
ssh root@100.96.43.17 pinball-scores hide 12    # take a score off the table, keep it
ssh root@100.96.43.17 pinball-scores show 12    # put it back
ssh root@100.96.43.17 pinball-scores delete 12  # delete for good
ssh root@100.96.43.17 pinball-scores export     # everything as JSON (a backup)
```

## How it works

- The game keeps its settings and High Scores table in `imgui_pb.ini` in
  Emscripten's in-memory file system. `js/pinball-scores.js` keeps that folder
  in the browser's IndexedDB (so key bindings, music and so on survive), and
  before the game starts it writes the shared top five into the file with the
  `Verification` checksum the game checks (the sum of every name's characters
  and every score, in 32-bit arithmetic).
- While the game runs, the script reads the file every 3 seconds. A row that
  wasn't there before is a new high score; it is sent to the server.
- If the VPS can't be reached, the game shows this browser's last table, and
  new scores wait in `localStorage` until it can.

## Keeping the table honest (as far as possible)

The game runs in the visitor's browser, so the server can't watch it being
played and can't prove a score is real. Anyone determined can post a made-up
score. What slows that down:

- **Proof-of-work CAPTCHA**, the same ALTCHA-format puzzle as the guestbook:
  HMAC-signed, single use, expires after 10 minutes, refused if answered in
  under 4 seconds.
- **Rate limits** per visitor (1 score per 20 s, 12 per hour, 40 per day) and
  site-wide (120 per hour, 600 per day). Visitor addresses are kept only in
  memory as keyed hashes, never on disk; there is no request log.
- **Limits**: names are printable ASCII (the game's font has nothing else), at
  most 31 characters; scores are whole numbers from 1 to 999,999,999; the same
  name and score twice within an hour counts once.
- If a fake score shows up, `pinball-scores hide ID` removes it.

## Files on the VPS

- Program: `/usr/local/lib/jordanhardee-pinball/server.py`
- Data: `/var/lib/jordanhardee-pinball/scores.sqlite3` and `hmac.key`
- Service: `systemctl status jordanhardee-pinball`, logs with
  `journalctl -u jordanhardee-pinball`

## Test locally

```sh
node --test tests/pinball-scores.test.mjs
```
