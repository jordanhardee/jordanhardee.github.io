import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const load = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const site = load('index.html');
const css = load('css/style.css');
const boot = load('js/libreboot-boot.js');
const fonts = JSON.parse(load('assets/libreboot/boot-fonts.json'));

function runHead({ search = '', seen = null, calm = false, ua = 'Mozilla/5.0 Chrome/131', storageThrows = false } = {}) {
  const script = site.match(/<script>\n(\s*\/\/ Libreboot boot screen[\s\S]*?)<\/script>/)[1];
  const classes = new Set();
  const timers = [];
  const window = {
    location: { search },
    sessionStorage: { getItem: () => { if (storageThrows) throw new Error('denied'); return seen; } },
    matchMedia: () => ({ matches: calm }),
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
  };
  const document = { documentElement: { classList: { add: c => classes.add(c), remove: c => classes.delete(c) } } };
  vm.runInNewContext(script, { window, document, navigator: { userAgent: ua } });
  return { booting: classes.has('libreboot-booting'), timers, window, classes };
}

test('the boot plays in every new tab or window, on ?boot, and never for crawlers or reduced motion', () => {
  assert.equal(runHead().booting, true);
  assert.equal(runHead({ seen: '1' }).booting, false);
  assert.equal(runHead({ seen: '1', search: '?boot' }).booting, true);
  assert.equal(runHead({ seen: '1', search: '?x=1&boot=1' }).booting, true);
  assert.equal(runHead({ search: '?booted' }).booting, true, 'first visits still boot');
  assert.equal(runHead({ seen: '1', search: '?booted' }).booting, false);
  assert.equal(runHead({ calm: true }).booting, false);
  assert.equal(runHead({ calm: true, search: '?boot' }).booting, true);
  assert.equal(runHead({ ua: 'Mozilla/5.0 (compatible; Googlebot/2.1)' }).booting, false);
  assert.equal(runHead({ ua: 'Mozilla/5.0 HeadlessChrome/131' }).booting, false);
  assert.equal(runHead({ storageThrows: true }).booting, false);
  assert.match(site, /window\.sessionStorage\.getItem\('jordanhardee-libreboot-seen'\)/);
  assert.doesNotMatch(site + boot, /localStorage[^\n]*libreboot-seen|localStorage\.setItem\(SEEN_KEY/, 'a new tab must not inherit a seen boot');
  // If the boot script never runs, the desktop appears anyway.
  const stuck = runHead();
  assert.equal(stuck.timers[0].ms, 8000);
  stuck.timers[0].fn();
  assert.equal(stuck.classes.has('libreboot-booting'), false);
  const started = runHead();
  started.window.__libreBootStarted = true;
  started.timers[0].fn();
  assert.equal(started.classes.has('libreboot-booting'), true);
});

test('the page hides the desktop until the boot finishes, and Turn Off Computer offers Restart', () => {
  assert.ok(site.indexOf('libreboot-booting') < site.indexOf('<body>'), 'decided in <head>');
  assert.match(site, /<body>\n {4}<script src="js\/libreboot-boot\.js\?v=[^"]+" async><\/script>/);
  assert.match(css, /html\.libreboot-booting body \{ overflow:hidden; visibility:hidden; \}/);
  assert.match(css, /#libreboot-boot \{[^}]*position:fixed; inset:0;[^}]*visibility:visible;/);
  assert.match(site, /id="xp-menu-turnoff" type="button"[^>]*>.*Turn Off Computer<\/span><\/button>/);
  assert.match(site, /id="xp-session-restart" type="button">.*Restart<\/span><\/button>/);
  assert.match(css, /@media \(max-width: 700px\) \{ \.libreboot-screen \{ height:calc\(100% - 48px\); \}/);
});

test('Restart reloads the site through the boot screen', () => {
  let clicked = null;
  let assigned = null;
  const restart = { addEventListener: (type, fn) => { if (type === 'click') clicked = fn; } };
  const window = { location: { href: 'https://jordanhardee.com/?x=1#about', assign: url => { assigned = url; } } };
  const document = {
    readyState: 'complete',
    getElementById: id => (id === 'xp-menu-restart' ? restart : null),
    documentElement: { classList: { contains: () => false } },
  };
  vm.runInNewContext(boot, { window, document, URL });
  clicked();
  assert.equal(assigned, 'https://jordanhardee.com/?x=1&boot=1#about');
});

test('the menu is Libreboot r20160907\'s GRUB menu, word for word', () => {
  for (const [title, key] of [
    ['Load Operating System (incl. fully encrypted disks)  [o]', 'o'],
    ['Search ISOLINUX menu (AHCI)  [a]', 'a'],
    ['Search ISOLINUX menu (USB)  [u]', 'u'],
    ['Search ISOLINUX menu (CD/DVD)  [d]', 'd'],
    ['Load test configuration (grubtest.cfg) inside of CBFS  [t]', 't'],
    ['Search for GRUB2 configuration on external media  [s]', 's'],
    ['Poweroff  [p]', 'p'],
    ['Reboot  [r]', 'r'],
  ]) {
    assert.ok(boot.includes(`{ title: '${title}', key: '${key}',`), title);
  }
  assert.match(boot, /const header = 'FREE AS IN FREEDOM';/);
  assert.match(boot, /Use the \\u2191 and \\u2193 keys to select which entry is highlighted\./);
  assert.match(boot, /Press enter to boot the selected OS, `e' to edit the commands before booting or `c' for a command-line\./);
  assert.match(boot, /ESC to return previous menu\./);
  assert.match(boot, /The highlighted entry will be executed automatically in \$\{state\.timeout\}s\./);
  assert.match(boot, /`  Booting \\`\$\{entry\.title\}'\\n\\n`/);
  assert.doesNotMatch(boot, /Enter passphrase|Slot 0 opened|await passphrase|LUKS_UUID/);
  assert.equal(boot.split('await splashPassword(splash)').length, 2);
  assert.match(boot, /const GRUB_GRAY = '#a8a8a8';/);
});

test('the menu follows GRUB 2.02~beta3 geometry', () => {
  // grub_menu_init_page (): box at x 1, entries from (2, 4), width cols - 5, help at margin 6, timeout at 3.
  assert.match(boot, /const g = \{ border: 1, firstX: 2, entryWidth: cols - 5, firstY: 4, timeoutLines: 2,/);
  assert.match(boot, /g\.num = rows - g\.firstY - 1 - 1 - g\.timeoutLines - 1;/);
  assert.match(boot, /wrap\(message, Math\.max\(1, cols - 12\)\)/);
  assert.match(boot, /term\.goto\(6, g\.helpY \+ i\)/);
  assert.match(boot, /term\.goto\(3, g\.timeoutY \+ i\)/);
  assert.match(boot, /if \(g\.num > 1\) term\.write\(highlight \? '\*' : ' '\);/);
});

test('fonts are GRUB\'s 2016 DejaVu Sans Mono and Linux 4.7\'s VGA font', () => {
  const grub = fonts.grub;
  assert.equal(grub.name, 'DejaVu Sans Mono Regular 16');
  assert.deepEqual([grub.maxHeight, grub.ascent], [21, 17]);
  for (let code = 32; code < 127; code++) assert.equal(grub.glyphs[code][4], 10, `advance of ${String.fromCharCode(code)}`);
  for (const code of [0x2500, 0x2502, 0x250C, 0x2510, 0x2514, 0x2518, 0x2191, 0x2192, 0x2193, 0x2195]) {
    assert.ok(grub.glyphs[code], `U+${code.toString(16)}`);
  }
  const vga = Buffer.from(fonts.vga.bits, 'base64');
  assert.equal(vga.length, (0x7E - 0x20 + 1) * 16);
  const a = [...vga.subarray((0x41 - 0x20) * 16, (0x42 - 0x20) * 16)];
  assert.deepEqual(a.slice(2, 8), [0x10, 0x38, 0x6c, 0xc6, 0xc6, 0xfe]);
});

test('the background is Libreboot\'s gnulove.jpg, credited under CC BY 3.0', () => {
  const image = readFileSync(new URL('../assets/libreboot/gnulove.jpg', import.meta.url));
  assert.equal(createHash('sha256').update(image).digest('hex'), '59d57bbbd623626ca4824c775d6987c688a1e7a042727732eaa46bd28836e953');
  assert.match(site, /“GNU Love” by Alison Upton<\/a>, <a href="https:\/\/creativecommons\.org\/licenses\/by\/3\.0\/"/);
  assert.match(load('assets/libreboot/SOURCES.md'), /Libreboot r20160907/);
  assert.match(load('assets/libreboot/DejaVu-LICENSE'), /Bitstream Vera/);
});

test('the encrypted disk boots Trisquel 7, with Trisquel\'s GRUB titles and colours', () => {
  assert.match(boot, /const OS = 'Trisquel GNU\/Linux';/);
  assert.match(boot, /const KERNEL = '3\.13\.0-95-lowlatency';/);
  assert.ok(boot.includes('{ title: `${OS}, with Linux-Libre ${KERNEL}`, action: \'linux\' },'));
  assert.ok(boot.includes('{ title: `${OS}, with Linux-Libre ${KERNEL} (recovery mode)`, action: \'linux\' },'));
  assert.ok(boot.includes("{ title: 'Memory test (memtest86+)', action: 'memtest' },"));
  assert.match(boot, /const TRISQUEL_COLORS = \{ normal: GRUB_WHITE, highlightFg: GRUB_BLACK, highlightBg: GRUB_GRAY \};/);
  assert.match(boot, /const GRUB_WHITE = '#fefefe';/);
  assert.match(boot, /`Loading Linux \$\{KERNEL\} \.\.\.\\n`/);
  assert.match(boot, /'Loading, please wait\.\.\.'/);
  assert.doesNotMatch(boot, /JordanHardee\.com GNU|systemd|mkinitcpio/);
});

test('the splash follows Trisquel\'s Plymouth script.script', () => {
  assert.match(boot, /const step = \(\(2 \* 3\.14\) \/ 50\) \* 0\.25;/);
  assert.match(boot, /state\.clock\) \/ 20\)/); // Plymouth's script plugin refreshes 50 times a second
  assert.match(boot, /if \(state\.status === 'normal' && !state\.quit\) state\.angle \+= refreshes \* step;/);
  assert.match(boot, /\(\(Math\.cos\(state\.angle\) \+ 1\) \/ 2\) \* \(1 - 0\.3\) \+ 0\.3/);
  assert.match(boot, /draw\(art\.logo, fbW \/ 2 - art\.logo\.width \/ 2, \(fbH \/ 3\) \* 2 - art\.logo\.height \/ 2\);/);
  assert.match(boot, /const k = Math\.max\(fbW \/ bw, fbH \/ bh\);\s*ctx\.drawImage\(art\.background, \(fbW - bw \* k\) \/ 2, \(fbH - bh \* k\) \/ 2, bw \* k, bh \* k\);/);
  assert.match(boot, /const lx = bx \+ box\.width \/ 2 - \(lock\.width \+ entry\.width\) \/ 2;/);
  assert.match(boot, /splashPassword\(splash, length = 32\)/);
  assert.match(boot, /Math.min\(state.bullets, Math.floor\(\(entry.width - 8\) \/ pitch\)\)/);
  assert.match(boot, /ctx.drawImage\(bullet, Math.trunc\(ex \+ 4 \+ i \* pitch\)/);
});

test('Libreboot starts directly and Crash Override waits for Trisquel unlock', () => {
  assert.doesNotMatch(boot, /cereal-killer|cereal-start|Start boot/);
  assert.ok(boot.includes('Promise.all([assets, wait(900)])'));
  assert.match(boot, /await splashPassword\(splash\);\s+if \(await playHackersBoot\(\)\) return;\s+\/\/ Missing\/blocked video:[^\n]+\s+await wait\(5200\);/);
  assert.match(boot, /\.then\(\(\[\[fontData, image\]\]\) => \{[\s\S]*?return librebootMenu\(\);/);
  assert.match(boot, /\.then\(\(\) => finish\(false\)\)/);
  assert.match(css, /\.libreboot-video \{[^}]*object-fit:contain;/);
});

test('Crash Override is bundled as an MP4', () => {
  for (const name of ['crash-override']) {
    const video = readFileSync(new URL(`../assets/hackers-boot/${name}.mp4`, import.meta.url));
    assert.ok(video.length > 10000, `${name} is not a placeholder`);
    assert.equal(video.subarray(4, 8).toString(), 'ftyp');
  }
});

// Exercise the actual media helper without needing the copyrighted clips or a
// real browser. Audible autoplay may require a gesture before it can start.
function bootPlayer({ blockAudio = false, pendingAudio = false } = {}) {
  class Element {
    constructor(tag) { this.style = {}; this.tag = tag; this.handlers = new Map(); this.children = []; this.classList = new Set(); this.classList.remove = x => this.classList.delete(x); this.attempts = []; }
    setAttribute() {}
    addEventListener(type, handler) { this.handlers.set(type, handler); }
    emit(type) { if (type === 'click' && this.tag === 'button') { blockAudio = false; pendingAudio = false; } this.handlers.get(type)?.(); }
    appendChild(child) { this.children.push(child); }
    replaceChildren() { this.children = []; }
    load() { this.loads = (this.loads || 0) + 1; }
    remove() { this.removed = true; }
    pause() { this.paused = true; }
    play() { this.attempts.push(this.muted); if (pendingAudio) return new Promise(() => {}); return blockAudio ? Promise.reject(Object.assign(new Error('autoplay'), { name: 'NotAllowedError' })) : Promise.resolve(); }
  }
  const elements = [];
  const jobs = [];
  const context = {
    HACKERS_BOOT: 'assets/hackers-boot/',
    AbortController, requestAnimationFrame: fn => fn(),
    document: { createElement: tag => { const element = new Element(tag); elements.push(element); return element; } },
    overlay: { insertBefore() {} }, skipButton: {},
    setTimeout: fn => fn, clearTimeout() {},
    window: { innerWidth: 1920, innerHeight: 1080, addEventListener() {} },
    cancellable: run => new Promise(resolve => {
      const job = {}; jobs.push(job);
      run(value => { job.cleanup(); resolve(value); }, job);
    }),
  };
  const fn = boot.slice(boot.indexOf('  const hackersVideo = document.createElement'), boot.indexOf('  /* ---------- Fonts and drawing'));
  const play = vm.runInNewContext(`${fn}\nplayHackersBoot`, context);
  return { play, elements, jobs };
}

test('a boot video plays to completion, cleans up and permits the next boot stage', async () => {
  const { play, elements } = bootPlayer();
  assert.equal(elements[0].preload, 'auto');
  assert.equal(elements[0].loads, 1);
  assert.deepEqual(elements[0].attempts, []);
  const pending = play();
  assert.equal(elements[0].loads, 1);
  const [video, sound] = elements;
  assert.equal(video.src, 'assets/hackers-boot/crash-override.mp4');
  video.emit('playing');
  assert.equal(video.classList.has('is-playing'), true);
  assert.equal(sound.hidden, true);
  video.emit('ended');
  assert.equal(await pending, true);
  assert.equal(video.paused && !video.classList.has('is-playing') && sound.removed, true);
});

test('blocked audible autoplay waits for a click and never mutes the video', async () => {
  const { play, elements } = bootPlayer({ blockAudio: true });
  const pending = play();
  const [video, sound] = elements;
  await Promise.resolve();
  assert.equal(video.muted, false);
  assert.deepEqual(video.attempts, [false]);
  assert.equal(video.classList.has('is-playing'), true);
  assert.equal(sound.hidden, false);
  sound.emit('click');
  assert.deepEqual(video.attempts, [false, false]);
  video.emit('playing');
  assert.equal(sound.hidden, true);
  video.emit('ended');
  assert.equal(await pending, true);
});

test('a pending audible autoplay request cannot silently skip Crash Override', async () => {
  const { play, elements, jobs } = bootPlayer({ pendingAudio: true });
  const pending = play();
  const [video, sound] = elements;
  assert.equal(sound.hidden, false);
  assert.equal(jobs[0].timer, undefined);
  assert.deepEqual(video.attempts, [false]);
  sound.emit('click');
  assert.deepEqual(video.attempts, [false, false]);
  video.emit('playing');
  assert.equal(sound.hidden, true);
  video.emit('ended');
  assert.equal(await pending, true);
});

test('failed video sources offer a retry instead of silently skipping', async () => {
  const { play, elements, jobs } = bootPlayer();
  const pending = play();
  const [video, sound] = elements;
  assert.equal(video.src, 'assets/hackers-boot/crash-override.mp4');

  video.emit('error');
  assert.equal(sound.hidden, false);
  assert.equal(sound.textContent, 'Retry boot animation');
  assert.equal(jobs[0].timer, undefined);
  sound.emit('click');
  assert.deepEqual(video.attempts, [false, false]);
  video.emit('playing');
  video.emit('ended');
  assert.equal(await pending, true);
});

test('the splash art is Trisquel\'s and Plymouth\'s, credited', () => {
  const sha = name => createHash('sha256').update(readFileSync(new URL(`../assets/trisquel/${name}`, import.meta.url))).digest('hex');
  assert.equal(sha('trisquel_logo.png'), '72bfc9f4fdb932391fdad5384f4b73d9faf8f0aedf0eefaa7435438a1bdfa7c7');
  assert.equal(sha('box.png'), 'c6fc05a27a4a4eb6df0dbf9d58d4c95df67a26e7b6e356448dea3aecbdf89ada');
  assert.equal(sha('lock.png'), '1b6651c9cd435501224c7593c1efdc086bd4e9599ff839fa757528ba5e3d8ac4');
  assert.equal(sha('entry.png'), 'ea8b2bb15cd1c7ee4fe17bb55854e7ea8f1ec0308f3dc14e1a484904fd6163b0');
  assert.equal(sha('bullet.png'), '490967949a9c20602c7293b3ce1e311d15de3966896bba0a54eaf94f2ea4ce1f');
  const webp = readFileSync(new URL('../assets/trisquel/background.webp', import.meta.url));
  assert.equal(webp.subarray(0, 4).toString(), 'RIFF');
  assert.equal(webp.subarray(12, 16).toString(), 'VP8L'); // lossless
  for (const name of ['background.webp', 'trisquel_logo.png', 'box.png', 'lock.png', 'entry.png', 'bullet.png']) {
    assert.ok(boot.includes(`'${name}'`), name);
  }
  assert.match(site, /<h3>Trisquel splash screen<\/h3>/);
  assert.match(load('assets/trisquel/SOURCES.md'), /package-helpers/);
  assert.match(load('assets/trisquel/COPYING'), /Version 3, 29 June 2007/);
});

test('the USB search finds a TempleOS drive that boots TempleOS Tribute until a refresh', () => {
  assert.ok(boot.includes("{ title: 'Search ISOLINUX menu (USB)  [u]', key: 'u', action: 'usb' },"));
  assert.match(boot, /const USB_MENU = \[\{ title: 'USB drive \(usb0\): TempleOS', action: 'templeos' \}\];/);
  assert.match(boot, /grub\.print\('Boot TempleOS from \(usb0\)\? \[y\/n\] '\);/);
  assert.match(boot, /const TEMPLEOS = 'assets\/templeos\/index\.html';/);
  assert.match(boot, /window\.sessionStorage\.setItem\(SEEN_KEY, '1'\)[^\n]*\n[^\n]*removeEventListener\('keydown', onKey, true\)/);
  assert.match(css, /\.templeos-screen \{ position:absolute;[^}]*width:960px; height:780px;/);
  assert.match(load('assets/templeos/LICENSE'), /MIT License[\s\S]*Alberto del Real/);
  assert.match(load('assets/templeos/index.html'), /<link rel="stylesheet" href="css\/styles\.css" \/>/);
  assert.match(site, /<h3>TempleOS USB drive<\/h3>/);
});

test('the boot shows a plain arrow; the site cursor waits for the desktop', () => {
  assert.match(css, /#libreboot-boot, #libreboot-boot \* \{ cursor:default !important; \}/);
  assert.doesNotMatch(css + boot, /has-pointer/);
});

test('Crash Override fills wide screens, stays whole on upright phones, and the passphrase clacks', () => {
  const { play, elements } = bootPlayer();
  play();
  const video = elements.find(element => element.tag === 'video');
  assert.equal(video.style.objectFit, 'fill');
  assert.ok(parseFloat(video.style.height) > 100 && parseFloat(video.style.top) < 0);
  assert.match(boot, /if \(spread <= 1\) \{ style\.objectFit = style\.height = style\.top = ''; return; \}/);
  assert.match(boot, /state\.bullets \+= 1;\n\s+keyClack\(\);/);
  assert.match(boot, /keyAudio\.state !== 'running'\) return;/);  // no pile-up of sounds queued before a gesture
});

test('the passphrase uses recorded Cherry MX switches, credited to their source', () => {
  assert.match(boot, /assets\/keyboard\/cherry-mx\.mp3/);
  assert.ok(readFileSync(new URL('../assets/keyboard/cherry-mx.mp3', import.meta.url)).length > 10_000);
  assert.match(readFileSync(new URL('../assets/keyboard/SOURCES.md', import.meta.url), 'utf8'), /Thomas Lai[\s\S]*Permission is hereby granted/);
});
