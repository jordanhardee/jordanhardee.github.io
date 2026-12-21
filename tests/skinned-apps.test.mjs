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
