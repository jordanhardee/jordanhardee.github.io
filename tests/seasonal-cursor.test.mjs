import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

function load() {
  const window = { matchMedia: () => ({ matches: true }) };
  vm.runInNewContext(readFileSync(new URL('../js/seasonal-cursor.js', import.meta.url), 'utf8'), {
    window, Intl, Date, Math, Object, Map, Promise, setTimeout: () => 0, clearTimeout() {},
    fetch: () => new Promise(() => {}), CustomEvent: class {},
    document: { documentElement: { classList: { add() {}, remove() {} }, style: { setProperty() {}, removeProperty() {} } }, dispatchEvent() {} },
  });
  return window.XPCursor;
}
const C = load();
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const on = (y, m, d, h = 12, min = 0) => C.cursorFor(new Date(y, m - 1, d, h, min));

test('Easter and Orthodox Pascha match published dates', () => {
  for (const [y, w] of [[2024, '2024-03-31'], [2025, '2025-04-20'], [2026, '2026-04-05'], [2027, '2027-03-28'], [2038, '2038-04-25']]) assert.equal(iso(C.easter(y)), w);
  for (const [y, w] of [[2023, '2023-04-16'], [2024, '2024-05-05'], [2025, '2025-04-20'], [2026, '2026-04-12'], [2027, '2027-05-02']]) assert.equal(iso(C.pascha(y)), w);
  assert.equal(on(2026, 4, 5), '9398a');
  assert.equal(on(2026, 4, 12), '9398a');
  assert.equal(on(2026, 4, 6), '9735a');
});

test('first day of Hanukkah and Kwanzaa', () => {
  assert.equal(iso(C.hanukkah(2026)), '2026-12-05');
  assert.equal(iso(C.hanukkah(2027)), '2027-12-25');
  assert.equal(on(2026, 12, 5), '13516a');
  assert.equal(on(2026, 12, 6), '12577a');
  assert.equal(on(2026, 12, 26), '13523a');
});

test('seasons and runs, to the last minute', () => {
  assert.equal(on(2026, 6, 1), '9735a');
  assert.equal(on(2026, 10, 31, 23, 59), '10236a');
  assert.equal(on(2026, 11, 1, 0, 0), '9735a');
  assert.equal(on(2026, 11, 24), '9735a');
  assert.equal(on(2026, 11, 25, 0, 0), '8418a'); // Wednesday before Thanksgiving (Nov 26)
  assert.equal(on(2026, 11, 29, 23, 59), '8418a');
  assert.equal(on(2026, 11, 30, 0, 0), '12577a');
  assert.equal(on(2026, 12, 25, 23, 59), '12577a');
  assert.equal(on(2027, 1, 2, 23, 59), '8864a');
  assert.equal(on(2027, 1, 3), '9735a');
  assert.equal(on(2026, 2, 7), '9255a');
  assert.equal(on(2026, 2, 17), '9255a');
  assert.equal(on(2026, 2, 18), '9735a');
  assert.equal(on(2026, 3, 14), '10916a');
  assert.equal(on(2026, 3, 18), '10916a');
});

test('single days', () => {
  assert.equal(on(2026, 1, 19), '13602a'); // MLK Day
  assert.equal(on(2027, 1, 18), '13602a');
  assert.equal(on(2026, 2, 2), '13667a');
  assert.equal(on(2026, 5, 5), '9655a');
  assert.equal(on(2026, 7, 4), '10130a');
  assert.equal(on(2026, 9, 11), '7142');
  assert.equal(on(2026, 11, 11), '8507a');
});

test('every cursor file exists and is animated where the archive allows', () => {
  for (const id of ['9735a', '12577a', '9398a', '10236a', '8864a', '10916a', '8418a', '9255a', '13602a', '13667a', '9655a', '13516a', '13523a', '8507a', '7142', '10130a']) {
    const url = new URL(`../assets/cursors/seasonal/${id}.json`, import.meta.url);
    assert.ok(existsSync(url), id);
    const c = JSON.parse(readFileSync(url, 'utf8'));
    assert.equal(c.id, id);
    assert.equal(c.frames.length, c.delays.length);
    if (id !== '7142') assert.ok(c.frames.length > 1, `${id} animated`);
  }
});

test('index loads the seasonal cursor before CursorPhreak', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const a = html.indexOf('js/seasonal-cursor.js'), b = html.indexOf('js/cursor-phreak.js');
  assert.ok(a > 0 && a < b);
});
