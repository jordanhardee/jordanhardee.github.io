import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const script = readFileSync(new URL('../js/start-menu.js', import.meta.url), 'utf8');

function makePage(withAudio, muted = false) {
  let clicks = 0;
  let sounds = 0;
  let update;
  let label;
  const attributes = {};
  const start = {
    addEventListener(type, handler) { if (type === 'click') clicks = handler; },
    setAttribute(name, value) { attributes[name] = value; },
    contains() { return false; },
  };
  const menu = {
    hidden: true,
    setAttribute(name, value) { if (name === 'aria-label') label = value; },
    querySelectorAll() { return []; },
    contains() { return false; },
  };
  const startLabel = { textContent: 'start' };
  class AudioMock {
    pause() {}
    play() {sounds++;return Promise.resolve();}
  }
  const document = {
    currentScript: { src: 'https://example.test/js/start-menu.js' },
    getElementById(id) {
      if (id === 'xp-fart-toggle') return { getAttribute: () => String(!muted) };
      return id === 'xp-start-button' ? start : id === 'xp-start-menu' ? menu : id === 'xp-start-label' ? startLabel : null; },
    addEventListener(type, fn) { if (type === 'xp:fart-mode') update = fn; },
  };
  const window = {};
  vm.runInNewContext(script, { document, window, URL, console, Math, ...(withAudio ? {Audio:AudioMock} : {}) });
  return { boot: () => update(), open: () => clicks(), menu, attributes, startLabel, getSounds: () => sounds, getLabel: () => label, setMuted(value) { muted = value; update(); } };
}

test('fart plays on opening but not closing the XP menu', () => {
  const page = makePage(true);
  page.open();
  assert.equal(page.menu.hidden, false);
  assert.equal(page.getSounds(), 1);
  assert.equal(page.attributes['aria-expanded'], 'true');
  assert.equal(page.startLabel.textContent, 'fart');
  page.open();
  assert.equal(page.menu.hidden, true);
  assert.equal(page.getSounds(), 1);
  page.open();
  assert.equal(page.getSounds(), 2);
  assert.equal(page.startLabel.textContent, 'fart');
});

test('menu still opens if the browser has no Web Audio API', () => {
  const page = makePage(false);
  page.open();
  assert.equal(page.menu.hidden, false);
  assert.equal(page.getSounds(), 0);
});

test('disabling Fart Mode keeps the Start label and suppresses audio', () => {
  const page = makePage(true, true);
  page.open();
  assert.equal(page.menu.hidden, false);
  assert.equal(page.getSounds(), 0);
  assert.equal(page.startLabel.textContent, 'start');
});

test('Fart Mode changes both labels immediately while the menu is open', () => {
  const page = makePage(true);
  page.open();
  page.setMuted(true);
  assert.equal(page.startLabel.textContent, 'start');
  assert.equal(page.getLabel(), 'Start menu');
  page.open();
  page.open();
  assert.equal(page.getSounds(), 1);
  page.setMuted(false);
  assert.equal(page.startLabel.textContent, 'fart');
  assert.equal(page.getLabel(), 'Fart menu');
  assert.equal(page.getSounds(), 1);
});

test('a new visitor gets the enabled menu and bundled sound', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="cp-fart" checked/);
  assert.match(html, /id="xp-fart-toggle"[^>]*aria-checked="true"/);
  assert.match(script, /new Audio\('data:audio\/mpeg;base64,/);
});

test('after booting it says start, and only turns into fart once clicked', () => {
  const page = makePage(true);
  page.boot(); // the saved Fart Mode setting is applied as the page loads
  assert.equal(page.startLabel.textContent, 'start');
  assert.equal(page.getLabel(), 'Start menu');
  assert.equal(page.getSounds(), 0);
  page.open();
  assert.equal(page.getSounds(), 1);
  assert.equal(page.startLabel.textContent, 'fart');
  assert.equal(page.getLabel(), 'Fart menu');
});
