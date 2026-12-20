import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('index.html');

test('all WMP and Luna skin states have their bitmap data', () => {
  for (const skin of ['player','luna']) {
    const art = read('assets/era/' + skin + '-art.css');
    for (const [,key] of read('css/' + skin + '.css').matchAll(/var\(--([\w-]+)\)/g)) {
      if (!/[A-Z_]|-\d/.test(key)) continue;
      assert.ok(art.includes('--' + key + ':url("data:image/'), key);
    }
  }
});

test('the WMP visualization menu maps to distinct registered presets', () => {
  const window = {};
  runInNewContext(read('assets/era/visualizations.js'), {window});
  const {VIZ_PRESETS, resolveViz} = window.XPVisuals;
  assert.equal(VIZ_PRESETS[0], 'Ambience: Water');
  assert.ok(VIZ_PRESETS.length >= 25);
  for (const name of VIZ_PRESETS) assert.equal(typeof resolveViz(name).draw, 'function', name);
});

test('the Start button uses the five-cell glider and Display Properties offers all three Luna schemes', () => {
  const start = html.match(/id="xp-start-button".*?<\/button>/)[0];
  assert.equal(start.match(/<i><\/i>/g).length, 5);
  assert.doesNotMatch(start, /flag.png/);
  for (const scheme of ['blue','olive','silver']) {
    assert.ok(html.includes('value="' + scheme + '"'));
    assert.ok(read('assets/era/luna-art.css').includes('data-luna="' + scheme + '"'));
  }
});

test('Start menu keeps the Luna top and bottom edges out of the repeating fill', () => {
  const side = read('css/luna.css').match(/\.xp-start-menu \.xp-menu-side\s*\{([^}]+)\}/)[1];
  assert.match(side, /border-image:\s*var\(--StartPanelPlacesBackground\) 3 7 1 1 fill .*stretch/);
  assert.doesNotMatch(side, /repeat-y/);
});
