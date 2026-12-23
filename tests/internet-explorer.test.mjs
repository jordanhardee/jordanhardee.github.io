import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
const script = readFileSync(new URL('../js/internet-explorer.js', import.meta.url), 'utf8');
const ieIcon = readFileSync(new URL('../assets/nostalgia/xp/internet-explorer-6.png', import.meta.url));

test('Internet Explorer uses the ordinary XP window lifecycle with a lazy SmolNet iframe', () => {
  assert.match(html, /class="xp-app-window internet-explorer-panel module-closed" data-window="internet-explorer"/);
  assert.match(html, /data-open-window="internet-explorer"/);
  assert.match(html, /data-window="internet-explorer" aria-label="Restore Internet Explorer"/);
  assert.match(html, /id="ie-portal-frame"[^>]+data-src="https:\/\/portal\.mozz\.us\/"/);
  assert.doesNotMatch(html.match(/<iframe id="ie-portal-frame"[^>]+>/)?.[0] || '', /\ssrc=/);
  assert.match(html, /js\/internet-explorer\.js/);
  assert.match(css, /\.ie-nostalgia-scroll\s*\{[^}]*overflow-x:auto;/);
  assert.match(css, /\.ie-nostalgia-scroll\s*\{[^}]*height:27px;/);
  assert.match(css, /\.ie-nostalgia-toolbar-art\s*\{[^}]*display:flex/);
  assert.match(html, /id="internet-explorer-heading"[^>]*>[\s\S]*? Internet Explorer<\/h2>/);
  assert.doesNotMatch(html, /Internet Explorer\.exe/);
  assert.doesNotMatch(html, /MySearch and Teoma browser toolbar collage/);
});

