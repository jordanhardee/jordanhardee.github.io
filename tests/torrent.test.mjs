import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = new URL('../', import.meta.url).pathname;
const load = path => readFileSync(join(root, path), 'utf8');
const site = load('index.html');
const page = load('torrent/index.html');
const script = load('torrent/torrent.js');

test('the µTorrent desktop icon opens the TorrentXP window', () => {
  assert.match(site, /id="torrent-shortcut" data-launch="torrent"/);
  assert.match(site, /data-window="torrent" aria-labelledby="torrent-heading"/);
  assert.match(site, /data-src="\.\/torrent\/index\.html\?v=[\w-]+"/);
  assert.match(site, /data-window="torrent" aria-label="Restore TorrentXP"/);
  assert.match(load('js/window-manager.js'), /torrent: \[940, 620\]/);
  assert.match(load('js/module-fullscreen.js'), /torrent: 'TorrentXP'/);
});

test('WebTorrent is vendored and pinned by import-map integrity', () => {
  const vendored = 'torrent/vendor/webtorrent-3.0.21.min.js';
  assert.ok(existsSync(join(root, vendored)));
  assert.ok(existsSync(join(root, 'torrent/vendor/WEBTORRENT-LICENSE.txt')));
  assert.ok(existsSync(join(root, 'torrent/sw.min.js')));
  const digest = createHash('sha384').update(readFileSync(join(root, vendored))).digest('base64');
  assert.ok(page.includes(`"./vendor/webtorrent-3.0.21.min.js": "sha384-${digest}"`), 'import map integrity matches the vendored file');
  assert.match(script, /^import WebTorrent from 'webtorrent';/m);
  assert.doesNotMatch(page, /<script[^>]+src="https?:/, 'no third-party scripts');
});

test('the first-run pop-up explains WebRTC peers, IP exposure and legal use', () => {
  assert.match(page, /id="intro-dialog"/);
  assert.match(page, /entirely inside this browser tab/);
  assert.match(page, /WebRTC/);
  assert.match(page, /see your IP address/);
  assert.match(page, /Only download and share content you have the right to/);
  assert.match(script, /if \(!seenIntro\) openDialog\('intro-dialog'\)/);
});

test('names from torrents and peers are never written as HTML', () => {
  assert.doesNotMatch(script, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});
