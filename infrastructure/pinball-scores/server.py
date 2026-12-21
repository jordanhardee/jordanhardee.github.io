#!/usr/bin/env python3
"""Shared high-score table for 3D Pinball on jordanhardee.com, run on the VPS
behind Caddy next to the guestbook. Python standard library only; listens on
127.0.0.1 so only Caddy can reach it.

The game runs in each visitor's browser, so the server cannot watch it being
played and cannot prove a score is real. What it does to keep the table sane:
  * Every new score needs a solved proof-of-work puzzle (the guestbook's ALTCHA
    format): signed, single use, expires in 10 minutes, not answerable in < 4 s.
  * Per-visitor and site-wide rate limits. Visitor addresses are only kept in
    memory as keyed hashes, never written to disk; there is no request log.
  * Names are plain printable ASCII (the game's font has nothing else), at most
    31 characters; scores are whole numbers from 1 to 999,999,999.
  * The owner can hide or delete any entry from the Mac (see README.md):
        ssh root@100.96.43.17 pinball-scores list
        ssh root@100.96.43.17 pinball-scores delete 12
"""
import collections
import datetime as dt
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

STATE_DIR = os.environ.get('PINBALL_STATE', '/var/lib/jordanhardee-pinball')
DB_PATH = os.path.join(STATE_DIR, 'scores.sqlite3')
KEY_PATH = os.path.join(STATE_DIR, 'hmac.key')
HOST = os.environ.get('PINBALL_HOST', '127.0.0.1')
PORT = int(os.environ.get('PINBALL_PORT', '8792'))
ALLOWED_ORIGINS = {
    'https://jordanhardee.com',
    'https://www.jordanhardee.com',
    'https://jordanhardee.github.io',
}
EXTRA_ORIGINS = os.environ.get('PINBALL_EXTRA_ORIGINS', '')
ALLOWED_ORIGINS |= {o.strip() for o in EXTRA_ORIGINS.split(',') if o.strip()}

BASE = '/api/pinball'
MAX_BODY = 2048
NAME_MAX = 31          # the game keeps names in a 32-byte buffer
SCORE_MAX = 999_999_999
TABLE_SIZE = 5         # the game's own High Scores table has five rows
KEEP = 500             # rows kept on disk; older, lower scores are trimmed

POW_MAX = int(os.environ.get('PINBALL_POW_MAX', '250000'))
POW_MIN = POW_MAX // 5
CHALLENGE_TTL = 600
MIN_SECONDS_TO_POST = 4

POST_LIMITS = [(20, 1), (3600, 12), (86400, 40)]
CHALLENGE_LIMITS = [(600, 30)]
GLOBAL_POST_LIMITS = [(3600, 120), (86400, 600)]
GLOBAL_CHALLENGE_LIMITS = [(3600, 2000)]

_lock = threading.Lock()
_db = None
_key = None
_events = collections.defaultdict(collections.deque)


# ---------------------------------------------------------------- storage

def key():
    global _key
    if _key is None:
        os.makedirs(STATE_DIR, exist_ok=True)
        if not os.path.exists(KEY_PATH):
            fd = os.open(KEY_PATH, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, 'w') as handle:
                handle.write(secrets.token_hex(32))
        with open(KEY_PATH) as handle:
            _key = bytes.fromhex(handle.read().strip())
    return _key


def db():
    global _db
    if _db is None:
        os.makedirs(STATE_DIR, exist_ok=True)
        _db = sqlite3.connect(DB_PATH, check_same_thread=False, isolation_level=None, timeout=10)
        _db.execute('PRAGMA journal_mode=WAL')
        _db.execute('PRAGMA busy_timeout=5000')
        _db.executescript('''
            CREATE TABLE IF NOT EXISTS scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_utc TEXT NOT NULL,
                name TEXT NOT NULL,
                score INTEGER NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('shown', 'hidden'))
            );
            CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores(status, score DESC, id);
            CREATE TABLE IF NOT EXISTS used_challenges (
                challenge TEXT PRIMARY KEY,
                expires INTEGER NOT NULL
            );
        ''')
    return _db


def now_utc():
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z')


def top(limit=TABLE_SIZE):
    rows = db().execute(
        "SELECT name, score, created_utc FROM scores WHERE status = 'shown' "
        'ORDER BY score DESC, id ASC LIMIT ?', (limit,)).fetchall()
    return [{'name': r[0], 'score': r[1], 'when': r[2]} for r in rows]


def store(name, score):
    """Save a score; return its rank (1-based) among shown scores."""
    with _lock:
        recent = db().execute(
            "SELECT 1 FROM scores WHERE name = ? AND score = ? AND created_utc > ? LIMIT 1",
            (name, score, (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=1)).replace(microsecond=0).isoformat().replace('+00:00', 'Z'))).fetchone()
        if not recent:
            db().execute('INSERT INTO scores (created_utc, name, score, status) VALUES (?, ?, ?, ?)',
                         (now_utc(), name, score, 'shown'))
            db().execute(
                "DELETE FROM scores WHERE status = 'shown' AND id NOT IN ("
                "SELECT id FROM scores WHERE status = 'shown' ORDER BY score DESC, id ASC LIMIT ?)", (KEEP,))
        better = db().execute("SELECT COUNT(*) FROM scores WHERE status = 'shown' AND score > ?", (score,)).fetchone()[0]
    return better + 1


