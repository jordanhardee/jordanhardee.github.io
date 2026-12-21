import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const css = read('css/style.css');
const startMenu = read('js/start-menu.js');
const guestbook = read('js/guestbook.mjs');
const serverPath = new URL('../infrastructure/guestbook/server.py', import.meta.url).pathname;
const sha256 = text => createHash('sha256').update(text).digest('hex');

test('Guestbook.exe is a normal XP window that needs no GitHub account', () => {
  assert.match(html, /data-window="guestbook" data-api-endpoint="https:\/\/biblio\.jordanhardee\.com\/api\/guestbook"/);
  assert.match(html, /data-open-window="guestbook"/);
  assert.match(html, /class="xp-task-button module-task-hidden"[^>]*data-window="guestbook"/);
  assert.match(html, /id="guestbook-name"[^>]*maxlength="40"/);
  assert.match(html, /id="guestbook-message"[^>]*maxlength="600"/);
  assert.match(html, /class="guestbook-hp" aria-hidden="true">.*id="guestbook-website"[^>]*tabindex="-1"/);
  assert.match(html, /id="guestbook-robot" role="checkbox"/);
  assert.doesNotMatch(html, /giscus|GITHUB SIGN-IN REQUIRED|requires a GitHub account/i);
  assert.match(css, /\.guestbook-entry-message \{[^}]*white-space:pre-wrap/);
  assert.match(startMenu, /guestbook: new URL\('\.\/guestbook\.mjs\?v=20261221-selfhosted'/);
  assert.doesNotMatch(guestbook, /innerHTML|insertAdjacentHTML|outerHTML/);
});

function loadModule(fetch) {
  const handlers = new Map();
  const element = id => ({
    id, hidden: false, value: '', textContent: '', dataset: {}, children: [], disabled: false, maxLength: 600,
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(event, handler) { handlers.set(`${id}:${event}`, handler); },
    appendChild(child) { this.children.push(child); },
    append(...children) { this.children.push(...children); },
    replaceChildren() { this.children.length = 0; },
    click() { handlers.get(`${id}:click`)?.(); },
  });
  const ids = ['guestbook-form', 'guestbook-name', 'guestbook-message', 'guestbook-website', 'guestbook-count',
    'guestbook-robot', 'guestbook-robot-label', 'guestbook-submit', 'guestbook-form-status',
    'guestbook-entries', 'guestbook-status'];
  const nodes = Object.fromEntries(ids.map(id => [id, element(id)]));
  const panel = element('panel');
  panel.dataset.apiEndpoint = 'https://gb.example/api/guestbook';
  const document = {
    querySelector: selector => (selector === '[data-window="guestbook"]' ? panel : null),
    getElementById: id => nodes[id] || null,
    createElement: tag => element(tag),
    addEventListener(event, handler) { handlers.set(`document:${event}`, handler); },
  };
  let now = 1_000_000;
  const context = {
    document, fetch, console, Uint32Array, JSON, Promise, Math, Number, String, Array,
    Date: class extends Date { static now() { return now; } },
    setTimeout: (fn, ms) => { now += ms || 0; return setImmediate(fn); },
  };
  vm.runInNewContext(guestbook, context);
  return { nodes, handlers, context };
}

const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise(r => setImmediate(r)); };

test('the page solves the proof of work, posts plain text and renders entries with textContent', async () => {
  const salt = 'abc123?expires=9999999999&issued=1&';
  const challenge = { algorithm: 'SHA-256', challenge: sha256(`${salt}1234`), maxnumber: 5000, salt, signature: 'sig' };
  const entries = [{ id: 1, created: '2026-12-21T00:00:00Z', name: '<img src=x onerror=alert(1)>', message: 'hi\nthere' }];
  const posts = [];
  const fetch = async (url, options = {}) => {
    if (url.endsWith('/challenge')) return { ok: true, json: async () => challenge };
    if (options.method === 'POST') {
      posts.push(JSON.parse(options.body));
      return { ok: true, json: async () => ({ ok: true, status: 'published' }) };
    }
    assert.equal(url, 'https://gb.example/api/guestbook');
    return { ok: true, json: async () => ({ entries }) };
  };
  const { nodes, handlers } = loadModule(fetch);
  await settle();
  const item = nodes['guestbook-entries'].children[0];
  assert.equal(item.children[0].children[0].textContent, '<img src=x onerror=alert(1)>');
  assert.equal(item.children[1].textContent, 'hi\nthere');
  assert.equal(nodes['guestbook-status'].hidden, true);

  nodes['guestbook-name'].value = 'Jordan';
  nodes['guestbook-message'].value = 'Hello!';
  nodes['guestbook-website'].value = '';
  await handlers.get('guestbook-form:submit')({ preventDefault() {} });
  await settle();
  assert.equal(posts.length, 1);
  assert.deepEqual(posts[0].altcha, { algorithm: 'SHA-256', challenge: challenge.challenge, number: 1234, salt, signature: 'sig' });
  assert.equal(posts[0].name, 'Jordan');
  assert.equal(posts[0].website, '');
  assert.match(nodes['guestbook-form-status'].textContent, /Thanks for signing/);
  assert.equal(nodes['guestbook-message'].value, '');
});

