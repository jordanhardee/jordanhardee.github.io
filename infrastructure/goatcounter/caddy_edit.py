#!/usr/bin/env python3
"""Edit the VPS Caddyfile for GoatCounter. Only adds and removes marked blocks.

  python3 caddy_edit.py /etc/caddy/Caddyfile

- Removes the two retired visitor counters from the biblio.jordanhardee.com
  block: the /api/visits route and the access log that stored hashed IPs.
- Adds a /visitors.json route to that block (Biblio's public totals).
- Adds stats.jordanhardee.com and biblio-stats.jordanhardee.com, which pass
  to GoatCounter on 127.0.0.1:8081. Neither keeps an access log.
Everything else in the file is left as it is. Safe to run again.
"""
import re, sys
from pathlib import Path

BIBLIO_HEAD = 'biblio.jordanhardee.com {\n'
MARK = '# GoatCounter (infrastructure/goatcounter in jordanhardee.github.io)'
PUBLIC = '/var/lib/goatcounter-public'

BIBLIO_ROUTE = f'''    {MARK}
    handle /visitors.json {{
        root * {PUBLIC}/biblio
        header Cache-Control "public, max-age=120"
        file_server
    }}

'''


def stats_site(host, name):
    return f'''{MARK}
{host} {{
    header {{
        Strict-Transport-Security "max-age=31536000"
        X-Content-Type-Options "nosniff"
        Referrer-Policy "same-origin"
        -Server
    }}
    handle /visitors.json {{
        root * {PUBLIC}/{name}
        header Access-Control-Allow-Origin "*"
        header Cache-Control "public, max-age=120"
        file_server
    }}
    handle {{
        reverse_proxy 127.0.0.1:8081 {{
            # GoatCounter trusts these headers for the visitor's address, so
            # set the real one and drop any a visitor sends to fake it.
            header_up X-Real-Ip {{remote_host}}
            header_up -Cf-Connecting-Ip
            header_up -Fly-Client-Ip
            header_up -X-Azure-Socketip
        }}
    }}
}}
'''


SITES = [('stats.jordanhardee.com', 'home'), ('biblio-stats.jordanhardee.com', 'biblio')]


def block_end(text, open_brace):
    """Index just past the } that closes the { at open_brace."""
    depth = 0
    for i in range(open_brace, len(text)):
        if text[i] == '{':
            depth += 1
        elif text[i] == '}':
            depth -= 1
            if depth == 0:
                return i + 1
    raise SystemExit('Unbalanced braces in the Caddyfile')


def remove_block(text, start_re, must_contain):
    """Remove each block whose first line matches start_re and that contains must_contain."""
    pos = 0
    while True:
        m = re.compile(start_re, re.M).search(text, pos)
        if not m:
            return text
        end = block_end(text, text.index('{', m.start()))
        if must_contain in text[m.start():end]:
            end = text.find('\n', end) + 1 or len(text)
            while text[end:end + 1] == '\n':
                end += 1
            text = text[:m.start()] + text[end:]
        else:
            pos = end


def edit(text):
    if text.count(BIBLIO_HEAD) != 1:
        raise SystemExit('The biblio.jordanhardee.com site block was not found')
    # Retire the old counters.
    text = re.sub(r'^[ \t]*# jordanhardee\.com visitor counter.*\n', '', text, flags=re.M)
    text = re.sub(r'^[ \t]*skip_log /api/visits[ \t]*\n', '', text, flags=re.M)
    text = remove_block(text, r'^[ \t]*handle /api/visits \{', '127.0.0.1:8787')
    text = remove_block(text, r'^[ \t]*log \{', 'biblio-access.log')
    # Add GoatCounter (only once).
    if MARK not in text:
        text = text.replace(BIBLIO_HEAD, BIBLIO_HEAD + BIBLIO_ROUTE)
        text = text.rstrip('\n') + '\n\n' + '\n'.join(stats_site(h, n) for h, n in SITES)
    for bad in ('127.0.0.1:8787', 'biblio-access.log'):
        if bad in text:
            raise SystemExit(f'Could not remove the old counter ({bad}) from the Caddyfile')
    return text


if __name__ == '__main__':
    path = Path(sys.argv[1])
    old = path.read_text()
    new = edit(old)
    if new != old:
        path.write_text(new)
        print('Caddyfile updated')
    else:
        print('Caddyfile already set up')
