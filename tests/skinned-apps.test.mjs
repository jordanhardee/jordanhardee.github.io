import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const css = read('css/skinned-apps.css');

test('Brainrot Bonanza and Windows Media Player draw their own window frames', () => {
  assert.match(html, /<section class="xp-app-window media-panel skinned-window module-closed" data-window="media-player"/);
  assert.match(html, /<section class="xp-app-window slots-panel skinned-window module-closed" data-window="brainrot-slots"/);
  // Loaded after the theme stylesheets so XP colour schemes and Linux desktops don't restyle them.
  assert.ok(html.indexOf('css/skinned-apps.css') > html.indexOf('css/linux-themes.css'));
  assert.ok(html.indexOf('css/skinned-apps.css') > html.indexOf('css/luna.css'));
  assert.match(css, /html section\.skinned-window\.slots-panel\[data-window\] \{[^}]*width: min\(640px/);
  assert.match(css, /\.slots-panel\[data-window\] :is\(\.xp-text-decrease, \.xp-text-increase, \.xp-maximize\) \{ display: none; \}/);
  assert.match(css, /\.slots-panel\[data-window\] \.slots-body \{ zoom: \.72; \}/);
  assert.match(css, /html section\.skinned-window\.media-panel\[data-window\] \.xp-app-header \{[^}]*border-image: none;/);
  assert.match(read('js/window-manager.js'), /'brainrot-slots': \[640, 690\],/);
});

test('icons that do nothing yet live in a To Do folder instead of on the desktop', () => {
  const apps = read('js/desktop-apps.js');
  assert.match(html, /<section class="xp-app-window todo-folder-panel module-closed" data-window="todo-folder"/);
  assert.match(html, /id="todo-folder-grid"/);
  assert.match(apps, /const decorative = vintage\.filter\(el => !el\.matches\('button, a'\) \|\| el\.hasAttribute\('data-todo'\)\);/);
  assert.match(apps, /todoGrid\.append\(icon\);/);
  assert.match(apps, /folder\.dataset\.launch = 'todo-folder';/);
});

test('the startup chime is unlocked on the first key or click during the boot', () => {
  const panel = read('js/control-panel.js');
  assert.match(panel, /const SILENCE = 'data:audio\/wav;base64,/);
  assert.match(panel, /for \(const type of \['keydown', 'pointerdown', 'touchend', 'click'\]\) window\.addEventListener\(type, unlockAudio, true\);/);
  assert.match(panel, /document\.addEventListener\('libreboot:booted', \(\) => sound\('Startup'\)\);/);
});

test('fish turn round smoothly instead of flipping in one frame', () => {
  const tank = read('js/aquarium-background.js');
  assert.match(tank, /const step = dt \* Math\.PI \/ \.55;/);
  assert.match(tank, /context\.scale\(\(side < 0 \? -1 : 1\) \* Math\.max\(\.07, Math\.abs\(side\), f\.frontal \?\? 0\)/);
  assert.doesNotMatch(tank, /else if \(f\.vx < 0\) context\.scale\(-1, 1\);/);
});

test('the desktop collapses with the aquarium and the sign calls you a FISH MURDERER', () => {
  const collapse = read('js/aquarium-collapse.js');
  const tank = read('js/aquarium-background.js');
  assert.match(html, />MURDERER<\/text>/);
  assert.doesNotMatch(html, />KILLER<\/text>/);
  assert.match(html, /js\/aquarium-collapse\.js\?v=[\w-]+"/);
  assert.match(collapse, /if \(stage === 5\) collapse\(\);/);
  assert.match(collapse, /else if \(stage === 0 \|\| stage === 7\) restore\(\);/);
  assert.match(collapse, /3 \* GRAVITY \/ \(2 \* swing\.length\)/);
  // Fish wash out with the water before the tank runs dry: no flopping on the gravel.
  assert.match(tank, /const lastCatch = Math\.max\(\.04, Math\.min\(\.25, emptiesAt\(drain\.anchor\.y\) - CARRY \* \.55\)\);/);
  assert.doesNotMatch(tank, /stranded|flop/);
  assert.doesNotMatch(tank, /const gravity = 2600/);
});

test('tapping the glass annoys a fish, who dings, glares and eventually steals the pointer', () => {
  const tank = read('js/aquarium-background.js');
  assert.match(tank, /function knock\(\)/);
  assert.match(tank, /\[\[2093, \.22\], \[4186, \.07\], \[6279, \.03\]\]/); // high piano C7 ding
  assert.match(tank, /context\.fillStyle = '#ffd90f';\n\s+context\.fillText\('!', 0, 0\);/);
  assert.match(tank, /const ANNOYED_AT = 3;\n  const STEAL_AT = ANNOYED_AT \+ 1;/);
  assert.match(tank, /if \(grudge\.taps < ANNOYED_AT\) return;/); // the first taps only knock
  assert.match(tank, /if \(grudge\.taps === ANNOYED_AT\) \{[^}]*\};[\s\S]{0,60}ding\(\)/); // one ding, not one per tap
  assert.match(tank, /grudge\.taps >= STEAL_AT && !reducedMotion/);
  assert.match(tank, /front: event\.pointerType !== 'mouse'/); // touch: he bites the finger head-on
  assert.match(tank, /!press\.moved && performance\.now\(\) - press\.at < 500/); // drags don't count
  assert.match(tank, /':root\.fish-has-cursor, :root\.fish-has-cursor body, :root\.fish-has-cursor body \* \{ cursor: none !important; \}'/);
  assert.match(tank, /if \(now - \(heist\.at0 \?\? now\) > 14\) endHeist\(\);/); // never keeps the pointer for long
  assert.match(tank, /event\.key === 'Escape' && grudge\.heist/);
  assert.doesNotMatch(tank, /window\.__grudge/);
});

test('apps load their files the first time they open, not with the page', () => {
  const lazy = read('js/lazy-apps.js');
  const opener = read('js/module-fullscreen.js');
  for (const file of ['js/jpod.js', 'css/jpod.css', 'js/messenger.js', 'css/messenger.css', 'js/media-player.js', 'css/player.css',
    'assets/era/visualizations.js', 'assets/era/classic.js', 'js/maze-saver.js', 'js/hacker-news.js', 'js/threat-intel.js', 'js/daily-office.js']) {
    assert.ok(!html.includes(`"${file}`), `${file} should not load with the page`);
    assert.ok(lazy.includes(`'${file}?v=`), `${file} missing from js/lazy-apps.js`);
  }
  assert.ok(html.indexOf('js/lazy-apps.js') < html.indexOf('js/module-fullscreen.js'));
  assert.match(opener, /const ready = window\.XPLazy\?\.ensure\(module\.dataset\.window\);/);
  // Big images in closed windows wait until the window is shown.
  assert.match(html, /<img loading="lazy" [^>]*src="assets\/era\/DisplayProperties\.png/);
});

test('the fish bites with big teeth, the title anchors are invisible, and AIM is back on the desktop', () => {
  const tank = read('js/aquarium-background.js');
  assert.match(tank, /function drawJaws\(x, y, dir, size, open, tone = \[196, 122, 110\]\)/);
  assert.match(tank, /function drawFrontMouth\(x, y, r, open, tone\)/);
  assert.match(tank, /heist\.chomped = true;\n\s+chomp\(\);/);
  assert.match(read('js/sparklecursor.js'), /if \(window\.sparkleHeld\) return;/);
  assert.match(tank, /heist\.phase = 'bite';/);
  assert.match(tank, /heist\.phase = animatedCursor\(\) \? 'shake' : 'drag';/); // an animated cursor is shaken off first
  assert.match(tank, /if \(t >= 1 \|\| !cursor\) \{\n\s+if \(cursor\) popOff\(/);
  assert.match(tank, /heist\.phase === 'shake' \|\| heist\.phase === 'drag'/); // jaws stay clamped while shaking
  assert.match(read('css/style.css'), /\.title-pin \{ position: fixed; z-index: 51; width: 0; height: 0; pointer-events: none; \}/);
  // The chat server is live, so AIM left the To Do folder.
  assert.match(html, /id="messenger-shortcut" data-launch="messenger" type="button"/);
  assert.match(html, /<img src="assets\/messenger\/aim-running-man\.svg" alt=""><span>AIM<\/span>/);
  assert.match(read('js/desktop-apps.js'), /!el\.matches\('button, a'\) \|\| el\.hasAttribute\('data-todo'\)/);
});
