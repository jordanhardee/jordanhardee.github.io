import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const load = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const site = load('index.html');
const css = load('css/style.css');
const player = load('js/space-cadet-pinball.js');
const workflow = load('.github/workflows/static.yml');

test('Space Cadet Pinball is an XP desktop shortcut that opens its window', () => {
  const grid = site.indexOf('class="nostalgia-icon-grid"');
  const virtualBox = site.indexOf('src="assets/nostalgia/xp/virtualbox.png"');
  const shortcut = site.indexOf('id="space-cadet-pinball-shortcut"');
  const macGrid = site.indexOf('nostalgia-mac-section');
  assert.ok(grid > 0 && virtualBox > grid && shortcut > virtualBox && shortcut < macGrid);
  assert.match(site, /class="xp-desktop-shortcut nostalgia-launcher pinball-shortcut" id="space-cadet-pinball-shortcut" data-launch="space-cadet-pinball" type="button"/);
  assert.match(site, /<img src="assets\/nostalgia\/xp\/space-cadet-pinball\.png" alt=""><span class="xp-desktop-shortcut-arrow">➚<\/span>/);
  assert.match(site, /class="xp-desktop-shortcut-label">Space Cadet Pinball<\/span>/);
  assert.match(load('js/nostalgia-apps.js'), /\.nostalgia-launcher\[data-launch\]/);
  assert.match(css, /\.nostalgia-icon-grid \.pinball-shortcut \.xp-desktop-shortcut-label \{ white-space:normal; \}/);
  const icon = readFileSync(new URL('../assets/nostalgia/xp/space-cadet-pinball.png', import.meta.url));
  assert.equal(icon.toString('hex', 0, 4), '89504e47');
});

test('Pinball is also in Start > Games and the taskbar, and is not Nostalgia-only', () => {
  assert.match(site, /id="xp-folder-games"[\s\S]*data-open-window="space-cadet-pinball"/);
  assert.match(site, /data-window="space-cadet-pinball" aria-label="Restore 3D Pinball"/);
  assert.match(site, /data-window="space-cadet-pinball" aria-labelledby="pinball-heading"/);
  assert.match(load('js/window-manager.js'), /'space-cadet-pinball': \[612, 502\]/);
  assert.match(load('js/window-manager.js'), /'space-cadet-pinball': '3D Pinball'/);
  assert.match(load('js/module-fullscreen.js'), /'space-cadet-pinball': '3D Pinball'/);
  assert.doesNotMatch(load('js/module-fullscreen.js'), /nostalgiaOnlyApps = new Set\([^)]*space-cadet-pinball/);
  assert.match(site, /js\/space-cadet-pinball\.js\?v=/);
});

test('the game is lazy-loaded from alula\'s hosted build in a sandboxed frame', () => {
  assert.match(site, /id="pinball-frame"[^>]*data-src="https:\/\/pinball\.alula\.me\/"/);
  assert.doesNotMatch(site, /id="pinball-frame"[^>]* src=/);
  assert.match(site, /id="pinball-frame"[^>]*sandbox="allow-scripts allow-same-origin allow-pointer-lock"/);
  assert.match(site, /id="pinball-frame"[^>]*allow="autoplay; fullscreen; gamepad"/);
  assert.match(site, /href="https:\/\/pinball\.alula\.me\/" target="_blank" rel="noopener noreferrer">⛶ OPEN IN NEW TAB/);
  // Microsoft's game data stays on alula's site, not in this repository or its build.
  for (const file of ['SpaceCadetPinball.data', 'SpaceCadetPinball.wasm', 'PINBALL.DAT']) {
    assert.ok(!existsSync(new URL(`../${file}`, import.meta.url)), `${file} should not be committed`);
    assert.ok(!workflow.includes(file), `${file} should not be fetched by the Pages build`);
  }
  assert.match(load('js/music.js'), /gameWindows = new Set\(\['doom', 'space-cadet-pinball'\]\)/);
  assert.match(site, /k4zmu2a's decompilation<\/a> \(MIT\)/);
});

test('only the 600 × 440 canvas shows, cropped safely inside its edges', () => {
  // alula's canvas spans x 10–610 and starts at y ≈ 29–30 (its title bar
  // depends on fonts). Show x 12–608 and y 32–466: 2 px inside every edge.
  assert.match(css, /\.pinball-viewport \{[^}]*width:596px; height:434px; overflow:hidden;/);
  assert.match(css, /\.pinball-viewport iframe \{[^}]*left:-12px; top:-32px;[^}]*width:620px; height:500px;/);
  assert.match(player, /const tableWidth = 596;/);
  assert.match(player, /const tableHeight = 434;/);
});

test('the table scales to fit its window and receives keyboard focus on load', () => {
  const listeners = new Map();
  const on = (key, fn) => listeners.set(key, fn);
  const module = { classList: { contains: name => name === 'module-closed' ? closed : false } };
  let closed = false;
  let focused = 0;
  const stage = { clientWidth: 1192, clientHeight: 1302 };
  const viewport = { style: {} };
  const frame = {
    getAttribute: name => (name === 'src' ? 'https://pinball.alula.me/' : null),
    closest: () => module,
    focus: () => { focused += 1; },
    addEventListener: (name, fn) => on(`frame:${name}`, fn),
  };
  let observed = null;
  class ResizeObserver {
    constructor(fn) { this.fn = fn; }
    observe(target) { observed = target; listeners.set('resize', this.fn); }
  }
  const document = {
    getElementById: id => ({ 'pinball-stage': stage, 'pinball-viewport': viewport, 'pinball-frame': frame })[id],
    addEventListener: (name, fn) => on(`document:${name}`, fn),
  };
  const window = { requestAnimationFrame: fn => fn(), addEventListener() {} };
  vm.runInNewContext(player, { document, window, ResizeObserver });
  assert.equal(observed, stage);
  assert.equal(viewport.style.transform, 'translate(-50%, -50%) scale(2)');
  stage.clientWidth = 298;
  stage.clientHeight = 900;
  listeners.get('resize')();
  assert.equal(viewport.style.transform, 'translate(-50%, -50%) scale(0.5)');
  stage.clientWidth = 0; // Closed windows keep their last scale.
  listeners.get('resize')();
  assert.equal(viewport.style.transform, 'translate(-50%, -50%) scale(0.5)');
  listeners.get('frame:load')();
  assert.equal(focused, 1);
  closed = true;
  listeners.get('frame:load')();
  assert.equal(focused, 1);
});
