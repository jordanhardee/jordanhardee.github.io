# GoatCounter for jordanhardee.com and Biblio

Both sites are counted by one self-hosted [GoatCounter](https://www.goatcounter.com/)
on the Biblio VPS, as two separate sites that share a login:

| Site | Dashboard | Public totals |
| --- | --- | --- |
| jordanhardee.com | https://stats.jordanhardee.com | https://stats.jordanhardee.com/visitors.json |
| biblio.jordanhardee.com | https://biblio-stats.jordanhardee.com | https://biblio.jordanhardee.com/visitors.json |

The dashboards need the login. The public files hold only numbers: total
visitors, today's visitors, the first day counted, and visitors per country.
The "visitor number" widget and its Visitor Statistics window (with the world
map) read the first one, and Biblio's About page reads the second.

## Install or update (from the Mac)

DNS first: `stats.jordanhardee.com` and `biblio-stats.jordanhardee.com` must
point at the VPS, for example as CNAME records with the target
`biblio.jordanhardee.com`. Then:

```sh
bash <(curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/master/infrastructure/goatcounter/install-from-mac.sh)
```

`install-from-mac.sh` downloads the official prebuilt release on the Mac,
checks its pinned SHA-256, copies it with the files below to the VPS and runs
`setup-vps.sh`, which:

1. stops with nothing changed if the DNS names don't point at the server yet;
2. installs `/usr/local/bin/goatcounter` and creates the `goatcounter` system user;
3. creates both sites on the first run and prints a random admin password once;
4. runs GoatCounter as that user on 127.0.0.1:8081 only, with a hardened
   systemd unit (no capabilities, read-only system, no network except
   localhost), and a 5-minute timer that writes the public totals;
5. backs up the Caddyfile, adds the routes with `caddy_edit.py`, validates and
   reloads, and puts the backup back if anything fails or the sites don't answer;
6. retires the two old log/session counters, keeping their final totals in
   `/root/old-visitor-counters`.

Running it again updates GoatCounter and keeps counts, sites and the password.
To set a new password: `ssh root@100.96.43.17 "runuser -u goatcounter -- goatcounter db update user -db 'sqlite+/var/lib/goatcounter/db.sqlite3' -find admin@jordanhardee.com -password 'NEW-PASSWORD'"`.

## Privacy and security

- No cookies. GoatCounter's script sends one request per page view.
- No IP addresses are stored. GoatCounter uses the address in memory to look up
  the country (built-in GeoIP database, country level) and to tell visitors
  apart for up to 8 hours, then drops it. Caddy keeps no access log for these
  routes, and the old Biblio access log is deleted.
- GoatCounter normally saves its open sessions (keys made of IP address and
  browser string) to the database when it stops. `goatcounter-helper.py scrub`
  runs after every stop and deletes them with SQLite `secure_delete`, and the
  database itself runs with `_secure_delete=on`.
- Caddy overwrites `X-Real-Ip` and drops `Cf-Connecting-Ip`, `Fly-Client-Ip`
  and `X-Azure-Socketip`, which GoatCounter would otherwise trust, so a visitor
  can't fake their address or country.
- The database is `/var/lib/goatcounter/db.sqlite3`: mode 600, in a mode 700
  directory, owned by `goatcounter`.
- Turn on two-factor login in the dashboard (user menu, then Password & MFA).

## What "visitors" means

A visitor is one GoatCounter session (a random ID) on one UTC day, across all
pages. Each day's visitors are added up, so a person who comes back on another
day counts again. The dashboards themselves count visitors per page, so their
totals are higher. `goatcounter-helper.py export` makes the public numbers from
GoatCounter's per-visit rows, which store a random session ID, page, country,
browser, screen size and time, never an IP address.
