import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const load = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const site = load('index.html');
const css = load('css/style.css');
const player = load('js/space-cadet-pinball.js');
const launcher = load('pinball.html');
const workflow = load('.github/workflows/static.yml');
const PINBALL_REV = 'a93547299a2ed7bd602630c0be3a43648e25a886';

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
  assert.match(load('js/window-manager.js'), /'space-cadet-pinball': \[614, 508\]/);
  assert.match(load('js/window-manager.js'), /'space-cadet-pinball': '3D Pinball'/);
  assert.match(load('js/module-fullscreen.js'), /'space-cadet-pinball': '3D Pinball'/);
  assert.doesNotMatch(load('js/module-fullscreen.js'), /nostalgiaOnlyApps = new Set\([^)]*space-cadet-pinball/);
  assert.match(site, /js\/space-cadet-pinball\.js\?v=/);
});

test('the game is self-hosted: pinned, checksum-verified and fetched at build time', () => {
  assert.match(site, /id="pinball-frame"[^>]*data-src="\.\/pinball\.html\?embedded=1&amp;v=[^"]+"/);
  assert.doesNotMatch(site, /id="pinball-frame"[^>]* src=/);
  assert.match(site, /id="pinball-frame"[^>]*allow="autoplay; fullscreen; gamepad"/);
  assert.match(site, /href="\.\/pinball\.html\?v=[^"]+" target="_blank" rel="noopener noreferrer">⛶ OPEN IN NEW TAB/);
  // pinball.alula.me is credited, never loaded.
  assert.equal(site.split('pinball.alula.me').length - 1, 1);
  assert.match(workflow, new RegExp(`PINBALL_REV=${PINBALL_REV}`));
  assert.match(workflow, /raw\.githubusercontent\.com\/alula\/SpaceCadetPinball\/\$PINBALL_REV\/\$file/);
  for (const [hash, file] of [
    ['7b79176a84fda4463f53d0bf3588aac57596d63715166904ad32dd3978db5610', 'SpaceCadetPinball.js'],
    ['842e7313bf64f22bf1b0214ced3d143a13e5b0f06113996a3b4a19e6f7c1c857', 'SpaceCadetPinball.wasm'],
    ['53eea8defa123fc74d602fb89fea87afdaedd93ab8d106f46c75130ce5afd902', 'SpaceCadetPinball.data'],
  ]) {
    assert.match(workflow, new RegExp(`'${hash}' assets/pinball/${file.replace('.', '\\.')}`));
    assert.match(load('.gitignore'), new RegExp(`^/assets/pinball/${file.replace('.', '\\.')}$`, 'm'));
  }
  assert.match(workflow, /sha256sum --check --status\n\s+test -s assets\/pinball\/LICENSE/);
  assert.match(workflow, /pinball\.html assets\/pinball\/SpaceCadetPinball\.wasm assets\/pinball\/SpaceCadetPinball\.data/);
  assert.match(load('assets/pinball/LICENSE'), /^MIT License/);
  assert.match(load('assets/pinball/SOURCES.md'), /remain the property of Microsoft/);
  assert.match(site, /self-hosted copy of <a href="https:\/\/pinball\.alula\.me\/"/);
});