# ---------------------------------------------------------------- rate limits

def visitor_id(address):
    return hmac.new(key(), ('ip:' + address).encode(), hashlib.sha256).hexdigest()[:24]


def allow(bucket, limits, now=None):
    """Record an event in bucket if every (window, max) limit allows it."""
    now = time.monotonic() if now is None else now
    longest = max(window for window, _ in limits)
    with _lock:
        events = _events[bucket]
        while events and events[0] <= now - longest:
            events.popleft()
        for window, most in limits:
            if sum(1 for t in events if t > now - window) >= most:
                return False
        events.append(now)
        if len(_events) > 50000:  # Bound memory if many addresses appear.
            for name in [n for n, e in _events.items() if not e][:25000]:
                del _events[name]
        return True


# ---------------------------------------------------------------- proof of work

def sign(text):
    return hmac.new(key(), text.encode(), hashlib.sha256).hexdigest()


def new_challenge(now=None):
    now = int(time.time() if now is None else now)
    salt = f'{secrets.token_hex(12)}?expires={now + CHALLENGE_TTL}&issued={now}&'
    number = POW_MIN + secrets.randbelow(POW_MAX - POW_MIN + 1)
    challenge = hashlib.sha256(f'{salt}{number}'.encode()).hexdigest()
    return {'algorithm': 'SHA-256', 'challenge': challenge, 'maxnumber': POW_MAX,
            'salt': salt, 'signature': sign(challenge)}


def check_solution(solution, now=None):
    """Return None if the solved puzzle is valid and unused, else a reason."""
    now = int(time.time() if now is None else now)
    if not isinstance(solution, dict):
        return 'missing'
    algorithm, challenge = solution.get('algorithm'), solution.get('challenge')
    salt, signature, number = solution.get('salt'), solution.get('signature'), solution.get('number')
    if algorithm != 'SHA-256' or not all(isinstance(v, str) for v in (challenge, salt, signature)):
        return 'malformed'
    if not isinstance(number, int) or isinstance(number, bool) or not 0 <= number <= POW_MAX:
        return 'malformed'
    if len(salt) > 100 or not re.fullmatch(r'[0-9a-f]{64}', challenge):
        return 'malformed'
    if not hmac.compare_digest(sign(challenge), signature):
        return 'forged'
    if not hmac.compare_digest(hashlib.sha256(f'{salt}{number}'.encode()).hexdigest(), challenge):
        return 'wrong'
    params = dict(re.findall(r'(\w+)=(\d+)', salt.split('?', 1)[-1]))
    expires, issued = int(params.get('expires', 0)), int(params.get('issued', 0))
    if expires < now:
        return 'expired'
    if now - issued < MIN_SECONDS_TO_POST:
        return 'too-fast'
    with _lock:
        db().execute('DELETE FROM used_challenges WHERE expires < ?', (now,))
        try:
            db().execute('INSERT INTO used_challenges (challenge, expires) VALUES (?, ?)', (challenge, expires))
        except sqlite3.IntegrityError:
            return 'reused'
    return None


# ---------------------------------------------------------------- content

def validate(data):
    """Return (name, score) or raise ValueError with a reason."""
    name, score = data.get('name'), data.get('score')
    if not isinstance(name, str) or len(name) > 200:
        raise ValueError('Invalid name.')
    if not isinstance(score, int) or isinstance(score, bool) or not 1 <= score <= SCORE_MAX:
        raise ValueError('Invalid score.')
    name = re.sub(r'[^\x20-\x7e]', '', name)
    name = re.sub(r' {2,}', ' ', name).strip()[:NAME_MAX].strip()
    return (name or 'Space Cadet'), score


# ---------------------------------------------------------------- HTTP

