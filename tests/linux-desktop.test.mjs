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

test('Themes and Aquarium share a modeless window with its own taskbar entry', () => {
  assert.match(html, /data-page="cp-display"[^>]*>.*>Themes<\/button>/);
  assert.match(html, /data-page="cp-aquarium"[^>]*>.*>Aquarium<\/button>/);
  assert.match(html, /id="dp-task"[^>]*aria-controls="display-properties"/);
  assert.match(settings, /properties\.show\(\)/);
  assert.doesNotMatch(settings, /properties\.showModal/);
  assert.match(read('js/window-manager.js'), /begin\(event, properties, 'move'/);
});

test('automatic aquarium scenes follow the desktop and explicit choices override them', () => {
  const scene = settings.slice(settings.indexOf('  function scene()'),settings.indexOf('  const delay ='));
  const pick = (desktop, value) => runInNewContext(scene+'scene()', {style:{value:desktop},tank:{value}});
  for (const [key, automatic] of Object.entries({xp:'starlight',trisquel:'classic',mate:'classic',qubes:'classic'})) {
    assert.equal(pick(key,'auto'),automatic);
    for (const option of ['off','starlight','azul','classic','temple','crystals']) assert.equal(pick(key,option),option);
  }
  const azul = readFileSync(new URL('../assets/aquarium/azul.jpg',import.meta.url));
  assert.equal(azul.readUInt16BE(0), 0xffd8);
  assert.match(html, /<option value="azul">Azul<\/option>/);
  for (const name of ['temple','qubes']) {
    const image = readFileSync(new URL('../assets/aquarium/'+name+'.png',import.meta.url));
    assert.ok(image.readUInt32BE(16) >= 1280 && image.readUInt32BE(20) >= 720);
  }
});

test('panel menu buttons close their menu on a second click', () => {
  assert.match(shell, /button\(label,icon,\(\)=>anchor === b \? dismiss\(\) : popup\(b,label\),compact\)/);
  assert.match(shell, /anchor === domains \? dismiss\(\) : popup\(domains,'Domains'\)/);
});

test('each distribution looks like its default desktop', () => {
  const css = read('css/linux-themes.css');
  assert.match(css, /\[data-luna=mate\] \{\s*--wall:url\('\.\.\/assets\/linux\/ubuntu-mate-green-wall\.jpg'\)/);
  assert.match(css, /--wall:url\('\.\.\/assets\/linux\/qubes-steel\.jpg'\)/);
  assert.match(css, /--wall:url\('\.\.\/assets\/linux\/aramo\.jpg'\)/);
  assert.match(shell, /launcher\(mate \? 'Menu' : 'Applications'/);
  assert.match(shell, /toLocaleTimeString\('en-US',\{hour:'numeric',minute:'2-digit'\}\)/);
  assert.match(shell, /bottom\.append\(pager\(\),clock\)/);
  assert.doesNotMatch(css.slice(0, css.indexOf('.cursor-sparkle')), /\.site-visit-counter/);
  assert.match(read('assets/linux/README.md'), /Roberto Perico[\s\S]*Invisible Things Lab/);
});
