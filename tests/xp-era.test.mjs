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

test('both skins expose XP variants and each engine renders a stereo level', () => {
  const window = {};
  class Canvas {
    width = 200;
    height = 150;
    getContext() { return null; }
  }
  const load = new Function("window", "OffscreenCanvas", read("assets/era/visualizations.js"));
  load(window, Canvas);
  const { PRESETS, createEngine, makeLevel } = window.XPVisuals;
  const select = read('js/media-player.js').match(/function presetsFor\(version\)[^]*?\n  }/)[0];
  const menu = runInNewContext('(' + select + ')', { PRESETS });
  const level = makeLevel();
  level.timeStamp = 1000000;
  level.state = 2;
  level.freq[0].fill(90);
  level.freq[1].fill(170);
  for (const v of [8, 9]) {
    const presets = menu(v);
    assert.equal(new Set(presets.map(p => p.key)).size, presets.length);
    assert.equal(presets.find(p => p.key === 'Ambience: Water').preset, 20);
    assert.equal(presets.find(p => p.key === 'Battery: Randomization').preset, v === 9 ? 52 : 26);
    assert.equal(presets.find(p => p.key === 'Bars and Waves: Bars').preset, v === 9 ? 8 : 4);
    assert.equal(new Set(presets.map(p => p.vis)).size, 8);
    for (const {vis, preset, key} of presets) {
      const engine = createEngine(vis, new Canvas(), { preset });
      const surface = engine.render(level);
      assert.ok(surface && surface.w * surface.h === surface.px.length, key);
    }
  }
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
