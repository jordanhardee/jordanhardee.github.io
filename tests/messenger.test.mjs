import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import vm from 'node:vm';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const client = read('js/messenger.js');

test('WeeChat keeps its To Do launcher, chat windows, and local password guidance', () => {
  assert.match(html, /data-window="messenger" aria-labelledby="aim-signon-heading"/);
  assert.match(html, /data-window="messenger-im" aria-labelledby="aim-im-heading"/);
  assert.match(html, /id="messenger-shortcut" data-launch="messenger" data-todo[^>]*><img src="assets\/messenger\/weechat\.png" alt=""><span>WeeChat<\/span>/);
  assert.match(html, /If you use a password here, choose one just for this chat\./);
  assert.match(html, /id="aim-password" type="password" maxlength="64" autocomplete="new-password"/);
  assert.doesNotMatch(html, /assets\/nostalgia\/xp\/aim\.png/);
  assert.match(html, /<p>WeeChat<\/p>/);
  assert.match(html, /Jordanhardee\.com visitor chat/);
  assert.doesNotMatch(html, /AOL Instant Messenger|assets\/messenger\/aim-running-man\.svg/);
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
  assert.deepEqual(JSON.parse(JSON.stringify(parse(':Floppa!f@h PRIVMSG #lobby :hello there'))), { from: 'Floppa', command: 'PRIVMSG', params: ['#lobby', 'hello there'] });
  assert.deepEqual(JSON.parse(JSON.stringify(parse('@time=x :irc 001 Jordan :Welcome'))), { from: 'irc', command: '001', params: ['Jordan', 'Welcome'] });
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

test('the chat has a public lobby plus rooms you can lock and invite people to', () => {
  assert.match(client, /const CHANNEL = '#lobby'/);
  assert.match(client, /send\(`JOIN \$\{room\}`\)/);
  assert.match(client, /send\(`INVITE \$\{name\} \$\{roomArg\(room\)\}`\)/);
  assert.match(client, /send\(`MODE \$\{current\} \$\{verb === 'private' \? '\+i' : '-i'\}`\)/);
  assert.match(client, /\$\{CHANNEL\} is the public room and stays open/);
  assert.match(client, /send\(`PRIVMSG \$\{current\} :\$\{line\}`\)/);
  assert.doesNotMatch(client, /isn't online yet/);
});
