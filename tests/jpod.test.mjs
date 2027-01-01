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

test('the iOS folder opens a free-standing iPod touch, not an XP window', () => {
  // The iPod's files load the first time it's needed (js/lazy-apps.js).
  const lazy = readFileSync(new URL('../js/lazy-apps.js', import.meta.url), 'utf8');
  assert.match(lazy, /jpod: \['css\/jpod\.css\?v=[^']+', 'js\/jpod\.js\?v=[^']+'\]/);
  assert.match(lazy, /event\.detail\?\.window !== 'ios-device' \|\| loaded\('jpod'\)/);
  assert.doesNotMatch(html, /data-window="ios-device"/);
  assert.doesNotMatch(manager, /'ios-device'/);
  assert.match(html, /<div class="jpod-floating" id="jpod-floating" hidden>/);
  for (const id of ['jpod', 'jpod-screen', 'jpod-lock', 'jpod-slider-knob', 'jpod-home-button', 'jpod-sleep', 'jpod-pages', 'jpod-dock', 'jpod-page-dots', 'jpod-folder', 'jpod-app-view']) {
    assert.match(html, new RegExp(`id="${id}"`), `${id} missing`);
  }
  // No earpiece ridge or camera: those were iPhone things.
  assert.doesNotMatch(jpodCss, /\.jpod-speaker/);
  assert.match(html, /Property of Jordan Hardee</);
  assert.doesNotMatch(html + jpod, /Henry Jordan Hardee/);
  // Sleep/Wake turns it off and puts it away.
  assert.match(jpod, /sleepButton\?\.addEventListener\('click', putAway\)/);
  assert.match(jpod, /floating\.hidden = true;/);
});

test('home-screen icons come from the 2010 screenshots, stock and themed', () => {
  for (const name of ['mail', 'calendar', 'photos', 'contacts', 'youtube', 'stocks', 'maps', 'weather', 'notes', 'utilities', 'settings', 'itunes', 'music', 'videos', 'safari', 'appstore']) {
    assert.ok(existsSync(new URL(`assets/jpod/ipod/stock-${name}.png`, root)), `stock ${name}`);
  }
  for (const name of ['safari', 'calendar', 'mail', 'contacts', 'clock', 'calculator', 'notes', 'settings', 'appstore', 'cydia', 'rock', 'icy', 'music', 'videos', 'photos', 'itunes']) {
    assert.ok(existsSync(new URL(`assets/jpod/ipod/theme-${name}.png`, root)), `theme ${name}`);
  }
  for (const name of ['gpsphone', 'ibug', 'maxinjury', 'fs5hockey', 'zippo', '21pro', 'gameloft', 'isoda', 'imilk', 'fragger', 'imunchies', 'insults', 'bankrun']) {
    assert.ok(existsSync(new URL(`assets/jpod/ipod/game-${name}.png`, root)), `game ${name}`);
    assert.match(jpod, new RegExp(`game\\('${name}'\\)`));
  }
});