test('the built-in SHA-256 matches Node for puzzle-sized inputs', () => {
  const { context } = loadModule(async () => ({ ok: false, json: async () => ({}) }));
  for (const text of ['', 'abc', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), 'a1b2c3d4e5f6a1b2c3d4e5f6?expires=1766000000&issued=1765999400&123456']) {
    assert.equal(context.sha256Hex(text), sha256(text), `length ${text.length}`);
  }
});

const hasPython = spawnSync('python3', ['--version']).status === 0;

test('the VPS service enforces the CAPTCHA, honeypot, limits and moderation', { skip: !hasPython && 'python3 missing' }, async () => {
  const state = mkdtempSync(join(tmpdir(), 'guestbook-'));
  const port = String(18000 + Math.floor(Math.random() * 1000));
  const env = { ...process.env, GUESTBOOK_STATE: state, GUESTBOOK_PORT: port, GUESTBOOK_POW_MAX: '2000' };
  const server = spawn('python3', [serverPath], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise((resolve, reject) => {
      server.stdout.on('data', chunk => String(chunk).includes('listening') && resolve());
      server.on('exit', code => reject(new Error(`server exited ${code}`)));
    });
    const base = `http://127.0.0.1:${port}/api/guestbook`;
    const headers = { Origin: 'https://jordanhardee.com', 'Content-Type': 'application/json' };
    const call = async (path, body, ip = '203.0.113.1') => {
      const response = await fetch(base + path, body === undefined ? { headers: { ...headers, 'X-Forwarded-For': ip } }
        : { method: 'POST', headers: { ...headers, 'X-Forwarded-For': ip }, body: JSON.stringify(body) });
      return { status: response.status, data: await response.json() };
    };
    const solved = async ip => {
      const { data } = await call('/challenge', undefined, ip);
      for (let n = 0; n <= data.maxnumber; n += 1) {
        if (sha256(`${data.salt}${n}`) === data.challenge) return { ...data, number: n };
      }
      throw new Error('unsolvable');
    };
    // The issue time is bound into the signed puzzle, so wait out the minimum.
    const backdate = altcha => new Promise(resolve => setTimeout(() => resolve(altcha), 4100));

    const early = await solved('203.0.113.1');
    assert.equal((await call('', { name: 'A', message: 'hello', altcha: early })).data.reason, 'too-fast');
    await backdate(early);
    const ok = await call('', { name: 'A <b>', message: 'hi <script>x</script>\u202e', altcha: early });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.status, 'published');
    assert.equal((await call('', { name: 'A', message: 'again', altcha: early })).data.reason, 'reused');
    const forged = { ...(await solved('203.0.113.2')), signature: 'f'.repeat(64) };
    assert.equal((await call('', { name: 'A', message: 'forged', altcha: forged }, '203.0.113.2')).data.reason, 'forged');
    assert.equal((await call('', { name: 'A', message: 'none' })).status, 403);

    const [held, trap] = await Promise.all([solved('203.0.113.3'), solved('203.0.113.4')]).then(list => Promise.all(list.map(backdate)));
    assert.equal((await call('', { name: 'B', message: 'see www.example.com', altcha: held }, '203.0.113.3')).data.status, 'published');
    assert.equal((await call('', { name: 'C', message: 'bot text', website: 'http://spam', altcha: trap }, '203.0.113.4')).status, 200);

    const list = await call('');
    assert.deepEqual(list.data.entries.map(e => [e.name, e.message]), [['B', 'see www.example.com'], ['A <b>', 'hi <script>x</script>']]);

    const admin = (...args) => spawnSync('python3', [serverPath, 'admin', ...args], { env, encoding: 'utf8' });
    assert.match(admin('pending').stdout, /\(nothing\)/);
    assert.doesNotMatch(admin('list').stdout, /bot text/);
    assert.match(admin('hide', '2').stdout, /#2: hidden/);
    assert.match(admin('delete', '1').stdout, /#1: deleted/);
    assert.deepEqual((await call('')).data.entries.map(e => e.id), []);
    assert.match(admin('approve', '2').stdout, /#2: published/);
    assert.deepEqual((await call('')).data.entries.map(e => e.id), [2]);
    assert.match(admin('mode', 'review').stdout, /review/);
  } finally {
    server.kill();
    rmSync(state, { recursive: true, force: true });
  }
});
