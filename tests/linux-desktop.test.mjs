import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('index.html');
const shell = read('js/linux-desktop.js');
const settings = read('js/control-panel.js');

test('desktop styles and XP color schemes have independent preferences', () => {
  const values = id => [...html.match(new RegExp('<select id="' + id + '">(.+?)</select>'))[1]
    .matchAll(/value="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(values('cp-style'), ['xp','mate','qubes','trisquel']);
  assert.deepEqual(values('cp-theme'), ['blue','olive','silver']);
  const choose = settings.slice(settings.indexOf('  const scheme ='), settings.indexOf('  const effect ='));
  for (const style of values('cp-style')) {
    assert.equal(runInNewContext(choose + 'scheme()', {style:{value:style}, theme:{value:'olive'}}),
      style === 'xp' ? 'olive' : style);
  }
  assert.match(settings, /select\(style, read\('cp-style', previousScheme\)\)/);
});

test('the Qube Manager and file browser have working window and taskbar pairs', () => {
  for (const id of ['qube-manager','linux-files']) {
    assert.equal(html.split('data-window="' + id + '"').length,3);
    const section = html.match(new RegExp('<section [^>]+data-window="' + id + '"[^>]*>([\\s\\S]*?)</section>'))[1];
    for (const action of ['minimize','close','fullscreen']) assert.ok(section.includes('module-' + action + '-button'));
  }
});

test('the simulated AppVMs have distinct labels and respect network dependencies', () => {
  const mapping = shell.slice(shell.indexOf('  const groups ='),shell.indexOf('  let style,'));
  const start = shell.slice(shell.indexOf('  function start('),shell.indexOf('  function clients('));
  const vm = runInNewContext(mapping + start + '({qubes,running,start,owner})');
  const ids = ['control-panel','internet-explorer','kali-terminal','cmd-terminal','media-player','solitaire'];
  const domains = ids.map(vm.owner);
  assert.deepEqual(domains,['dom0','untrusted','work','vault','personal','games']);
  assert.equal(new Set(domains.map(name => vm.qubes[name][0])).size,6);
  vm.running.clear();
  vm.start('vault');
  assert.deepEqual([...vm.running],['vault']);
  vm.start('work');
  assert.deepEqual([...vm.running],['vault','sys-net','sys-firewall','work']);
});
