import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const saver = readFileSync(new URL('../js/maze-saver.js', import.meta.url), 'utf8');

test('3D Maze is in the Windows 98 screen savers and loads after the classic savers', () => {
  assert.match(html, /<option value="98-maze">3D Maze<\/option>/);
  assert.ok(html.indexOf('js/maze-saver.js') > html.indexOf('assets/era/classic.js'));
  assert.match(saver, /window\.XPSavers\.maze = createMaze;/);
  // Original textures drawn in code: no image files are loaded.
  assert.doesNotMatch(saver, /new Image\(|\.src\s*=/);
});
