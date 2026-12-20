import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
const script = readFileSync(new URL('../js/xp-session.js', import.meta.url), 'utf8');

test('Start menu footer is just Log Off and Turn Off Computer', () => {
  const footerStart = html.indexOf('<div class="xp-menu-bottom">');
  const footer = html.slice(footerStart, html.indexOf('</nav>', footerStart));
  assert.match(footer, /id="xp-menu-logoff"[^>]*>.*Log Off<\/span><\/button>/);
  assert.match(footer, /id="xp-menu-turnoff"[^>]*>.*Turn Off Computer<\/span><\/button>/);
  assert.doesNotMatch(footer, /xp-nostalgia-toggle|xp-menu-dismiss|Close Menu/);
  // The switches moved into the right-hand column.
  const side = html.slice(html.indexOf('<div class="xp-menu-side">'), html.indexOf('<div class="xp-menu-bottom">'));
  assert.match(side, /id="xp-nostalgia-toggle"/);
  assert.match(html, /js\/xp-session\.js\?v=/);
});

test('the dialog greys out the desktop gradually behind it', () => {
  assert.match(html, /id="xp-turnoff-dialog" role="dialog" aria-modal="true"/);
  for (const id of ['xp-session-standby', 'xp-session-turnoff', 'xp-session-restart', 'xp-session-switch', 'xp-session-logoff']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(css, /\.xp-session-fade\s*\{[^}]*backdrop-filter: grayscale\(0\)[^}]*transition: backdrop-filter 2\.4s/s);
  assert.match(css, /\.xp-session-fade\.is-gray\s*\{[^}]*backdrop-filter: grayscale\(1\)/s);
  assert.match(css, /@supports not \(\(backdrop-filter: grayscale\(1\)\)/);
});

function harness() {
  const timers = [];
  const docListeners = new Map();
  let assigned = null;
  function element(id, extra = {}) {
    const listeners = new Map();
    const classes = new Set();
    return {
      id, hidden: true, dataset: {}, textContent: '', offsetWidth: 1,
      classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
      addEventListener(type, fn) { listeners.set(type, fn); },
      fire(type, event = {}) { listeners.get(type)?.({ preventDefault() {}, stopPropagation() {}, ...event }); },
      setAttribute() {}, focus() {}, contains: () => false,
      querySelector: () => ({ focus() {} }), querySelectorAll: () => [],
      ...extra,
    };
  }
  const ids = ['xp-session-fade', 'xp-turnoff-dialog', 'xp-logoff-dialog', 'xp-session-screen', 'xp-session-saving-text', 'xp-start-menu', 'xp-start-button',
    'xp-menu-turnoff', 'xp-menu-logoff', 'xp-session-standby', 'xp-session-turnoff', 'xp-session-restart', 'xp-session-switch', 'xp-session-logoff',
    'xp-welcome-user', 'xp-welcome-power', 'xp-session-power-on'];
  const nodes = Object.fromEntries(ids.map(id => [id, element(id)]));
  nodes['xp-start-menu'].hidden = false;
  const cancel = element('cancel');
  const document = {
    activeElement: null,
    getElementById: id => nodes[id] || null,
    querySelectorAll: selector => (selector === '[data-session-cancel]' ? [cancel] : []),
    addEventListener: (type, fn) => docListeners.set(type, fn),
    dispatchEvent() {},
  };
  const sounds = [];
  const window = {
    xpSound: name => sounds.push(name),
    location: { href: 'https://jordanhardee.com/?x=1', assign: url => { assigned = url; } },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout() {},
  };
  vm.runInNewContext(script, { document, window, URL, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } } });
  const flush = () => { while (timers.length) timers.shift().fn(); };
  return { nodes, cancel, flush, docListeners, sounds, assigned: () => assigned };
}

test('Turn Off Computer opens the dialog, closes Start, and Cancel restores colour', () => {
  const { nodes, cancel, flush } = harness();
  nodes['xp-menu-turnoff'].fire('click');
  assert.equal(nodes['xp-start-menu'].hidden, true);
  assert.equal(nodes['xp-turnoff-dialog'].hidden, false);
  assert.equal(nodes['xp-logoff-dialog'].hidden, true);
  assert.equal(nodes['xp-session-fade'].hidden, false);
  assert.ok(nodes['xp-session-fade'].classList.contains('is-gray'));
  cancel.fire('click');
  assert.equal(nodes['xp-turnoff-dialog'].hidden, true);
  assert.ok(!nodes['xp-session-fade'].classList.contains('is-gray'));
  flush();
  assert.equal(nodes['xp-session-fade'].hidden, true);
});

test('Restart saves settings, then boots through Libreboot', () => {
  const { nodes, flush, assigned } = harness();
  nodes['xp-menu-turnoff'].fire('click');
  nodes['xp-session-restart'].fire('click');
  assert.equal(nodes['xp-session-screen'].hidden, false);
  assert.equal(nodes['xp-session-screen'].dataset.mode, 'saving');
  assert.equal(nodes['xp-session-saving-text'].textContent, 'Saving your settings...');
  flush();
  assert.equal(assigned(), 'https://jordanhardee.com/?x=1&boot=1');
});

test('Turn Off ends on a black screen whose power button boots again', () => {
  const { nodes, flush, assigned } = harness();
  nodes['xp-menu-turnoff'].fire('click');
  nodes['xp-session-turnoff'].fire('click');
  flush();
  assert.equal(nodes['xp-session-screen'].dataset.mode, 'off');
  nodes['xp-session-power-on'].fire('click');
  assert.match(assigned(), /boot=1/);
});

test('Log Off reaches the welcome screen and clicking the user returns to the desktop', () => {
  const { nodes, flush } = harness();
  nodes['xp-menu-logoff'].fire('click');
  assert.equal(nodes['xp-logoff-dialog'].hidden, false);
  nodes['xp-session-logoff'].fire('click');
  flush();
  assert.equal(nodes['xp-session-screen'].dataset.mode, 'welcome');
  nodes['xp-welcome-user'].fire('click');
  flush();
  assert.equal(nodes['xp-session-screen'].hidden, true);
  assert.equal(nodes['xp-session-fade'].hidden, true);
});

test('Stand By goes black and any key wakes it', () => {
  const { nodes, flush, docListeners } = harness();
  nodes['xp-menu-turnoff'].fire('click');
  nodes['xp-session-standby'].fire('click');
  assert.equal(nodes['xp-session-screen'].dataset.mode, 'standby');
  docListeners.get('keydown')({ key: 'a', preventDefault() {}, stopPropagation() {} });
  flush();
  assert.equal(nodes['xp-session-screen'].hidden, true);
});

test('only confirmed session actions play their corresponding XP sound', () => {
  const { nodes, sounds, flush } = harness();
  nodes['xp-menu-logoff'].fire('click');
  assert.deepEqual(sounds, []);
  nodes['xp-session-logoff'].fire('click');
  flush();
  nodes['xp-welcome-user'].fire('click');
  flush();
  nodes['xp-menu-turnoff'].fire('click');
  nodes['xp-session-turnoff'].fire('click');
  assert.deepEqual(sounds, ['Logoff', 'Logon', 'Shutdown']);
});
