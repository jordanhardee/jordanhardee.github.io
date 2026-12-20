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
    localStorage: { getItem: () => { if (storageThrows) throw new Error('denied'); return seen; } },
    matchMedia: () => ({ matches: calm }),
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
  };
  const document = { documentElement: { classList: { add: c => classes.add(c), remove: c => classes.delete(c) } } };
  vm.runInNewContext(script, { window, document, navigator: { userAgent: ua } });
  return { booting: classes.has('libreboot-booting'), timers, window, classes };
}

test('the boot plays once per browser, on ?boot, and never for crawlers or reduced motion', () => {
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

test('the page hides the desktop until the boot finishes, and Start offers Restart', () => {
  assert.ok(site.indexOf('libreboot-booting') < site.indexOf('<body>'), 'decided in <head>');
  assert.match(site, /<body>\n {4}<script src="js\/libreboot-boot\.js\?v=[^"]+" async><\/script>/);
  assert.match(css, /html\.libreboot-booting body \{ overflow:hidden; visibility:hidden; \}/);
  assert.match(css, /#libreboot-boot \{[^}]*position:fixed; inset:0;[^}]*visibility:visible;/);
  assert.match(site, /id="xp-menu-restart" type="button"[^>]*><span aria-hidden="true">↻<\/span> Restart<\/button>\n\s*<button class="xp-menu-dismiss" id="xp-menu-dismiss"/);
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
  assert.match(boot, /'Attempting to decrypt master key\.\.\.\\n'/);
  assert.match(boot, /`Enter passphrase for ahci0,msdos1 \(\$\{LUKS_UUID\}\): `/);
  assert.match(boot, /'Slot 0 opened\\n'/);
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
