#!/usr/bin/env python3
"""Self-hosted guestbook for jordanhardee.com, run on the VPS behind Caddy.

Python standard library only. Listens on 127.0.0.1 so only Caddy can reach it.

Abuse protection, in the order a submission meets it:
  * Proof-of-work CAPTCHA in the ALTCHA format: the server hands out an
    HMAC-signed SHA-256 puzzle that the browser must brute-force before posting.
    Each puzzle expires after 10 minutes, can be used once, and cannot be
    answered sooner than a few seconds after it was issued.
  * A hidden honeypot field; anything that fills it is silently discarded.
  * Per-visitor and site-wide rate limits on both puzzles and posts. Visitor
    addresses are only kept in memory, as keyed hashes, and never written to disk.
  * Strict length limits, control/invisible character stripping, and duplicate
    rejection. Messages are stored and returned as plain text; the page renders
    them with textContent, so no HTML from a visitor is ever interpreted.
  * Posts containing links are held for review instead of published, and the
    whole guestbook can be switched to "review" mode so every post waits.

Moderation from the Mac (see README.md):
    ssh root@100.96.43.17 guestbook list
    ssh root@100.96.43.17 guestbook delete 12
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
import unicodedata
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

STATE_DIR = os.environ.get('GUESTBOOK_STATE', '/var/lib/jordanhardee-guestbook')
DB_PATH = os.path.join(STATE_DIR, 'guestbook.sqlite3')
KEY_PATH = os.path.join(STATE_DIR, 'hmac.key')
HOST = os.environ.get('GUESTBOOK_HOST', '127.0.0.1')
PORT = int(os.environ.get('GUESTBOOK_PORT', '8791'))
ALLOWED_ORIGINS = {
    'https://jordanhardee.com',
    'https://www.jordanhardee.com',
    'https://jordanhardee.github.io',
}
EXTRA_ORIGINS = os.environ.get('GUESTBOOK_EXTRA_ORIGINS', '')
ALLOWED_ORIGINS |= {o.strip() for o in EXTRA_ORIGINS.split(',') if o.strip()}

BASE = '/api/guestbook'
MAX_BODY = 4096
NAME_MAX = 40
MESSAGE_MIN = 2
MESSAGE_MAX = 600
MAX_LINES = 12
PAGE_SIZE = 50
MAX_PENDING = 200

# Proof of work. The browser tries numbers 0..n until sha256(salt + n) matches;
# on average it does POW_MAX / 2 hashes, about a second on a phone.
POW_MAX = int(os.environ.get('GUESTBOOK_POW_MAX', '250000'))
POW_MIN = POW_MAX // 5
CHALLENGE_TTL = 600
MIN_SECONDS_TO_POST = 4

# Sliding-window limits: (seconds, max events).
POST_LIMITS = [(30, 1), (3600, 3), (86400, 8)]
CHALLENGE_LIMITS = [(600, 30)]
GLOBAL_POST_LIMITS = [(3600, 30), (86400, 150)]
GLOBAL_CHALLENGE_LIMITS = [(3600, 2000)]

URLISH = re.compile(r'(https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|ru|cn|xyz|top|info|biz|co|me|ly|gg|link|click|shop|site|online)\b|\[url|<a\s)', re.I)
# Bidi overrides, zero-width characters and other invisible format characters.
INVISIBLE = re.compile('[\u00ad\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]')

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
            CREATE TABLE IF NOT EXISTS entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_utc TEXT NOT NULL,
                name TEXT NOT NULL,
                message TEXT NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('published', 'pending', 'hidden')),
                digest TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_entries_status ON entries(status, id);
            CREATE INDEX IF NOT EXISTS idx_entries_digest ON entries(digest);
            CREATE TABLE IF NOT EXISTS used_challenges (
                challenge TEXT PRIMARY KEY,
                expires INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS settings (
                name TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
        ''')
    return _db


def setting(name, default):
    row = db().execute('SELECT value FROM settings WHERE name = ?', (name,)).fetchone()
    return row[0] if row else default


def now_utc():
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z')


def published(limit=PAGE_SIZE):
    rows = db().execute(
        "SELECT id, created_utc, name, message FROM entries WHERE status = 'published' "
        'ORDER BY id DESC LIMIT ?', (limit,)).fetchall()
    return [{'id': r[0], 'created': r[1], 'name': r[2], 'message': r[3]} for r in rows]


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

def clean(text, multiline):
    text = unicodedata.normalize('NFKC', text)
    text = INVISIBLE.sub('', text)
    text = text.replace('\r\n', '\n').replace('\r', '\n')
    keep = []
    for ch in text:
        cat = unicodedata.category(ch)
        if ch == '\n' and multiline:
            keep.append(ch)
        elif ch in '\t\n':
            keep.append(' ')
        elif cat[0] == 'C':
            continue  # control, format, private use, unassigned
        else:
            keep.append(ch)
    text = ''.join(keep)
    text = re.sub(r'[ \u00a0\u2000-\u200a\u3000]+', ' ', text)
    if multiline:
        text = re.sub(r' *\n *', '\n', text)
        text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()


def validate(data):
    """Return (name, message) or raise ValueError with a visitor-facing reason."""
    name, message = data.get('name'), data.get('message')
    if not isinstance(name, str) or not isinstance(message, str):
        raise ValueError('Please fill in your name and a message.')
    if len(name) > NAME_MAX * 4 or len(message) > MESSAGE_MAX * 4:
        raise ValueError('That is too long.')
    name, message = clean(name, False), clean(message, True)
    if not name:
        raise ValueError('Please enter a name.')
    if len(name) > NAME_MAX:
        raise ValueError(f'Names can be up to {NAME_MAX} characters.')
    if len(message) < MESSAGE_MIN:
        raise ValueError('Please write a message.')
    if len(message) > MESSAGE_MAX:
        raise ValueError(f'Messages can be up to {MESSAGE_MAX} characters.')
    if message.count('\n') >= MAX_LINES:
        raise ValueError(f'Please keep it under {MAX_LINES} lines.')
    if re.search(r'(.)\1{24,}', message):
        raise ValueError('That looks like keyboard mashing.')
    return name, message


def store(name, message):
    """Save an entry; return 'published', 'pending' or 'duplicate'."""
    digest = hashlib.sha256(re.sub(r'\W+', '', message.lower()).encode()).hexdigest()
    with _lock:
        if db().execute('SELECT 1 FROM entries WHERE digest = ? LIMIT 1', (digest,)).fetchone():
            return 'duplicate'
        review = setting('mode', 'open') == 'review' or URLISH.search(name + ' ' + message)
        status = 'pending' if review else 'published'
        if status == 'pending':
            pending = db().execute("SELECT COUNT(*) FROM entries WHERE status = 'pending'").fetchone()[0]
            if pending >= MAX_PENDING:
                return 'full'
        db().execute('INSERT INTO entries (created_utc, name, message, status, digest) VALUES (?, ?, ?, ?, ?)',
                     (now_utc(), name, message, status, digest))
    return status


# ---------------------------------------------------------------- HTTP

class Handler(BaseHTTPRequestHandler):
    server_version = 'guestbook'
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
        # Caddy (2.5+) sets X-Forwarded-For to the real client address and drops
        # any value the client sent, because no trusted_proxies are configured.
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
                return self._send(200, {'entries': published()}, cache='public, max-age=15')
            if path == BASE + '/challenge':
                if self.headers.get('Origin') not in ALLOWED_ORIGINS:
                    return self._send(403, {'error': 'Origin not permitted'})
                if not allow('c:' + self._visitor(), CHALLENGE_LIMITS) or not allow('c:*', GLOBAL_CHALLENGE_LIMITS):
                    return self._send(429, {'error': 'Too many attempts. Please try again later.'})
                return self._send(200, new_challenge())
        except sqlite3.Error as error:
            print(f'Guestbook read failed: {error}', file=sys.stderr)
            return self._send(503, {'error': 'The guestbook is unavailable right now.'})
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
            return self._send(413, {'error': 'That is too long.'})
        try:
            data = json.loads(self.rfile.read(length).decode('utf-8'))
            if not isinstance(data, dict):
                raise ValueError
        except (ValueError, UnicodeDecodeError):
            return self._send(400, {'error': 'Invalid request.'})

        try:
            problem = check_solution(data.get('altcha'))
            if problem:
                message = {
                    'expired': 'The verification expired. Please try again.',
                    'too-fast': 'That was quick! Please wait a moment and try again.',
                }.get(problem, 'Verification failed. Please try again.')
                return self._send(403, {'error': message, 'reason': problem})

            # A filled honeypot means a bot: pretend it worked and keep nothing.
            honeypot = data.get('website')
            if honeypot not in (None, ''):
                return self._send(200, {'ok': True, 'status': 'pending'})

            try:
                name, message = validate(data)
            except ValueError as error:
                return self._send(400, {'error': str(error)})

            visitor = self._visitor()
            if not allow('p:' + visitor, POST_LIMITS):
                return self._send(429, {'error': 'You have signed recently. Please come back later.'})
            if not allow('p:*', GLOBAL_POST_LIMITS):
                return self._send(429, {'error': 'The guestbook is very busy. Please try again later.'})

            status = store(name, message)
            if status == 'duplicate':
                return self._send(409, {'error': 'That message is already in the guestbook.'})
            if status == 'full':
                return self._send(503, {'error': 'The guestbook is not taking new posts right now.'})
            return self._send(201, {'ok': True, 'status': status})
        except sqlite3.Error as error:
            print(f'Guestbook write failed: {error}', file=sys.stderr)
            return self._send(503, {'error': 'The guestbook is unavailable right now.'})

    def _not_allowed(self):
        self._send(405, {'error': 'Method not allowed'})

    do_PUT = do_DELETE = do_PATCH = _not_allowed


# ---------------------------------------------------------------- moderation CLI

ADMIN_HELP = '''Guestbook moderation. Run on the VPS, or from the Mac as:
  ssh root@100.96.43.17 guestbook <command>

Commands:
  list [N]        Show the newest N entries of every status (default 30)
  pending         Show entries waiting for approval
  approve ID...   Publish held entries
  hide ID...      Take entries off the site but keep them
  delete ID...    Delete entries for good
  purge-pending   Delete every held entry
  mode            Show whether new posts publish at once or wait
  mode open       Publish new posts at once (posts with links still wait)
  mode review     Hold every new post until you approve it
  export          Print every entry as JSON
'''


def admin(args):
    out = sys.stdout
    command = args[0] if args else 'help'
    ids = []
    if command in ('approve', 'hide', 'delete'):
        try:
            ids = [int(a) for a in args[1:]]
        except ValueError:
            ids = []
        if not ids:
            print(f'Usage: guestbook {command} ID [ID...]', file=sys.stderr)
            return 2

    def show(rows):
        if not rows:
            print('(nothing)', file=out)
        for r in rows:
            text = r[4].replace('\n', '\n      ')
            print(f'#{r[0]:<4} {r[3]:<9} {r[1]}  {r[2]}\n      {text}\n', file=out)

    columns = 'id, created_utc, name, status, message'
    if command == 'list':
        limit = int(args[1]) if len(args) > 1 and args[1].isdigit() else 30
        show(db().execute(f'SELECT {columns} FROM entries ORDER BY id DESC LIMIT ?', (limit,)).fetchall())
    elif command == 'pending':
        show(db().execute(f"SELECT {columns} FROM entries WHERE status = 'pending' ORDER BY id").fetchall())
    elif command in ('approve', 'hide'):
        status = 'published' if command == 'approve' else 'hidden'
        for entry in ids:
            changed = db().execute('UPDATE entries SET status = ? WHERE id = ?', (status, entry)).rowcount
            print(f'#{entry}: {status}' if changed else f'#{entry}: no such entry', file=out)
    elif command == 'delete':
        for entry in ids:
            changed = db().execute('DELETE FROM entries WHERE id = ?', (entry,)).rowcount
            print(f'#{entry}: deleted' if changed else f'#{entry}: no such entry', file=out)
    elif command == 'purge-pending':
        changed = db().execute("DELETE FROM entries WHERE status = 'pending'").rowcount
        print(f'Deleted {changed} held entries.', file=out)
    elif command == 'mode':
        if len(args) > 1:
            if args[1] not in ('open', 'review'):
                print('Usage: guestbook mode [open|review]', file=sys.stderr)
                return 2
            db().execute('INSERT INTO settings (name, value) VALUES (?, ?) '
                         'ON CONFLICT(name) DO UPDATE SET value = excluded.value', ('mode', args[1]))
        mode = setting('mode', 'open')
        print({'open': 'open: new posts appear at once (posts with links wait for approval)',
               'review': 'review: every new post waits for your approval'}[mode], file=out)
    elif command == 'export':
        rows = db().execute(f'SELECT {columns} FROM entries ORDER BY id').fetchall()
        json.dump([dict(zip(('id', 'created', 'name', 'status', 'message'), r)) for r in rows],
                  out, ensure_ascii=False, indent=2)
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
    print(f'Guestbook listening on {HOST}:{PORT}', flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