test('working apps, dead icons, folders, and desktop hand-offs are all wired', () => {
  for (const app of ['calculator', 'clock', 'notes', 'photos', 'calendar', 'settings', 'ifile', 'terminal', 'winterboard', 'contacts', 'appstore', 'cydia']) {
    assert.match(jpod, new RegExp(`app: '${app}'`), `${app} not on the home screen`);
    assert.match(jpod, new RegExp(`\\b${app}\\(root\\)`), `${app} has no builder`);
  }
  assert.match(jpod, /mail: \{ label: 'Mail', icon: both\('mail'\), xp: 'contact' \}/);
  assert.match(jpod, /safari: \{ label: 'Safari', icon: both\('safari'\), xp: 'internet-explorer' \}/);
  assert.match(jpod, /'21pro': \{ label: '21 Pro', icon: game\('21pro'\), xp: 'blackjack'/);
  assert.match(jpod, /utilities: \{ label: 'Utilities',.*folder: \['clock', 'calculator'\] \}/);
  assert.match(jpod, /Not every icon opens something/);
});

test('WinterBoard switches the theme, through a respring', () => {
  assert.match(jpod, /theme: storage\.get\('theme', 'stock'\) === 'theme' \? 'theme' : 'stock'/);
  assert.match(jpod, /leaving === 'winterboard' && pendingTheme && pendingTheme !== settings\.theme/);
  assert.match(jpod, /settings\.theme = next;/);
  assert.match(jpodCss, /\.jpod\[data-theme="theme"\]/);
});

test('the jPod stays offline and treats typed input as text', () => {
  assert.doesNotMatch(jpod, /fetch\(|XMLHttpRequest|WebSocket|eval\(|new Function|innerHTML/);
  assert.match(jpod, /line = input\.value\.trim\(\)\.slice\(0, 200\)/);
  assert.match(jpod, /out\.textContent \+=/);
});

test('lock screen, wiggle, delete, spotlight and respring behave like 2010', () => {
  assert.match(jpod, /offset >= maxSlide\(\) - 4\) unlock\(\)/);
  assert.match(jpod, /device\.classList\.add\('is-wiggling'\)/);
  assert.match(jpod, /Deleting this app will also delete all of its data\./);
  assert.match(jpod, /goToPage\(page === 1 \? 0 : 1\)/);
  assert.match(jpod, /function doRespring\(beforeReturn\)/);
  assert.match(jpodCss, /\.jpod-app-view\[hidden\] \{ display: none; \}/);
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

test('stars tile across the sky and the plants are solid in front of the kanji', () => {
  assert.match(style, /background-image: url\("bg\.jpg"\);\n  background-repeat: repeat;\n  background-size: 256px 256px;/);
  const aquarium = read('js/aquarium-background.js');
  assert.match(aquarium, /plants\.src = 'assets\/aquascape-solid\.webp'/);
  assert.ok(existsSync(new URL('assets/aquascape-solid.webp', root)));
  assert.ok(html.indexOf('class="site-matrix-background"') < html.indexOf('class="site-aquarium-background"'), 'kanji paint behind the tank');
});

test('every All Programs app has a desktop shortcut', () => {
  const apps = read('js/desktop-apps.js');
  assert.match(html, /<nav class="desktop-app-icons" id="desktop-app-icons"/);
  assert.match(apps, /querySelectorAll\('\[data-open-window\], #xp-hack-planet'\)/);
  assert.match(apps, /item\.click\(\)/);
  assert.match(icons, /\.desktop-icon-museum, \.desktop-app-icons/);
});

test('the media player and screensavers are wired in', () => {
  const media = read('js/media-player.js');
  const saver = read('js/screensaver.js');
  assert.match(html, /data-window="media-player"/);
  assert.match(html, /data-open-window="media-player"/);
  assert.match(media, /createAnalyserSource\(\{ context: audioCtx \}\)/);
  assert.doesNotMatch(media, /Aquarium Groove|synth/);
  assert.match(saver, /const IDLE_MS = 5 \* 60 \* 1000;/);
  assert.match(saver, /\['pointerdown', 'keydown', 'wheel', 'touchstart'\]/);
  assert.doesNotMatch(saver, /'mousemove'|'pointermove'/);
  const classic = read('assets/era/classic.js');
  for (const kind of ['plumbing','warp','lines','flower','objects','text']) {
    assert.ok(classic.includes(kind + ':create'));
    assert.ok(html.includes('value="' + kind + '"'));
  }
  assert.match(saver, /bounce\(ctx/);
  assert.match(html, /optgroup label="Windows 98"/);
  assert.match(html, /optgroup label="Windows XP"/);
});

test('SBSettings, Music and power use the iPod controls and local system sounds', () => {
  assert.match(html, /class="jpod-statusbar"[^>]*aria-controls="sbsettings"/);
  assert.match(jpod, /music: .*xp: 'media-player'/);
  assert.match(jpod, /function unlock\(\)[^}]*playSound\('unlock'\)/);
  assert.match(jpod, /sleepButton.*playSound\('lock'\)/);
  for (const sound of ['jpod/lock', 'jpod/unlock', 'windows-xp/Logon', 'windows-xp/Logoff', 'windows-xp/Startup', 'windows-xp/Shutdown']) {
    const wav = readFileSync(new URL('assets/' + sound + '.wav', root));
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
    assert.ok(wav.length > 10000);
  }
});

test('desktop artwork is cloned from consistent Start menu images', () => {
  const map = new Map();
  for (const [, app, src] of html.matchAll(/data-open-window="([^"]+)"><img [^>]*src="([^"]+)"/g)) {
    if (map.has(app)) assert.equal(map.get(app), src);
    assert.ok(existsSync(new URL(src.split('?')[0], root)));
    map.set(app, src);
  }
  assert.ok(map.size >= 25);
  assert.equal(map.get('media-player'), 'assets/era/WindowsMediaPlayer9.png');
  assert.match(read('js/desktop-apps.js'), /art.cloneNode\(true\)/);
});

test('both themes include the two extra screenshot pages without duplicate apps', async () => {
  const { runInNewContext } = await import('node:vm');
  const catalog = jpod.slice(jpod.indexOf('  const IPOD ='), jpod.indexOf('  const deleted ='));
  const { APPS, LAYOUTS } = runInNewContext(catalog + '\n({ APPS, LAYOUTS })');
  for (const { pages, dock } of Object.values(LAYOUTS)) {
    const ids = [...pages.flat(), ...dock];
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(pages.length, 5);
    assert.equal(pages[3].length, 15);
    assert.equal(pages[4].length, 11);
    for (const id of pages.slice(3).flat()) {
      const { icon } = APPS[id];
      assert.equal(icon.stock, icon.theme);
      const png = readFileSync(new URL(icon.stock, root));
      const size = id === 'installous' ? 96 : 57;
      assert.equal(png.readUInt32BE(16), size);
      assert.equal(png.readUInt32BE(20), size);
    }
  }
});

test('iPod uses the supplied wallpapers and a full-width, navigable Camera Roll', () => {
  for (const file of ['black-ops.jpg', 'galaxy.jpg']) {
    const name = 'assets/jpod/' + file;
    assert.ok(existsSync(new URL(name, root)));
    assert.ok(jpod.includes(name) && jpodCss.includes(name));
  }
  assert.match(jpod, /storage.get\('wallpaper-2010', 'futurama'\)/);
  assert.ok(existsSync(new URL('assets/jpod/futurama.jpg', root)));
  assert.ok(jpodCss.includes('assets/jpod/futurama.jpg'));
  assert.match(jpodCss, /\.jpod-lock\s*\{[^}]*black-ops\.jpg/);
  assert.match(jpodCss, /\.jpod-photo-full img\s*\{[^}]*width: 100%; height: 100%;[^}]*object-fit: contain/);
  assert.match(jpod, /stage\.onpointermove/);
  assert.match(jpod, /backLabel: 'Camera Roll'/);
  assert.match(jpod, /return stop;/);
});

test('the screenshot page keeps its first three rows and compacts the last row', () => {
  assert.doesNotMatch(jpod, /ghostradar|horoscopes/i);
  assert.match(jpod, /\['iteleport', 'installous', 'parkour', 'pockettanks', 'freemouse', 'onn', 'buzzer', 'labyrinth', 'redegeneration', 're4', 'iemoji', 'pocketgod', 'papijump', 'crazytanks', 'funnypro'\]/);
});

test('one icon layout for every theme, Cydia in the dock, Holy Bible opens Biblio, 2010 calendar', async () => {
  const { runInNewContext } = await import('node:vm');
  const catalog = jpod.slice(jpod.indexOf('  const IPOD ='), jpod.indexOf('  const deleted ='));
  const { APPS, LAYOUTS } = runInNewContext(catalog + '\n({ APPS, LAYOUTS })');
  assert.equal(LAYOUTS.theme, LAYOUTS.stock);
  assert.equal(APPS.appstore.app, 'appstore');
  assert.ok(LAYOUTS.stock.pages[0].includes('appstore'), 'App Store on the first page');
  assert.equal(LAYOUTS.stock.dock.join(), 'music,videos,safari,cydia');
  assert.equal(APPS.holybible.xp, 'biblio');
  assert.match(html, /data-open-window="biblio"/);
  assert.match(jpod, /now\.setFullYear\(2010, 8, 10\)/);
  // Only the status bar opens SBSettings; the metal bezel above it just drags.
  assert.doesNotMatch(jpod, /topTap/);
});

test('Videos turns the iPod on its side and plays the film in an iOS 4 movie player', () => {
  const src = readFileSync(new URL('../js/jpod.js', import.meta.url), 'utf8');
  const style = readFileSync(new URL('../css/jpod.css', import.meta.url), 'utf8');
  assert.match(src, /videos: \{ label: 'Videos', icon: both\('videos'\), app: 'videos' \}/);
  assert.match(src, /const VIDEO_ID = '--aRAQ-NM30';/);
  assert.match(src, /videos\(root\) \{\n\s+setLandscape\(true\);/);
  assert.match(src, /host: 'https:\/\/www\.youtube-nocookie\.com'/);
  assert.match(src, /autoplay: 1, controls: 0/);
  assert.match(src, /requestFullscreen \|\| stage\.webkitRequestFullscreen/);
  assert.match(style, /\.jpod-floating\.is-landscape \.jpod \{[^}]*rotate\(-90deg\)/);
  assert.match(style, /\.jpod-floating\.is-rotating \.jpod \{ transition: transform \.6s/);
  assert.match(style, /\.jpod-video \{[^}]*width: 480px; height: 320px;[^}]*transform: rotate\(90deg\)/);
});

test('Music opens Windows Media Player without putting the iPod away', () => {
  const src = readFileSync(new URL('../js/jpod.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /spec\.xp === 'media-player'\) putAway\(\)/);
});

test('The desktop VLC icon opens the iPod on its side playing the film', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const src = readFileSync(new URL('../js/jpod.js', import.meta.url), 'utf8');
  assert.match(page, /id="vlc-shortcut" type="button" title="VLC media player"><img src="assets\/xp-icons\/vlc-0\.9\.png" alt=""><span>VLC media player<\/span><\/button>/);
  assert.match(src, /getElementById\('vlc-shortcut'\)\?\.addEventListener\('click', \(\) => document\.dispatchEvent\(new CustomEvent\('jpod:play-video'\)\)\)/);
  assert.match(src, /addEventListener\('jpod:play-video', \(\) => \{\n\s+open\(\);/);
  assert.match(page, /<h3>VLC desktop icon<\/h3>[\s\S]*?GPL-2\.0/);
});

test('iBeer is gone; the App Store is on the first page and shows the iTunes Rewind 2010 charts', () => {
  assert.doesNotMatch(jpod, /ibeer|iBeer/);
  assert.ok(!existsSync(new URL('assets/jpod/ipod/game-ibeer.png', root)));
  assert.match(jpod, /\['mail', 'calendar', 'photos', 'contacts', 'youtube', 'stocks', 'maps', 'weather', 'notes', 'utilities', 'settings', 'itunes', 'appstore', 'peanut-butter-jelly-time'\]/);
  // Apple's published year-end lists (US), in order. Apple only published ten of each.
  const paid = ['Angry Birds', 'Doodle Jump - BE WARNED: Insanely Addictive!', 'Skee-Ball', 'Bejeweled 2 \\+ Blitz', 'Fruit Ninja', 'Cut the Rope', 'ALL-IN-1 GAMEBOX', 'The Moron Test', 'Plants vs\\. Zombies', 'Pocket God'];
  const free = ['Facebook', 'Angry Birds Lite', 'Words With Friends Free', 'Skype', 'Tap Tap Revenge 3', 'The Weather Channel®', 'Paper Toss', 'Bing', 'ROCK BAND FREE', 'Talking Tom Cat'];
  assert.match(jpod, new RegExp(paid.map(n => `\\['${n}'`).join('[\\s\\S]*?')));
  assert.match(jpod, new RegExp(free.map(n => `\\['${n}'`).join('[\\s\\S]*?')));
  assert.match(jpod, /Apple only ever published the top 10/);
  // Rows are look-only: no click handlers on them.
  assert.doesNotMatch(jpod, /jpod-as-row', onclick/);
});

test('Cydia opens with its five 2010 tabs', () => {
  for (const tab of ["'home', 'Cydia'", "'sections', 'Sections'", "'changes', 'Changes'", "'manage', 'Manage'", "'search', 'Search'"]) assert.ok(jpod.includes(`[${tab}`), tab);
  assert.match(jpod, /rightLabel: 'Upgrade \(2\)'/);
});

test('the iPod App Store has the iOS 4 iPhone/iPod tab bar: no Genius tab', () => {
  const tabs = [...jpod.matchAll(/tab\('([A-Za-z0-9 ]+)', \[/g)].map(m => m[1]);
  assert.deepEqual(tabs, ['Featured', 'Categories', 'Top 25', 'Search', 'Updates']);
  assert.doesNotMatch(jpod, /Genius/);
  assert.ok(existsSync(new URL('assets/jpod/appstore/README.md', root)));
});

test('windows opened from the iPod never push it behind the site title', () => {
  assert.doesNotMatch(jpod, /floating\.style\.zIndex = '25'/);
  assert.match(jpod, /floating\.style\.zIndex = String\(Math\.max\(52, layer - 1\)\);/);
  assert.match(read('js/window-manager.js'), /let highestLayer = 60;/);
});

test('Space plays and pauses the Movies film, full screen or not, but not while typing', () => {
  const start = jpod.indexOf("if (event.key === 'Escape' && stage.classList.contains('is-expanded'))");
  const onKey = jpod.slice(start, jpod.indexOf("document.addEventListener('keydown', onKey);", start));
  assert.match(onKey, /event\.key === ' ' && !event\.repeat/);
  assert.match(onKey, /textarea, select/);
  assert.match(onKey, /event\.preventDefault\(\);\s*toggle\(\);/);
});
