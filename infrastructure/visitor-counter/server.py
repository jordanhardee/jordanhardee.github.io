#!/usr/bin/env python3
"""Self-hosted visitor counter for jordanhardee.com, run on the VPS behind Caddy.

Serves the same /api/visits API as the Cloudflare Worker in src/index.mjs, so the
page script (js/visitor-counter.js) works with either one.

What is stored: the SHA-256 digest of a random per-tab session id made by the
browser, and the UTC date of that session's first visit. Nothing else. No IP
addresses, user agents, cookies, referrers or page paths are kept, and Caddy is
told not to log requests to this endpoint.

Python standard library only. Listens on 127.0.0.1 so only Caddy can reach it.
"""
import datetime as dt
import hashlib
import json
import os
import re
import sqlite3
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DB_PATH = os.environ.get('VISITS_DB', '/var/lib/jordanhardee-visitors/visits.sqlite3')
HOST = os.environ.get('VISITS_HOST', '127.0.0.1')
PORT = int(os.environ.get('VISITS_PORT', '8787'))
ALLOWED_ORIGINS = {
    'https://jordanhardee.com',
    'https://www.jordanhardee.com',
    'https://jordanhardee.github.io',
}
UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$', re.I)
MAX_BODY = 256

_lock = threading.Lock()
_db = None


def db():
    global _db
    if _db is None:
        os.makedirs(os.path.dirname(DB_PATH) or '.', exist_ok=True)
        _db = sqlite3.connect(DB_PATH, check_same_thread=False, isolation_level=None)
        _db.execute('PRAGMA journal_mode=WAL')
        _db.execute('CREATE TABLE IF NOT EXISTS visitor_sessions ('
                    'token_hash TEXT NOT NULL PRIMARY KEY, day_utc TEXT NOT NULL)')
        _db.execute('CREATE INDEX IF NOT EXISTS idx_visitor_sessions_day_utc '
                    'ON visitor_sessions(day_utc)')
    return _db


def today_utc():
    return dt.datetime.now(dt.timezone.utc).date().isoformat()


def record(session_id, day):
    digest = hashlib.sha256(session_id.encode()).hexdigest()
    with _lock:
        db().execute('INSERT OR IGNORE INTO visitor_sessions (token_hash, day_utc) VALUES (?, ?)',
                     (digest, day))


def totals(day):
    with _lock:
        total, today, since = db().execute(
            'SELECT COUNT(*), COUNT(CASE WHEN day_utc = ? THEN 1 END), MIN(day_utc) '
            'FROM visitor_sessions', (day,)).fetchone()
    return {'total': int(total or 0), 'today': int(today or 0), 'since': since}


class Handler(BaseHTTPRequestHandler):
    server_version = 'visitor-counter'
    sys_version = ''

    def log_message(self, *args):
        pass  # Keep no request log: nothing about visitors is written anywhere.

    def _send(self, status, data=None):
        body = b'' if data is None else json.dumps(data, separators=(',', ':')).encode()
        self.send_response(status)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Vary', 'Origin')
        origin = self.headers.get('Origin')
        if origin in ALLOWED_ORIGINS:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.send_header('Access-Control-Max-Age', '600')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if body and self.command != 'HEAD':
            self.wfile.write(body)

    def _route_ok(self):
        if self.path.split('?', 1)[0] != '/api/visits':
            self._send(404, {'error': 'Not found'})
            return False
        return True

    def do_OPTIONS(self):
        if self._route_ok():
            self._send(204 if self.headers.get('Origin') in ALLOWED_ORIGINS else 403)

    def do_GET(self):
        if self._route_ok():
            self._reply_totals()

    def do_POST(self):
        if not self._route_ok():
            return
        if self.headers.get('Origin') not in ALLOWED_ORIGINS:
            return self._send(403, {'error': 'Origin not permitted'})
        if not (self.headers.get('Content-Type') or '').lower().startswith('application/json'):
            return self._send(415, {'error': 'JSON required'})
        try:
            length = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            length = -1
        if length <= 0 or length > MAX_BODY:
            return self._send(400, {'error': 'Invalid session'})
        try:
            data = json.loads(self.rfile.read(length).decode())
            session_id = data.get('sessionId') if isinstance(data, dict) else None
        except (ValueError, UnicodeDecodeError):
            session_id = None
        if not isinstance(session_id, str) or not UUID.match(session_id):
            return self._send(400, {'error': 'Invalid session'})
        try:
            record(session_id, today_utc())
        except sqlite3.Error as error:
            print(f'Visitor counter insert failed: {error}', file=sys.stderr)
            return self._send(503, {'error': 'Counter unavailable'})
        self._reply_totals()

    def _reply_totals(self):
        try:
            self._send(200, totals(today_utc()))
        except sqlite3.Error as error:
            print(f'Visitor counter read failed: {error}', file=sys.stderr)
            self._send(503, {'error': 'Counter unavailable'})

    def _not_allowed(self):
        self._send(405, {'error': 'Method not allowed'})

    do_PUT = do_DELETE = do_PATCH = _not_allowed


def main():
    db()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.daemon_threads = True
    print(f'Visitor counter listening on {HOST}:{PORT}', flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