test('The single MyWebSearch row uses crisp HTML/CSS rather than a degraded screenshot', () => {
  assert.doesNotMatch(html, /assets\/nostalgia\/xp\/mywebsearch-toolbar\.png/);
  for (const part of ['ie-mws-brand', 'ie-mws-query', 'ie-mws-search', 'ie-mws-monitor-icon', 'ie-mws-smiley-icon', 'ie-mws-info-icon']) {
    assert.match(html, new RegExp(`class="${part}"`));
  }
  assert.match(css, /\.ie-mws-smiley-icon\s*\{/);
  assert.match(css, /\.ie-mws-monitor-icon\s*\{/);
  assert.match(html, /Cursor Mania/);
});

test('The browser uses a real IE6-era icon in the title bar, Start menu and taskbar', () => {
  assert.equal(ieIcon.subarray(1, 4).toString(), 'PNG');
  assert.equal(ieIcon.readUInt32BE(16), 48);
  assert.equal(ieIcon.readUInt32BE(20), 48);
  assert.equal((html.match(/src="assets\/nostalgia\/xp\/internet-explorer-6\.png"/g) || []).length, 6); // IE: title, 2 Start entries, taskbar. Biblio: title, taskbar.
});

test('The address bar opens web pages directly and small-internet addresses through the SmolNet gateway', () => {
  const body = script.slice(script.indexOf('  function resolve(value) {'), script.indexOf('  const isPortal ='));
  const resolve = vm.runInNewContext(`const home = 'https://portal.mozz.us/';
    const protocols = new Set(['gemini:', 'gopher:', 'finger:', 'spartan:', 'text:', 'nex:', 'scroll:']);
    ${body}; resolve`, { URL, Set, String, window: { location: { origin: 'https://jordanhardee.com' } } });
  assert.equal(resolve('gemini://geminiprotocol.net/docs/'), 'https://portal.mozz.us/gemini/geminiprotocol.net/docs/');
  assert.equal(resolve('gopher://gopher.floodgap.com/1/'), 'https://portal.mozz.us/gopher/gopher.floodgap.com/1/');
  assert.equal(resolve('https://news.ycombinator.com/'), 'https://news.ycombinator.com/');
  assert.equal(resolve('http://example.com/a'), 'https://example.com/a', 'http is upgraded so the page can load');
  assert.equal(resolve('en.wikipedia.org/wiki/IE7'), 'https://en.wikipedia.org/wiki/IE7');
  assert.equal(resolve('javascript:alert(1)'), null);
  assert.equal(resolve('data:text/html,hi'), null);
  assert.equal(resolve('https://user:pw@example.com/'), null);
  assert.equal(resolve('hello'), null);
});

test('Internet Explorer has IE7-style tabs and opens app-window links as new tabs', () => {
  assert.match(html, /<div class="ie-tabstrip" id="ie-tabstrip" role="tablist" aria-label="Internet Explorer tabs">/);
  assert.match(html, /id="ie-new-tab" type="button" aria-label="New tab"/);
  assert.match(html, /id="ie-info-bar" role="status" hidden>/);
  assert.match(html, /id="ie-portal-frame"[^>]+sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"/);
  assert.doesNotMatch(html.match(/<iframe id="ie-portal-frame"[^>]+>/)?.[0] || '', /allow-top-navigation/);
  assert.match(script, /const MAX_TABS = 12;/);
  assert.match(script, /Closing the last tab closes Internet Explorer, as in IE7\./);
  assert.match(script, /document\.addEventListener\('ie:open-url'/);
  assert.match(script, /const keepOwnLinks = new Set\(\['internet-explorer', 'biblio'\]\);/);
  assert.match(script, /event\.metaKey \|\| event\.ctrlKey \|\| event\.shiftKey \|\| event\.altKey/);
  assert.match(script, /link\.target !== '_blank'/);
  assert.match(css, /\.ie-tab\.is-active \{/);
  assert.match(css, /\.ie-info-bar \{[^}]*background:#ffffe1/);
});

test('Biblio opens in its own Internet Explorer window instead of a new tab', () => {
  assert.match(html, /class="xp-app-window internet-explorer-panel biblio-panel module-closed" data-window="biblio"/);
  assert.match(html, /id="biblio-heading"[^>]*><img class="xp-ie-image[^"]*" src="assets\/nostalgia\/xp\/internet-explorer-6\.png" alt=""> Biblio - Microsoft Internet Explorer<\/h2>/);
  assert.match(html, /id="biblio-frame"[^>]+data-src="https:\/\/biblio\.jordanhardee\.com\/"/);
  assert.doesNotMatch(html.match(/<iframe id="biblio-frame"[^>]+>/)?.[0] || '', /\ssrc=/);
  assert.match(html, /data-window="biblio" aria-label="Restore Biblio"/);
  assert.equal((html.match(/data-open-window="biblio"/g) || []).length, 2, 'both Start menu entries open the window');
  assert.doesNotMatch(html, /<a class="xp-menu-item xp-external-link" href="https:\/\/biblio\.jordanhardee\.com\/"/);
  assert.notEqual(html.indexOf('id="ie-portal-frame"'), html.indexOf('id="biblio-frame"'), 'separate from the SmolNet window');
  assert.match(script, /const home = 'https:\/\/biblio\.jordanhardee\.com\/';/);
  assert.match(script, /event\.detail\?\.window !== 'biblio'/);
});

test('Biblio carries the MyWebSearch toolbar with a working Cursor Mania button', () => {
  const biblio = html.slice(html.indexOf('data-window="biblio" aria-labelledby'), html.indexOf('id="biblio-frame"'));
  assert.match(biblio, /class="ie-nostalgia-scroll"/);
  assert.match(biblio, /id="biblio-cursor-phreak" class="ie-mws-tool ie-cursor-phreak-hotspot"/);
  assert.doesNotMatch(biblio, /id="(ie-cursor-phreak|mws-crt|mws-arrow|mws-blue)"/, 'no duplicate ids');
  const cursor = readFileSync(new URL('../js/cursor-phreak.js', import.meta.url), 'utf8');
  assert.match(cursor, /querySelectorAll\('\.ie-cursor-phreak-hotspot'\)/);
});

test('The Bitcoin v0.1 desktop icon rickrolls in a new tab', () => {
  assert.match(html, /<a class="nostalgia-desktop-icon bitcoin-wallet-shortcut"[^>]+href="https:\/\/www\.youtube\.com\/watch\?v=dQw4w9WgXcQ" target="_blank" rel="noopener noreferrer"[^>]*><img src="assets\/xp-icons\/bitcoin-0\.1\.png" alt=""><span>Bitcoin Wallet<\/span><\/a>/);
  const icon = readFileSync(new URL('../assets/xp-icons/bitcoin-0.1.png', import.meta.url));
  assert.equal(icon.toString('hex', 0, 4), '89504e47');
  assert.equal(icon.readUInt32BE(16), 48);
  assert.match(html, /<h3>Bitcoin desktop icon<\/h3>[\s\S]*?Satoshi Nakamoto[\s\S]*?MIT License/);
});

test('CyberChef, NASA APOD and Stellarium open in Internet Explorer instead of their own windows', () => {
  for (const name of ['cyberchef', 'nasa-apod', 'stellarium', 'daily-office']) {
    assert.doesNotMatch(html, new RegExp(`data-window="${name}"`));
    assert.match(html, new RegExp(`data-open-window="${name}"`));
  }
  assert.match(script, /cyberchef: \{ url: new URL\('cyberchef-mobile\/index\.html'/);
  assert.match(script, /'nasa-apod': \{ url: new URL\('apod\.html'/); // NASA refuses to be framed
  assert.match(script, /url: 'https:\/\/stellarium\.com\/sky\/'/); // stellarium-web.org only redirects there now
  const page = readFileSync(new URL('../apod.html', import.meta.url), 'utf8');
  assert.match(page, /js\/apod\.js/);
  for (const id of ['message', 'image', 'image-link', 'title', 'date', 'credit', 'explanation', 'visual', 'source', 'older', 'newer']) {
    assert.match(page, new RegExp(`id="apod-${id}"`));
  }
});

test('Daily Office opens the right service for the local hour', () => {
  const body = script.slice(script.indexOf("  const OFFICE = "), script.indexOf('  // Desktop apps that are really web pages'));
  const officeNow = vm.runInNewContext(`${body}; officeNow`, { Date });
  const at = hour => officeNow(new Date(2026, 11, 22, hour));
  assert.equal(at(8), 'https://www.dailyoffice2019.com/morning_prayer/2026/12/22');
  assert.match(at(12), /midday_prayer/);
  assert.match(at(18), /evening_prayer/);
  assert.match(at(23), /compline/);
  assert.match(at(2), /compline/);
});
