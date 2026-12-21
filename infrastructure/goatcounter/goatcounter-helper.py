#!/usr/bin/env python3
"""Small companion to GoatCounter on the VPS. Python standard library only.

  export  Write each site's public visitors.json: total visitors, today's
          visitors, the first day counted, and visitors per country. Only
          these numbers leave the database. Runs every 5 minutes as the
          unprivileged goatcounter user.

  scrub   Run after GoatCounter stops. On shutdown GoatCounter saves its open
          sessions to the database so they survive a restart, and those keys
          contain the visitor's IP address and browser string. This deletes
          them (with secure_delete, so the bytes are overwritten) and empties
          the write-ahead log. The cost: someone who visits shortly before and
          after a restart is counted twice.

A visitor is one GoatCounter session (a random ID, not derived from the IP)
on one UTC day. Each day's visitors are added up into the total, so someone
who comes back on another day counts again.
"""
import argparse, datetime as dt, json, os, sqlite3, sys


def connect(db):
    c = sqlite3.connect(db, timeout=15)
    c.execute('pragma secure_delete=on')
    c.execute('pragma busy_timeout=15000')
    return c


def site_stats(c, cname, today):
    row = c.execute("select site_id, substr(created_at, 1, 10) from sites "
                    "where lower(cname) = lower(?) and state = 'a'", (cname,)).fetchone()
    if not row:
        raise SystemExit(f'No GoatCounter site with the address {cname}')
    site, created = row
    days = dict(c.execute(
        'select d, count(*) from (select distinct substr(created_at, 1, 10) as d, session '
        'from hits where site_id = ? and session is not null) group by d', (site,)))
    countries = dict(c.execute(
        'select loc, count(*) from (select distinct substr(created_at, 1, 10) as d, session, '
        "upper(substr(location, 1, 2)) as loc from hits where site_id = ? and session is not null "
        "and length(location) >= 2) group by loc order by loc", (site,)))
    return {
        'total': sum(days.values()),
        'today': days.get(today, 0),
        'since': min([created, *days]),
        'countries': countries,
        'updated': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
    }


def write_json(path, data):
    os.makedirs(os.path.dirname(path), mode=0o755, exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(data, f, separators=(',', ':'), sort_keys=True)
    os.chmod(tmp, 0o644)
    os.replace(tmp, path)


def export(args):
    today = dt.datetime.now(dt.timezone.utc).date().isoformat()
    c = connect(args.db)
    try:
        for pair in args.site:
            name, cname = pair.split('=', 1)
            write_json(os.path.join(args.out, name, 'visitors.json'), site_stats(c, cname, today))
    finally:
        c.close()


def scrub(args):
    if not os.path.exists(args.db):
        return
    c = connect(args.db)
    try:
        c.execute("delete from store where key = 'session'")
        c.commit()
        c.execute('pragma wal_checkpoint(truncate)')
    finally:
        c.close()


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    p.add_argument('--db', default='/var/lib/goatcounter/db.sqlite3')
    sub = p.add_subparsers(dest='cmd', required=True)
    e = sub.add_parser('export')
    e.add_argument('--out', default='/var/lib/goatcounter-public')
    e.add_argument('--site', action='append', required=True, metavar='NAME=ADDRESS',
                   help='e.g. biblio=biblio-stats.jordanhardee.com; repeatable')
    sub.add_parser('scrub')
    args = p.parse_args(argv)
    {'export': export, 'scrub': scrub}[args.cmd](args)


if __name__ == '__main__':
    sys.exit(main())
