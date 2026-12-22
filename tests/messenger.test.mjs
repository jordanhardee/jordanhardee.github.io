import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import vm from 'node:vm';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const client = read('js/messenger.js');

test('AIM is back: running man, AOL Instant Messenger banner, and a Sign On with no login', () => {
  assert.match(html, /data-window="messenger" aria-labelledby="aim-signon-heading"/);
  assert.match(html, /data-window="messenger-im" aria-labelledby="aim-im-heading"/);
  assert.match(html, /id="messenger-shortcut" data-launch="messenger" type="button"[^>]*><img src="assets\/messenger\/aim-running-man\.svg" alt=""><span>AIM<\/span>/);
  assert.match(html, /<p>AOL Instant Messenger<\/p>/);
  assert.match(html, /Unofficial AIM recreation · jordanhardee\.com chat/);
  assert.match(html, /<button type="submit" class="aim-chat-now" id="aim-signon"><img src="assets\/messenger\/aim-running-man\.svg" alt=""><span>Chat Now<\/span><\/button>/);
  // No screen name or password to type: Sign On hands out a screen name.
  assert.doesNotMatch(html, /id="aim-screenname"|id="aim-password"|type="password"/);
  assert.doesNotMatch(html, /weechat/i);
  assert.match(client, /function screenName\(\)/);
  assert.match(client, /if \(!registered\) \{ nick = screenName\(\); send\(`NICK \$\{nick\}`\); \}/);
  assert.doesNotMatch(client, /AUTHENTICATE|CAP REQ :sasl/);
  assert.doesNotMatch(html, /assets\/nostalgia\/xp\/aim\.png/);
  assert.doesNotMatch(html, /assets\/messenger\/goldfish\.svg/);
});

test('the client speaks IRC over a WebSocket to the site\'s own server and never renders HTML from chat', () => {
  assert.match(client, /'wss:\/\/irc\.jordanhardee\.com\/'/);
  assert.match(client, /new WebSocket\(ENDPOINT, \['text\.ircv3\.net'\]\)/);
  assert.doesNotMatch(client, /innerHTML|insertAdjacentHTML|outerHTML/);
  const window = {};
  const fake = { querySelector: () => ({}), getElementById: () => ({ append() {}, addEventListener() {} }) };
  vm.runInNewContext(client.replace("if (!signon || !imWindow || !form) return;", 'window.JHMessenger = { _test: { parse, stripCodes } }; return;'),
    { window, document: fake, localStorage: { getItem: () => null }, String, JSON, Option: class {} });
  const { parse, stripCodes } = window.JHMessenger._test;
  assert.deepEqual(JSON.parse(JSON.stringify(parse(':Floppa!f@h PRIVMSG #lobby :hello there'))), { from: 'Floppa', command: 'PRIVMSG', params: ['#lobby', 'hello there'], tags: {} });
  assert.deepEqual(JSON.parse(JSON.stringify(parse('@time=x :irc 001 Jordan :Welcome'))), { from: 'irc', command: '001', params: ['Jordan', 'Welcome'], tags: { time: 'x' } });
  assert.deepEqual(JSON.parse(JSON.stringify(parse('@batch=h1;time=2026-12-22T04:56:00.000Z;x=a\\sb :Banjo!u@h PRIVMSG #lobby :hello world'))).tags,
    { batch: 'h1', time: '2026-12-22T04:56:00.000Z', x: 'a b' });
  assert.equal(stripCodes('\x02bold\x02 \x0304,01red\x03'), 'bold red');
});

