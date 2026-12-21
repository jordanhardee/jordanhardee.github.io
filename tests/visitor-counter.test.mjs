import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const css = read('css/style.css');
const script = read('js/visitor-counter.js');
const map = read('assets/world-map.svg');
const gcTag = '<script data-goatcounter="https://stats.jordanhardee.com/count" async src="https://stats.jordanhardee.com/count.js"></script>';

test('the desktop loads GoatCounter from the self-hosted stats site (the game pages open inside it)', () => {
  assert.equal(html.split(gcTag).length - 1, 1);
});

test('the widget reads published totals, starts hidden and sits at the bottom right', () => {
  assert.match(html, /id="site-visit-counter"[^>]*data-stats-endpoint="https:\/\/stats\.jordanhardee\.com\/visitors\.json"[^>]*hidden/);
  assert.match(html, /id="visitor-stats-map" data-map="assets\/world-map\.svg"/);
  assert.match(css, /\.site-visit-counter \{ position:fixed; right:12px; bottom:calc\(var\(--xp-taskbar-height\) \+ 12px\)/);
  assert.doesNotMatch(css, /site-visit-counter \{ bottom:calc\(var\(--xp-taskbar-height\) \+ 130px\)/);
  assert.doesNotMatch(script, /sessionStorage|localStorage|document\.cookie|POST/);
});

test('the world map has one shape per country, keyed by GoatCounter country code', () => {
  const ids = [...map.matchAll(/<path id="([A-Z]{2})"/g)].map(m => m[1]);
  assert.ok(ids.length > 170);
  assert.equal(new Set(ids).size, ids.length);
  for (const code of ['US', 'GB', 'BR', 'IN', 'AU', 'XK']) assert.ok(ids.includes(code), code);
});

function el(id) {
  return {
    id, hidden: id === 'site-visit-counter', textContent: '', attrs: {}, children: null,
    dataset: id === 'site-visit-counter' ? { statsEndpoint: 'https://stats.jordanhardee.com/visitors.json' }
      : id === 'visitor-stats-map' ? { map: 'assets/world-map.svg' } : {},
    addEventListener() {}, setAttribute(k, v) { this.attrs[k] = v; },
    replaceChildren(...c) { this.children = c; },
  };
}

async function run(fetchImpl) {
  const nodes = Object.fromEntries(['site-visit-counter', 'site-visit-digits', 'visitor-stats-total', 'visitor-stats-today',
    'visitor-stats-since', 'visitor-stats-status', 'visitor-stats-map', 'visitor-stats-countries'].map(id => [id, el(id)]));
  const painted = {};
  const svg = {
    nodeName: 'svg', setAttribute() {},
    querySelectorAll: () => [{ id: 'US', querySelector: () => ({ textContent: 'United States' }) }],
    getElementById: code => ({
      style: { setProperty: (k, v) => { painted[code] = v; } },
      classList: { add() {} },
      querySelector: () => ({ set textContent(v) { painted[`${code}-title`] = v; } }),
    }),
  };
  const requests = [];
  vm.runInNewContext(script, {
    document: { getElementById: id => nodes[id], dispatchEvent() {} },
    DOMParser: class { parseFromString() { return { documentElement: svg }; } },
    CustomEvent: class {},
    fetch: (url, opts) => { requests.push([url, opts]); return fetchImpl(url); },
    console,
  });
  await new Promise(resolve => setTimeout(resolve, 20));
  return { nodes, painted, requests };
}

test('shows the total, today and the map without sending anything', async () => {
  const data = { total: 1234, today: 7, since: '2026-12-21', countries: { US: 9, GB: 3, '<x>': 4, FR: -1 } };
  const { nodes, painted, requests } = await run(async url => ({
    ok: true, json: async () => data, text: async () => '<svg></svg>', url,
  }));
  assert.equal(nodes['site-visit-counter'].hidden, false);
  assert.equal(nodes['site-visit-digits'].textContent, '00001234');
  assert.equal(nodes['visitor-stats-today'].textContent, '7');
  assert.equal(painted.US, '1.000');
  assert.ok(Number(painted.GB) < 1);
  assert.equal(Object.keys(painted).filter(k => !k.endsWith('-title')).sort().join(), 'GB,US');
  assert.equal(requests[0][1].credentials, 'omit');
  assert.equal(requests[0][1].method, undefined);
});

test('stays hidden when the counter is down or returns junk', async () => {
  for (const reply of [{ ok: false }, { ok: true, json: async () => ({ total: 'lots' }) }]) {
    const { nodes } = await run(async () => reply);
    assert.equal(nodes['site-visit-counter'].hidden, true);
  }
});