class Handler(BaseHTTPRequestHandler):
    server_version = 'pinball-scores'
    sys_version = ''
    timeout = 15

    def log_message(self, *args):
        pass  # No request log: visitor addresses are never written to disk.

    def _send(self, status, data=None, cache='no-store'):
        body = b'' if data is None else json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
        self.send_response(status)
        self.send_header('Cache-Control', cache)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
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

    def _path(self):
        return self.path.split('?', 1)[0].rstrip('/')

    def _visitor(self):
        forwarded = (self.headers.get('X-Forwarded-For') or '').split(',')[-1].strip()
        return visitor_id(forwarded or self.client_address[0])

    def do_OPTIONS(self):
        if self._path() in (BASE, BASE + '/challenge'):
            self._send(204 if self.headers.get('Origin') in ALLOWED_ORIGINS else 403)
        else:
            self._send(404, {'error': 'Not found'})

    def do_GET(self):
        path = self._path()
        try:
            if path == BASE:
                return self._send(200, {'scores': top()}, cache='no-cache')
            if path == BASE + '/challenge':
                if self.headers.get('Origin') not in ALLOWED_ORIGINS:
                    return self._send(403, {'error': 'Origin not permitted'})
                if not allow('c:' + self._visitor(), CHALLENGE_LIMITS) or not allow('c:*', GLOBAL_CHALLENGE_LIMITS):
                    return self._send(429, {'error': 'Too many attempts. Please try again later.'})
                return self._send(200, new_challenge())
        except sqlite3.Error as error:
            print(f'Pinball scores read failed: {error}', file=sys.stderr)
            return self._send(503, {'error': 'High scores are unavailable right now.'})
        self._send(404, {'error': 'Not found'})

    def do_POST(self):
        if self._path() != BASE:
            return self._send(404, {'error': 'Not found'})
        if self.headers.get('Origin') not in ALLOWED_ORIGINS:
            return self._send(403, {'error': 'Origin not permitted'})
        if not (self.headers.get('Content-Type') or '').lower().startswith('application/json'):
            return self._send(415, {'error': 'JSON required'})
        try:
            length = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            length = -1
        if length <= 0 or length > MAX_BODY:
            return self._send(413, {'error': 'Too long.'})
        try:
            data = json.loads(self.rfile.read(length).decode('utf-8'))
            if not isinstance(data, dict):
                raise ValueError
        except (ValueError, UnicodeDecodeError):
            return self._send(400, {'error': 'Invalid request.'})
        try:
            problem = check_solution(data.get('altcha'))
            if problem:
                return self._send(403, {'error': 'Verification failed.', 'reason': problem})
            try:
                name, score = validate(data)
            except ValueError as error:
                return self._send(400, {'error': str(error)})
            visitor = self._visitor()
            if not allow('p:' + visitor, POST_LIMITS) or not allow('p:*', GLOBAL_POST_LIMITS):
                return self._send(429, {'error': 'Too many scores. Please try again later.'})
            rank = store(name, score)
            return self._send(201, {'ok': True, 'rank': rank, 'scores': top()})
        except sqlite3.Error as error:
            print(f'Pinball scores write failed: {error}', file=sys.stderr)
            return self._send(503, {'error': 'High scores are unavailable right now.'})

    def _not_allowed(self):
        self._send(405, {'error': 'Method not allowed'})

    do_PUT = do_DELETE = do_PATCH = _not_allowed


# ---------------------------------------------------------------- owner CLI

ADMIN_HELP = '''Pinball high scores. Run on the VPS, or from the Mac as:
  ssh root@100.96.43.17 pinball-scores <command>

Commands:
  list [N]       Show the top N scores, shown and hidden (default 30)
  hide ID...     Take scores off the table but keep them
  show ID...     Put hidden scores back
  delete ID...   Delete scores for good
  export         Print every score as JSON (a backup)
'''


def admin(args):
    out = sys.stdout
    command = args[0] if args else 'help'
    ids = []
    if command in ('hide', 'show', 'delete'):
        try:
            ids = [int(a) for a in args[1:]]
        except ValueError:
            ids = []
        if not ids:
            print(f'Usage: pinball-scores {command} ID [ID...]', file=sys.stderr)
            return 2
    if command == 'list':
        limit = int(args[1]) if len(args) > 1 and args[1].isdigit() else 30
        rows = db().execute('SELECT id, created_utc, status, score, name FROM scores '
                            'ORDER BY score DESC, id ASC LIMIT ?', (limit,)).fetchall()
        if not rows:
            print('(no scores yet)', file=out)
        for r in rows:
            print(f'#{r[0]:<5} {r[2]:<6} {r[1]}  {r[3]:>13,}  {r[4]}', file=out)
    elif command in ('hide', 'show'):
        status = 'hidden' if command == 'hide' else 'shown'
        for entry in ids:
            changed = db().execute('UPDATE scores SET status = ? WHERE id = ?', (status, entry)).rowcount
            print(f'#{entry}: {status}' if changed else f'#{entry}: no such score', file=out)
    elif command == 'delete':
        for entry in ids:
            changed = db().execute('DELETE FROM scores WHERE id = ?', (entry,)).rowcount
            print(f'#{entry}: deleted' if changed else f'#{entry}: no such score', file=out)
    elif command == 'export':
        rows = db().execute('SELECT id, created_utc, status, score, name FROM scores ORDER BY id').fetchall()
        json.dump([dict(zip(('id', 'created', 'status', 'score', 'name'), r)) for r in rows], out, indent=2)
        print(file=out)
    else:
        print(ADMIN_HELP, file=out)
        return 0 if command in ('help', '-h', '--help') else 2
    return 0


def main():
    if len(sys.argv) > 1 and sys.argv[1] == 'admin':
        sys.exit(admin(sys.argv[2:]))
    key()
    db()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.daemon_threads = True
    print(f'Pinball scores listening on {HOST}:{PORT}', flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