test('the chat server config only listens on localhost, for the site\'s origin, with no operators', () => {
  const configure = read('infrastructure/irc/configure.py');
  assert.match(configure, /"127\.0\.0\.1:8097":\\n            websocket: true/);
  assert.match(configure, /origins = \['https:\/\/jordanhardee\.com', 'https:\/\/www\.jordanhardee\.com'\]/);
  assert.match(configure, /'opers: \{\}'/);
  assert.match(configure, /'    webirc: \[\]'/);
  const setup = read('infrastructure/irc/setup-vps.sh');
  assert.match(configure, /set_in_section\(text, 'webpush', 'enabled', 'false'\)/);
  // Ergo comes from Debian's ergochat package, so unattended-upgrades patches it,
  // and an upgrade rebuilds the config and restarts the server by itself.
  assert.match(setup, /apt-get install -y -qq ergochat python3/);
  assert.match(setup, /printf '#!\/bin\/sh\\nexit 101\\n' > \/usr\/sbin\/policy-rc\.d/);
  assert.match(setup, /systemctl mask "\$unit"/);
  assert.match(setup, /PathChanged=\$\(readlink -f "\$LIB\/ergo"\)/);
  assert.match(setup, /ExecStart=\$LIB\/refresh --restart/);
  assert.match(setup, /keeping the last working config/);
  assert.doesNotMatch(setup, /releases\/download/);
  assert.match(setup, /IPAddressDeny=any\nIPAddressAllow=localhost/);
  const checked = spawnSync('bash', ['-n', new URL('../infrastructure/irc/setup-vps.sh', import.meta.url).pathname]);
  if (!checked.error) assert.equal(checked.status, 0, String(checked.stderr));
});

test('the chat has one public room, and visitors cannot create rooms', () => {
  assert.match(client, /const CHANNEL = '#lobby'/);
  assert.doesNotMatch(client, /INVITE \$\{name\}|MODE \$\{current\}|verb === 'private'/);
  assert.match(client, /case '403': system\(`There's no room called \$\{params\[1\]\}\. Everyone chats in \$\{CHANNEL\}\.`\)/);
  assert.match(client, /send\(`PRIVMSG \$\{current\} :\$\{line\}`\)/);
  assert.doesNotMatch(client, /isn't online yet/);
  const configure = read('infrastructure/irc/configure.py');
  assert.match(configure, /set_path\(text, \['channels', 'operator-only-creation'\], 'true'\)/);
  assert.match(read('infrastructure/irc/setup-vps.sh'), /grep -aqi '"Name":"#lobby"' "\$STATE\/ircd\.db" 2>\/dev\/null \|\| args\+=\(--allow-room-creation\)/);
});

test('the owner script claims JordanHardee and #lobby from the VPS, asking for the password privately', () => {
  const script = read('infrastructure/irc/register-owner.py');
  assert.match(script, /NICK = 'JordanHardee'/);
  assert.match(script, /ROOM = '#lobby'/);
  assert.match(script, /getpass\.getpass\(/);
  assert.match(script, /HOST, PORT = '127\.0\.0\.1', 8097/);
  assert.match(script, /PRIVMSG ChanServ :REGISTER \{ROOM\}/);
  assert.doesNotMatch(script, /argv\[\d\]|password\s*=\s*['"]/);
  const compiled = spawnSync('python3', ['-m', 'py_compile', new URL('../infrastructure/irc/register-owner.py', import.meta.url).pathname]);
  if (!compiled.error) assert.equal(compiled.status, 0, String(compiled.stderr));
});

test('generated screen names are harmless: no ages, genders or loaded words', () => {
  const body = client.slice(client.indexOf('  const pick ='), client.indexOf('  function remember()'));
  const screenName = new Function(`${body}; return screenName;`)();
  const BLOCKED = /sex|xxx|69|420|88|666|kid|teen|babe|boi|boy|grl|girl|lil|hot|nazi|kkk|rape|pedo|loli/i;
  for (let i = 0; i < 5000; i++) {
    const name = screenName();
    assert.doesNotMatch(name, BLOCKED, name);
    assert.match(name, /^[A-Za-z][A-Za-z0-9_]{0,23}$/, name);
  }
  assert.doesNotMatch(client, /'Babe'|'Boi'|'Grl'|'Lil'|'Kid'/);
  assert.match(client, /!BLOCKED\.test\(savedNick\)/);
});

test('joining a room loads its recent messages from the server, so every device sees the conversation', () => {
  assert.match(client, /send\('CAP LS 302'\)/);
  assert.match(client, /const HISTORY = 25;/);
  assert.match(read('infrastructure/irc/configure.py'), /set_in_section\(text, 'history', 'channel-length', '25'\)/);
  assert.match(client, /const WANT = \['batch', 'server-time', 'message-tags', 'draft\/chathistory', 'chathistory'\]/);
  assert.match(client, /send\(`CHATHISTORY LATEST \$\{room\} \* \$\{HISTORY\}`\)/);
  assert.match(client, /system\(`Earlier in \$\{past\.room\}:`\)/);
});
