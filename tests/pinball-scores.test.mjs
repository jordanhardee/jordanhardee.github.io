import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import vm from 'node:vm';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const client = read('js/pinball-scores.js');
const page = read('pinball.html');

function load() {
  const window = {};
  vm.runInNewContext(client, { window, String, Math, JSON, Object, Promise, Uint32Array, parseInt, setTimeout, clearTimeout });
  return window.PinballScores._test;
}

test('the pinball page keeps its save folder and loads shared scores before the game starts', () => {
  assert.match(page, /<script src="js\/pinball-scores\.js\?v=\d+"><\/script>\n<script>/);
  assert.match(page, /preRun: \[function \(\) \{\n\s+if \(!window\.PinballScores\) return;\n\s+Module\.addRunDependency\('pinball-scores'\);/);
  assert.match(page, /postRun: \[function \(\) \{ if \(window\.PinballScores\) window\.PinballScores\.watch\(\); \}\]/);
  assert.match(client, /FS\.mount\(IDBFS, \{\}, DIR\)/);
  assert.match(client, /var INI = DIR \+ '\/imgui_pb\.ini';/);
  assert.match(client, /'https:\/\/biblio\.jordanhardee\.com\/api\/pinball'/);
});

test('the shared table is written with the checksum the game accepts', () => {
  const { withScores, parseScores, checksum } = load();
  const rows = [
    { name: 'JORDAN', score: 48250750 }, { name: 'Floppa', score: 21000500 }, { name: 'Space Cadet', score: 9876500 },
    { name: 'AAA', score: 1500000 }, { name: '', score: -999 },
  ];
  // Verified against the running game: this table shows in its High Scores dialog.
  assert.equal(checksum(rows), 80629007);
  const original = '[Window][Debug##Default]\nPos=60,60\n\n[Pinball][Settings]\n0.Name=\n0.Score=-999\nMusic=1\nPlayers=1\n';
  const text = withScores(original, rows);
  assert.match(text, /\[Window\]\[Debug##Default\]\nPos=60,60/);
  assert.match(text, /Music=1/);
  assert.match(text, /Verification=80629007/);
  assert.deepEqual(JSON.parse(JSON.stringify(parseScores(text))), rows);
  assert.equal((text.match(/0\.Name=/g) || []).length, 1);
  assert.match(withScores(null, rows), /^\[Pinball\]\[Settings\]\n/);
  // 32-bit wrap-around, as in the game's C++.
  assert.equal(checksum([{ name: '', score: 999999999 }, { name: '', score: 999999999 }, { name: '', score: 999999999 }]), (2999999997 | 0));
});

test('names are cleaned to the game font and scores to a sane range', () => {
  const { clean } = load();
  assert.equal(clean('  JORDAN\u2603   H  '), 'JORDAN H');
  assert.equal(clean('x'.repeat(50)).length, 31);
});

test('the VPS service validates scores and needs a solved puzzle', () => {
  const server = read('infrastructure/pinball-scores/server.py');
  assert.match(server, /SCORE_MAX = 999_999_999/);
  assert.match(server, /NAME_MAX = 31/);
  assert.match(server, /problem = check_solution\(data\.get\('altcha'\)\)/);
  assert.match(server, /def log_message\(self, \*args\):\n\s+pass/);
  const setup = read('infrastructure/pinball-scores/setup-vps.sh');
  assert.match(setup, /PORT=8792/);
  assert.match(setup, /skip_log \/api\/pinball\*/);
  const compiled = spawnSync('python3', ['-m', 'py_compile', new URL('../infrastructure/pinball-scores/server.py', import.meta.url).pathname]);
  if (!compiled.error) assert.equal(compiled.status, 0, String(compiled.stderr));
});

test('both VPS services are network- and syscall-sandboxed and can be pinned to a commit', () => {
  for (const service of ['guestbook', 'pinball-scores']) {
    const setup = read(`infrastructure/${service}/setup-vps.sh`);
    assert.match(setup, /IPAddressDeny=any\nIPAddressAllow=localhost\n/, service);
    assert.match(setup, /SystemCallFilter=@system-service\nSystemCallFilter=~@privileged @resources\n/, service);
    assert.match(setup, /NoNewPrivileges=yes/, service);
    assert.match(setup, /CapabilityBoundingSet=\n/, service);
    assert.match(setup, /ProtectSystem=strict/, service);
    assert.match(setup, /REF="\$\{1:-master\}"/, service);
    assert.match(setup, /case "\$REF" in \*\[!A-Za-z0-9\._\/-\]\*\|""\)/, service);
    assert.match(setup, new RegExp(`RAW="https://raw\\.githubusercontent\\.com/jordanhardee/jordanhardee\\.github\\.io/\\$REF/infrastructure/${service}/server\\.py"`), service);
  }
});