test('the launcher loads only same-origin files from the pinned build', () => {
  assert.match(launcher, /<script async src="assets\/pinball\/SpaceCadetPinball\.js\?v=a935472"><\/script>/);
  assert.match(launcher, new RegExp(`var build = '${PINBALL_REV.slice(0, 7)}'`));
  for (const match of launcher.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
    assert.doesNotMatch(match[1], /^(?:https?:)?\/\//, `${match[1]} must be same-origin`);
  }
  assert.match(load('js/music.js'), /gameWindows = new Set\(\['doom', 'space-cadet-pinball', 'iji-run'\]\)/);
  assert.match(load('js/kali-soundtrack.js'), /'#doom-frame, #club-penguin-frame, #pinball-frame'/);
});

test('the 600 × 440 page is scaled to fit its window from outside', () => {
  assert.match(css, /\.pinball-viewport \{[^}]*width:600px; height:440px; overflow:hidden;/);
  assert.match(css, /\.pinball-viewport iframe \{[^}]*left:0; top:0;[^}]*width:600px; height:440px;/);
  assert.match(launcher, /#stage \{[^}]*width:600px; height:440px;/);
  assert.match(player, /const tableWidth = 600;/);
  assert.match(player, /const tableHeight = 440;/);
});

test('the table scales to fit its window and receives keyboard focus on load', () => {
  const listeners = new Map();
  const on = (key, fn) => listeners.set(key, fn);
  let closed = false;
  let focused = 0;
  const module = { classList: { contains: name => name === 'module-closed' ? closed : false } };
  const stage = { clientWidth: 1200, clientHeight: 1320 };
  const viewport = { style: {} };
  const frame = {
    getAttribute: name => (name === 'src' ? './pinball.html?embedded=1' : null),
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
  stage.clientWidth = 300;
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

function runLauncher(search = '?embedded=1') {
  const script = launcher.match(/<script>\n([\s\S]*?)<\/script>/)[1];
  const listeners = new Map();
  const element = () => {
    const classes = new Set();
    return {
      hidden: false, textContent: '', max: 0, value: 0,
      classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
      addEventListener: (name, fn) => listeners.set(`el:${name}`, fn),
    };
  };
  const elements = { canvas: element(), status: element(), 'status-text': element(), progress: element() };
  const parent = {};
  const context = {
    URLSearchParams,
    setInterval: () => 0,
    console: { log() {}, warn() {} },
    document: { body: element(), getElementById: id => elements[id] },
    location: { search, origin: 'https://jordanhardee.com' },
    parent,
    addEventListener: (name, fn) => listeners.set(`window:${name}`, fn),
  };
  context.window = context;
  vm.runInNewContext(script, context);
  return { Module: context.Module, elements, listeners, parent, body: context.document.body, window: context };
}

test('the launcher finds the pinned build, reports loading, and reveals the table', () => {
  const { Module, elements, body } = runLauncher();
  assert.ok(body.classList.contains('embedded'));
  assert.equal(Module.canvas, elements.canvas);
  assert.equal(Module.locateFile('SpaceCadetPinball.wasm', 'ignored/'), 'assets/pinball/SpaceCadetPinball.wasm?v=a935472');
  assert.equal(Module.locateFile('SpaceCadetPinball.data', ''), 'assets/pinball/SpaceCadetPinball.data?v=a935472');
  Module.setStatus('Downloading data... (1142709/2285418)');
  assert.equal(elements['status-text'].textContent, 'Loading 3D Pinball…');
  assert.equal(elements.progress.hidden, false);
  assert.equal(elements.progress.value / elements.progress.max, 0.5);
  Module.setStatus('Running...');
  assert.equal(elements['status-text'].textContent, 'Starting 3D Pinball…');
  assert.equal(elements.progress.hidden, true);
  assert.equal(elements.canvas.classList.contains('ready'), false);
  Module.setStatus('');
  assert.equal(elements.status.hidden, true);
  assert.equal(elements.canvas.classList.contains('ready'), true);
  assert.equal(runLauncher('').body.classList.contains('embedded'), false);
});

test('the launcher stops cleanly on errors and follows the Kali audio focus', async () => {
  const { Module, elements, listeners, parent } = runLauncher();
  let state = 'running';
  Module.SDL2 = { audioContext: {
    get state() { return state; },
    suspend: async () => { state = 'suspended'; },
    resume: async () => { state = 'running'; },
  } };
  const message = (data, origin = 'https://jordanhardee.com', source = parent) => listeners.get('window:message')({ data, origin, source });
  message({ type: 'xp:audio-focus', muted: true }, 'https://example.com');
  message({ type: 'xp:audio-focus', muted: true }, undefined, {});
  await Promise.resolve();
  assert.equal(state, 'running');
  message({ type: 'xp:audio-focus', muted: true });
  await Promise.resolve();
  assert.equal(state, 'suspended');
  message({ type: 'xp:audio-focus', muted: false });
  await Promise.resolve();
  assert.equal(state, 'running');

  listeners.get('window:error')();
  assert.match(elements['status-text'].textContent, /stopped/);
  Module.setStatus(''); // A crashed game never reveals a frozen table.
  assert.equal(elements.status.hidden, false);
  assert.equal(elements.canvas.classList.contains('ready'), false);
});

test('the game\'s start-up error boxes appear on the table, not as a site-wide alert', () => {
  const noGraphics = runLauncher();
  noGraphics.window.alert('Could not create renderer\n\nCouldn\'t find matching render driver');
  assert.equal(noGraphics.elements['status-text'].textContent,
    '3D Pinball could not start (Could not create renderer: Couldn\'t find matching render driver). It needs a browser with WebGL graphics turned on.');
  assert.equal(noGraphics.elements.status.hidden, false);
  const noData = runLauncher();
  noData.window.alert('Could not load game data');
  assert.match(noData.elements['status-text'].textContent, /\(Could not load game data\)\. Close and reopen it to try again\.$/);
  noData.Module.setStatus(''); // The message stays; the table stays hidden.
  assert.equal(noData.elements.status.hidden, false);
  assert.equal(noData.elements.canvas.classList.contains('ready'), false);
});
