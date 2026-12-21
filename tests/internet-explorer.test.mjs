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

test('Address, Back and Home navigate the gateway without leaving the XP desktop on first launch', () => {
  const events = new Map();
  function element(id, props = {}) {
    return {
      hidden: true,
      addEventListener(type, fn) { events.set(`${id}:${type}`, fn); },
      ...props,
    };
  }
  const frame = element('frame', { src: '', getAttribute(key) { return key === 'src' ? this.src : null; } });
  const form = element('form');
  const address = element('address', { value: 'gemini://geminiprotocol.net/docs/' });
  const message = element('message', { textContent: '' });
  const back = element('back', { disabled: false });
  const home = element('home');
  const refresh = element('refresh');
  const byId = {
    'ie-portal-frame': frame,
    'ie-address-form': form,
    'ie-address': address,
    'ie-browser-message': message,
    'ie-back': back,
    'ie-home': home,
    'ie-refresh': refresh,
  };
  const document = {
    getElementById(id) { return byId[id]; },
    addEventListener(type, fn) { events.set(`document:${type}`, fn); },
  };
  let backCalls = 0;
  const window = { history: { back() { backCalls += 1; } } };
  vm.runInNewContext(script, { document, URL, Set, window });
  const submit = () => events.get('form:submit')({ preventDefault() {} });

  assert.equal(back.disabled, true);
  events.get('back:click')();
  assert.equal(backCalls, 0);
  submit();
  events.get('frame:load')();
  assert.equal(back.disabled, true);
  assert.equal(frame.src, 'https://portal.mozz.us/gemini/geminiprotocol.net/docs/');
  assert.equal(message.hidden, true);
  address.value = 'gopher://gopher.floodgap.com/1/';
  submit();
  events.get('frame:load')();
  assert.equal(back.disabled, false);
  assert.equal(frame.src, 'https://portal.mozz.us/gopher/gopher.floodgap.com/1/');
  events.get('back:click')();
  assert.equal(backCalls, 1);
  events.get('frame:load')();
  assert.equal(back.disabled, true);

  address.value = 'https://evil.example/';
  submit();
  assert.equal(frame.src, 'https://portal.mozz.us/gopher/gopher.floodgap.com/1/');
  assert.equal(message.hidden, false);

  address.value = 'https://portal.mozz.us.evil.example/';
  submit();
  assert.equal(message.hidden, false);
  events.get('home:click')();
  assert.equal(frame.src, 'https://portal.mozz.us/');
  assert.equal(address.value, 'https://portal.mozz.us/');
  events.get('refresh:click')();
  assert.equal(frame.src, 'https://portal.mozz.us/');
  events.get('document:xp:closed')({ detail: { window: 'internet-explorer' } });
  assert.equal(address.value, 'https://portal.mozz.us/');
  assert.equal(back.disabled, true);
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
  assert.match(html, /<a class="nostalgia-desktop-icon bitcoin-wallet-shortcut"[^>]+href="https:\/\/www\.youtube\.com\/watch\?v=dQw4w9WgXcQ" target="_blank" rel="noopener noreferrer"[^>]*><img src="assets\/xp-icons\/bitcoin-0\.1\.png" alt=""><span>Bitcoin<\/span><\/a>/);
  const icon = readFileSync(new URL('../assets/xp-icons/bitcoin-0.1.png', import.meta.url));
  assert.equal(icon.toString('hex', 0, 4), '89504e47');
  assert.equal(icon.readUInt32BE(16), 48);
  assert.match(html, /<h3>Bitcoin desktop icon<\/h3>[\s\S]*?Satoshi Nakamoto[\s\S]*?MIT License/);
});
