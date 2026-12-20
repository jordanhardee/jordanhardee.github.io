import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = new URL('../', import.meta.url).pathname;
const markup = readFileSync(join(root, 'index.html'), 'utf8');
const stylesheet = readFileSync(join(root, 'css/style.css'), 'utf8');
const startMenu = readFileSync(join(root, 'js/start-menu.js'), 'utf8');

test('all vintage app icons, Floppa, and the Club Penguin penguins use local PNG artwork', () => {
  const requested = [...markup.matchAll(/src="(assets\/nostalgia\/[^"]+)"/g)]
    .map(match => match[1].split('?')[0])
    .filter(path => !path.endsWith('/mywebsearch-toolbar.png') && !path.endsWith('/internet-explorer-6.png')); // New IE app artwork isn't part of the original desktop icon set.
  // The Club Penguin app reuses the original orange-penguin image in its
  // title bar and taskbar; the desktop penguin is a crop of the Coffee
  // Shop's genuine idle sprite. The Space Cadet Pinball icon likewise
  // appears on the desktop, in its title bar, in Start > Games, and on the
  // taskbar. The jailbreak icons now sit on the jPod inside the iOS folder.
  assert.equal(requested.length, 38);
  assert.equal(new Set(requested).size, 34);
  for (const relativePath of requested) {
    assert.ok(existsSync(join(root, relativePath)), `${relativePath} is missing`);
    const bytes = readFileSync(join(root, relativePath));
    assert.ok(bytes.length > 100, `${relativePath} is empty`);
    assert.equal(bytes.toString('hex', 0, 4), '89504e47', `${relativePath} is not a PNG`);
  }
});

test('Floppa remains the first XP desktop shortcut, followed by the archive', () => {
  const floppa = markup.indexOf('id="floppa-exe-shortcut"');
  const xpGrid = markup.indexOf('class="nostalgia-icon-grid"');
  const limewire = markup.indexOf('src="assets/nostalgia/xp/limewire.png"');
  assert.ok(xpGrid > 0 && floppa > xpGrid && floppa < limewire);
  assert.ok(markup.includes('club-penguin/orange-penguin.png'));
  assert.ok(markup.includes('club-penguin/standing-penguin.png'));
  assert.ok(!markup.includes('puffle-clean.png'));
  assert.ok(!markup.includes('<h2>Windows XP</h2>'));
  assert.ok(!markup.includes('<h2>Mac OS X</h2>'));
});

test('iOS icons live on the jPod inside the desktop iOS folder', () => {
  const folder = markup.indexOf('id="ios-folder-shortcut"');
  const grid = markup.indexOf('class="nostalgia-icon-grid"');
  assert.ok(folder > grid, 'iOS folder sits among the XP desktop shortcuts');
  assert.match(markup, /id="ios-folder-shortcut" data-launch="ios-device"/);
  assert.match(markup, /class="xp-app-window jpod-panel module-closed" data-window="ios-device"/);
  assert.ok(!markup.includes('class="ios-retro-icons'), 'the free-floating SpringBoard grid is gone');
  const device = markup.slice(markup.indexOf('data-window="ios-device"'), markup.indexOf('data-window="cmd-terminal"'));
  for (const icon of ['cydia', 'winterboard', 'rock', 'installer', 'icy', 'redsn0w-icon', 'checkra1n', 'installous', 'ifile', 'mobileterminal', 'openssh', 'gpsphone', 'snes4iphone']) {
    assert.ok(device.includes(`assets/nostalgia/ios/${icon}.png`), `${icon} is on the jPod`);
  }
  assert.match(device, /id="openssh-shortcut" data-launch="kali-terminal"/);
});

test('nostalgia icons default to hidden and have a persistent Start menu switch', () => {
  assert.match(stylesheet, /\.nostalgia-layer\s*\{\s*display:\s*none\s*!important;/);
  assert.match(markup, /id="xp-nostalgia-toggle"[^>]*role="switch"[^>]*aria-checked="false"/);
  assert.match(startMenu, /localStorage\.getItem\(nostalgiaPreference\) === 'on'/);
  assert.match(startMenu, /setNostalgiaMode\(nostalgiaEnabled\)/);
  assert.match(startMenu, /localStorage\.setItem\(nostalgiaPreference/);
  assert.match(stylesheet, /html, body\s*\{\s*height:\s*100%;\s*overflow:\s*hidden;/);
});
