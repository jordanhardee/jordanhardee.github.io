# Jordanhardee.com visitor counter

The GitHub Pages frontend is in `index.html`, `css/style.css`, and `js/visitor-counter.js`.
The counter stays hidden whenever its endpoint can't be reached.

## Live setup: self-hosted on the VPS

The site uses `server.py`, a small Python (standard library only) server on the
Biblio VPS. Caddy sends `https://biblio.jordanhardee.com/api/visits` to it, and
that path is excluded from Caddy's access log (`skip_log`), so no IP address or
user agent is written anywhere for these requests. It speaks the same API as
the Cloudflare Worker below and stores the same two columns in SQLite at
`/var/lib/jordanhardee-visitors/visits.sqlite3`.

Install or update it from the Mac (safe to re-run; counts are kept):

```sh
curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/master/infrastructure/visitor-counter/setup-vps.sh | ssh root@100.96.43.17 'bash -s'
```

The script installs the `jordanhardee-visitors` systemd service, adds the
`/api/visits` route to the `biblio.jordanhardee.com` block of the Caddyfile
(original kept as `Caddyfile.before-site-counter`), and puts the old Caddy
config back if the route doesn't answer.

## Alternative: Cloudflare Worker

This optional Cloudflare Worker supplies the same counts using D1, if the
counter ever moves off the VPS. Point `data-api-endpoint` at the Worker URL.

## What it counts

- One visit per **tab session**, including repeated reloads in that tab.
  Opening the site in a fresh tab can count as another visit.
- Counts are shared across visitors and devices; daily totals are in UTC.
- The browser creates a random UUID in `sessionStorage`. The Worker stores only
  its SHA-256 digest and the UTC date of the first visit. No cookies, IP
  addresses, user-agent strings, or browsing history are stored in D1.
- It is intentionally not a unique-person metric. A new session counts again,
  and determined bots can create extra sessions. Origin checks are CORS controls,
  **not authentication** or protection against forged requests. Add Cloudflare
  rate limiting/WAF rules if the counter becomes a target for abuse.

## One-time deployment in Jordan's Cloudflare account

1. Authenticate Wrangler using your own Cloudflare account:

   ```sh
   npx wrangler login
   ```

2. From this directory, create the D1 database:

   ```sh
   npx wrangler d1 create jordanhardee-visitors
   ```

3. Copy `wrangler.example.toml` to `wrangler.toml`, then replace
   `REPLACE_WITH_YOUR_D1_DATABASE_UUID` with the UUID returned by step 2.
   The real `wrangler.toml` may be kept locally; it contains only nonsecret
   deployment identifiers, not API tokens.

4. Apply the schema **before** making the Worker public, then deploy:

   ```sh
   npx wrangler d1 migrations apply VISITS_DB --remote
   npx wrangler deploy
   ```

5. Test the public read endpoint (the URL is printed by Wrangler):

   ```sh
   curl 'https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev/api/visits'
   ```

   Before the first visit, it should return `{"total":0,"today":0,"since":null}`.

6. In the root `index.html`, set the `data-api-endpoint` attribute on
   `#site-visit-counter` to the **full** HTTPS URL ending in `/api/visits`.
   Commit and publish that single configuration change to GitHub Pages.

Never put a Cloudflare API token or private account credential in the public
GitHub Pages repository. Only the public Worker URL belongs in the HTML.

## Test locally

From the repository root:

```sh
node --test tests/visitor-counter.test.mjs
```

For a local Cloudflare-backed preview, first create the local `wrangler.toml`
in step 3 and run `npx wrangler d1 migrations apply VISITS_DB --local`, then
`npx wrangler dev` from this directory. Production D1 data is separate.
