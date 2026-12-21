import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const saver = readFileSync(new URL('../js/maze-saver.js', import.meta.url), 'utf8');

test('3D Maze is in the Windows 98 screen savers and loads after the classic savers', () => {
  assert.match(html, /<option value="98-maze">3D Maze<\/option>/);
  // Both load on first use, classic savers first (js/lazy-apps.js).
  const lazy = readFileSync(new URL('../js/lazy-apps.js', import.meta.url), 'utf8');
  assert.match(lazy, /savers: \['assets\/era\/classic\.js\?v=1', 'js\/maze-saver\.js\?v=1'\]/);
  assert.match(saver, /window\.XPSavers\.maze = createMaze;/);
  // Original textures drawn in code: no image files are loaded.
  assert.doesNotMatch(saver, /new Image\(|\.src\s*=/);
});

test('3D Maze uses the hosted original-texture recreation with isolated frame and local fallback', () => {
  const mount = readFileSync(new URL('../js/screensaver.js', import.meta.url), 'utf8');
  assert.match(mount, /kind === 'maze' && webglAvailable\(\) && !options.localMaze/);
  assert.match(mount, /https:\/\/ibid-11962\.github\.io\/Windows-95-3D-Maze-Screensaver\/maze\.html/);
  assert.match(mount, /sandbox', 'allow-scripts allow-same-origin'/);
  assert.match(mount, /pointerEvents: 'none'/);
  assert.match(mount, /localMaze: true/);
});
