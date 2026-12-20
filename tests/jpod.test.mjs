import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const html = read('index.html');
const jpod = read('js/jpod.js');
const jpodCss = read('css/jpod.css');
const icons = read('js/desktop-icons.js');
const style = read('css/style.css');
const manager = read('js/window-manager.js');
const fullscreen = read('js/module-fullscreen.js');

test('the iOS folder opens a resizable XP window holding the jPod', () => {
  assert.match(html, /<link rel="stylesheet" href="css\/jpod\.css\?v=/);
  assert.match(html, /<script src="js\/jpod\.js\?v=/);
  assert.match(html, /data-window="ios-device" aria-label="Restore iOS"/);
  assert.match(manager, /'ios-device': \[440, 830\]/);
  assert.match(fullscreen, /nostalgiaOnlyApps = new Set\(\[[^\]]*'ios-device'/);
  for (const id of ['jpod', 'jpod-screen', 'jpod-lock', 'jpod-slider-knob', 'jpod-home-button', 'jpod-sleep', 'jpod-pages', 'jpod-app-view']) {
    assert.match(html, new RegExp(`id="${id}"`), `${id} missing`);
  }
});

test('the device and stock app icons are original artwork bundled locally', () => {
  for (const name of ['folder', 'calculator', 'clock', 'notes', 'photos', 'settings', 'weather', 'videos', 'mail', 'web', 'music']) {
    const path = new URL(`assets/jpod/${name}.svg`, root);
    assert.ok(existsSync(path), `${name}.svg missing`);
    assert.match(readFileSync(path, 'utf8'), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  }
  assert.doesNotMatch(html.slice(html.indexOf('data-window="ios-device"'), html.indexOf('data-window="cmd-terminal"')), /apple|iPod/i);
});

test('working apps, dead icons, and desktop hand-offs are all wired', () => {
  for (const app of ['calculator', 'clock', 'notes', 'photos', 'calendar', 'settings', 'ifile', 'terminal']) {
    assert.match(html, new RegExp(`data-app="${app}"`));
    assert.match(jpod, new RegExp(`\\b${app}\\(root\\)`), `${app} has no builder`);
  }
  assert.match(html, /data-xp-open="contact"/);
  assert.match(html, /data-xp-open="internet-explorer"/);
  assert.match(html, /data-action="music"/);
  assert.match(html, /title="Not every icon opens"/);
  assert.match(jpod, /Not every icon opens something/);
});

test('the jPod stays offline and treats typed input as text', () => {
  assert.doesNotMatch(jpod, /fetch\(|XMLHttpRequest|WebSocket|eval\(|new Function|innerHTML/);
  assert.match(jpod, /line = input\.value\.trim\(\)\.slice\(0, 200\)/);
  assert.match(jpod, /out\.textContent \+=/);
});

test('lock screen, wiggle, respring and hidden overlays behave like 2010', () => {
  assert.match(jpod, /offset >= maxSlide\(\) - 4\) unlock\(\)/);
  assert.match(jpod, /device\.classList\.add\('is-wiggling'\)/);
  assert.match(jpod, /function doRespring\(\)/);
  assert.match(jpodCss, /\.jpod-app-view\[hidden\], \.jpod-respring\[hidden\] \{ display: none; \}/);
  assert.match(jpodCss, /@media \(prefers-reduced-motion: reduce\)/);
});

test('desktop icons can be dragged but always snap back, and a drag never launches', () => {
  assert.match(html, /<script src="js\/desktop-icons\.js\?v=/);
  assert.match(icons, /\.nostalgia-desktop-icon, \.xp-desktop-shortcut/);
  assert.match(icons, /icon\.style\.transform = ''/);
  assert.match(icons, /swallowClickUntil = performance\.now\(\) \+ 350/);
  assert.match(icons, /event\.stopImmediatePropagation\(\)/);
  assert.match(style, /\.xp-draggable-icon\.is-returning \{ transition: transform \.3s/);
  assert.match(style, /\.nostalgia-desktop-icon\.is-selected span \{[^}]*background: #316ac5/s);
});

test('Windows XP typefaces: Tahoma UI, Trebuchet title bars, Franklin Gothic user name', () => {
  assert.match(style, /--xp-ui-font: Tahoma,/);
  assert.match(style, /--xp-title-font: "Trebuchet MS",/);
  assert.match(style, /--xp-franklin: "Franklin Gothic Medium",/);
  assert.match(style, /\.xp-menu-user-name,\n\.xp-start-menu \.xp-menu-user-name \{\n  font: 19px\/1\.2 var\(--xp-franklin\);/);
  assert.match(style, /\.xp-app-header h2,\n\.intel-header h2[^{]*\{\n  font-family: var\(--xp-title-font\);\n  font-weight: bold;/);
  assert.doesNotMatch(style, /\.xp-menu-user-name \{[^}]*"Mario"/);
  assert.ok(existsSync(new URL('assets/fonts/libre-franklin/OFL.txt', root)));
});

test('the desktop penguin just stands there', () => {
  assert.match(html, /class="club-penguin-standing" src="assets\/nostalgia\/club-penguin\/standing-penguin\.png"/);
  assert.doesNotMatch(style, /orange-penguin-dance/);
  assert.match(style, /\.club-penguin-standing \{ display: block; animation: none; transform: none; \}/);
});
