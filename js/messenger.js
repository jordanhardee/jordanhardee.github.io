// JH Instant Messenger: a 2004-style chat client for the site's own IRC server.
//
// It speaks IRC over a WebSocket (the IRCv3 "text.ircv3.net" subprotocol) to
// wss://irc.jordanhardee.com/, an Ergo server on the VPS that only accepts
// pages from jordanhardee.com (infrastructure/irc/). The screen name is the IRC
// nickname; the optional password logs in to a nickname registered with
// NickServ (sent with SASL PLAIN, only over the encrypted connection).
// Everything other people type is shown as text, never as HTML.
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const signon = document.querySelector('[data-window="messenger"].xp-app-window');
  const imWindow = document.querySelector('[data-window="messenger-im"].xp-app-window');
  const form = $('aim-signon-form');
  if (!signon || !imWindow || !form) return;

  const ENDPOINT = String(window.JH_IRC_ENDPOINT || 'wss://irc.jordanhardee.com/');
  const CHANNEL = '#lobby';
  const NICK_RE = /^[A-Za-z[\]\\`_^{|}][A-Za-z0-9[\]\\`_^{|}-]{0,23}$/;
  const STORE = 'jordanhardee-messenger';

  const nameInput = $('aim-screenname');
  const passInput = $('aim-password');
  const savePass = $('aim-save-password');
  const autoLogin = $('aim-auto-login');
  const nameList = $('aim-screenname-list');
  const connecting = $('aim-connecting');
  const connectingText = $('aim-connecting-text');
  const dialog = $('aim-dialog');
  const transcript = $('aim-transcript');
  const compose = $('aim-compose');
  const title = $('aim-im-title');

  let socket = null;
  let nick = '';
  let registered = false;
  let quitting = false;
  const style = { bold: false, italic: false, underline: false, color: null };

  // ---------- Saved settings (this browser only) ----------
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { return {}; }
  }
  function save(data) {
    try { localStorage.setItem(STORE, JSON.stringify(data)); } catch { /* private mode */ }
  }
  const saved = load();
  for (const name of (saved.names || []).slice(0, 8)) nameList.append(new Option(name));
  if (saved.names?.[0]) nameInput.value = saved.names[0];
  if (saved.password) { passInput.value = saved.password; savePass.checked = true; }
  autoLogin.checked = Boolean(saved.autoLogin);

  function remember() {
    const data = load();
    data.names = [nick, ...(data.names || []).filter(n => n.toLowerCase() !== nick.toLowerCase())].slice(0, 8);
    if (savePass.checked && passInput.value) data.password = passInput.value; else delete data.password;
    data.autoLogin = autoLogin.checked;
    save(data);
  }
  savePass.addEventListener('change', () => { if (!savePass.checked) { const d = load(); delete d.password; save(d); } });
  autoLogin.addEventListener('change', () => { const d = load(); d.autoLogin = autoLogin.checked; save(d); });

  // ---------- Dialogs ----------
  function showDialog(heading, text) {
    $('aim-dialog-title').textContent = heading;
    $('aim-dialog-text').textContent = text;
    dialog.hidden = false;
    $('aim-dialog-ok').focus();
  }
  $('aim-dialog-ok').addEventListener('click', () => { dialog.hidden = true; nameInput.focus(); });
  $('aim-get-name').addEventListener('click', () => showDialog('Get a Screen Name',
    'Pick any screen name (letters, numbers, - and _) and click Sign On. To keep it for good, sign on and type: /msg NickServ REGISTER yourpassword'));
  $('aim-forgot').addEventListener('click', () => showDialog('Forgot Password?',
    "Passwords for this chat can't be recovered by email. Pick a new screen name, or ask Jordan to free up your old one."));
  $('aim-help').addEventListener('click', () => showDialog('Help',
    'This chats with other visitors on irc.jordanhardee.com. Commands: /me does something, /nick NewName, /msg Name text for a private message.'));
  $('aim-setup').addEventListener('click', () => showDialog('Setup', `Server: ${ENDPOINT.replace(/^wss:\/\//, '').replace(/\/$/, '')}\nRoom: ${CHANNEL}`));

  // ---------- Connection ----------
  function setConnecting(text) {
    connecting.hidden = !text;
    if (text) connectingText.textContent = text;
  }
  function send(line) {
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(line.replace(/[\r\n]+/g, ' '));
  }
  function signOn() {
    const name = nameInput.value.trim();
    if (!NICK_RE.test(name)) {
      showDialog('Invalid Screen Name', 'Screen names start with a letter and use only letters, numbers, - and _ (up to 24 characters).');
      return;
    }
    nick = name;
    registered = false;
    quitting = false;
    setConnecting('Connecting...');
    let opened = false;
    try {
      socket = new WebSocket(ENDPOINT, ['text.ircv3.net']);
    } catch {
      setConnecting('');
      showDialog('Sign On Failed', "The chat server isn't reachable right now.");
      return;
    }
    const password = passInput.value;
    socket.addEventListener('open', () => {
      opened = true;
      setConnecting('Verifying screen name...');
      if (password) send('CAP REQ :sasl');
      send(`NICK ${nick}`);
      send(`USER ${nick.toLowerCase().slice(0, 20)} 0 * :JH Messenger visitor`);
    });
    socket.addEventListener('message', event => {
      for (const line of String(event.data).split(/\r?\n/)) if (line) receive(line, password);
    });
    socket.addEventListener('close', () => {
      socket = null;
      if (quitting) return;
      if (!opened) {
        setConnecting('');
        showDialog('Sign On Failed', "The chat server (irc.jordanhardee.com) isn't online yet. Check back soon!");
      } else if (!registered) {
        setConnecting('');
        showDialog('Sign On Failed', 'The connection was closed during sign on. Please try again.');
      } else {
        system('You have been disconnected.');
        compose.disabled = true;
        $('aim-send').disabled = true;
      }
    });
  }
  form.addEventListener('submit', event => { event.preventDefault(); signOn(); });
  $('aim-cancel').addEventListener('click', () => { quitting = true; socket?.close(); setConnecting(''); });

  // ---------- IRC ----------
  function parse(line) {
    let rest = line;
    if (rest.startsWith('@')) rest = rest.slice(rest.indexOf(' ') + 1);
    let prefix = '';
    if (rest.startsWith(':')) { const at = rest.indexOf(' '); prefix = rest.slice(1, at); rest = rest.slice(at + 1); }
    const trailingAt = rest.indexOf(' :');
    let trailing = null;
    if (trailingAt >= 0) { trailing = rest.slice(trailingAt + 2); rest = rest.slice(0, trailingAt); }
    const parts = rest.split(' ').filter(Boolean);
    const command = (parts.shift() || '').toUpperCase();
    if (trailing !== null) parts.push(trailing);
    return { from: prefix.split('!')[0], command, params: parts };
  }

  function receive(line, password) {
    const { from, command, params } = parse(line);
    switch (command) {
      case 'PING': send(`PONG :${params[0] || ''}`); break;
      case 'CAP':
        if (params[1] === 'ACK' && /\bsasl\b/.test(params[2] || '')) send('AUTHENTICATE PLAIN');
        else if (params[1] === 'NAK') send('CAP END');
        break;
      case 'AUTHENTICATE':
        if (params[0] === '+') {
          const bytes = new TextEncoder().encode(`${nick}\0${nick}\0${password}`);
          send(`AUTHENTICATE ${btoa(String.fromCharCode(...bytes))}`);
        }
        break;
      case '903': send('CAP END'); break; // logged in
      case '902': case '904': case '905': case '906':
        quitting = true;
        socket?.close();
        setConnecting('');
        showDialog('Sign On Failed', 'Incorrect password for that screen name. Leave the password empty if the name is not registered.');
        break;
      case '001':
        registered = true;
        nick = params[0] || nick;
        remember();
        setConnecting('Starting services...');
        send(`JOIN ${CHANNEL}`);
        break;
      case '433': case '432':
        quitting = true;
        socket?.close();
        setConnecting('');
        showDialog('Sign On Failed', command === '433' ? 'That screen name is already signed on. Please pick another.' : "That screen name isn't allowed. Please pick another.");
        break;
      case 'JOIN':
        if (same(from, nick)) openChat();
        else system(`${from} has entered the room.`);
        break;
      case 'PART': if (!same(from, nick)) system(`${from} has left the room.`); break;
      case 'QUIT': system(`${from} has signed off.`); break;
      case 'NICK':
        if (same(from, nick)) { nick = params[0]; updateTitle(); system(`You are now known as ${nick}.`); }
        else system(`${from} is now known as ${params[0]}.`);
        break;
      case 'PRIVMSG': case 'NOTICE': {
        const [target, text = ''] = params;
        const isPrivate = !target.startsWith('#');
        const action = /^\x01ACTION (.*)\x01$/.exec(text);
        if (/^\x01/.test(text) && !action) break; // other CTCP requests: ignore
        if (!from || from.includes('.')) system(text); // server notices
        else message(from, action ? action[1] : text, { private: isPrivate, action: Boolean(action), notice: command === 'NOTICE' });
        break;
      }
      case '353': system(`In the room: ${(params[3] || '').split(' ').map(n => n.replace(/^[~&@%+]/, '')).join(', ')}`); break;
      case 'ERROR': system(params[0] || 'The server closed the connection.'); break;
      default:
        if (/^4\d\d$/.test(command) && registered) system(params[params.length - 1] || 'Error.');
    }
  }
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

  function updateTitle() {
    title.textContent = `${CHANNEL} : ${nick} - Instant Message`;
    $('aim-warning').textContent = `${CHANNEL}'s Warning Level: 0%`;
  }
  function openChat() {
    setConnecting('');
    updateTitle();
    transcript.replaceChildren();
    compose.disabled = false;
    $('aim-send').disabled = false;
    system(`You have entered ${CHANNEL} on irc.jordanhardee.com.`);
    document.dispatchEvent(new CustomEvent('xp:open-window', { detail: { window: 'messenger-im' } }));
    document.dispatchEvent(new CustomEvent('xp:close-window', { detail: { window: 'messenger' } }));
    setTimeout(() => compose.focus(), 50);
  }

  // ---------- Transcript ----------
  function scrolledToBottom() { return transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 30; }
  function append(p) {
    const stick = scrolledToBottom();
    transcript.append(p);
    while (transcript.childElementCount > 500) transcript.firstElementChild.remove();
    if (stick) transcript.scrollTop = transcript.scrollHeight;
  }
  function system(text) {
    const p = document.createElement('p');
    p.className = 'aim-system';
    p.textContent = stripCodes(text);
    append(p);
  }
  function message(from, text, { private: isPrivate = false, action = false, notice = false, self = false } = {}) {
    const p = document.createElement('p');
    if (isPrivate) p.classList.add('aim-private');
    const name = document.createElement('span');
    name.className = `aim-name ${self ? 'is-self' : 'is-other'}`;
    name.textContent = action ? `* ${from}` : `${from}${isPrivate && !self ? ' (private)' : ''}${notice ? ' (notice)' : ''}:`;
    p.append(name, ' ');
    render(text, p);
    append(p);
  }

  // IRC formatting (bold, italic, underline, colours) and links, built from text nodes only.
  const PALETTE = ['#ffffff', '#000000', '#00007f', '#009300', '#ff0000', '#7f0000', '#9c009c', '#fc7f00', '#cccc00', '#00fc00', '#009393', '#00ffff', '#0000fc', '#ff00ff', '#7f7f7f', '#d2d2d2'];
  function stripCodes(text) { return String(text).replace(/\x03(\d{1,2}(,\d{1,2})?)?|[\x02\x0f\x16\x1d\x1e\x1f]/g, ''); }
  function render(text, into) {
    const state = { b: false, i: false, u: false, fg: null };
    const re = /\x03(\d{1,2})?(?:,(\d{1,2}))?|[\x02\x0f\x16\x1d\x1e\x1f]/g;
    let last = 0;
    let match;
    const flush = chunk => {
      if (!chunk) return;
      for (const piece of chunk.split(/(https?:\/\/[^\s<>"']+)/)) {
        if (!piece) continue;
        let node;
        if (/^https?:\/\//.test(piece)) {
          node = document.createElement('a');
          node.href = piece;
          node.target = '_blank';
          node.rel = 'noopener noreferrer';
          node.textContent = piece;
        } else node = document.createElement('span');
        if (node.tagName === 'SPAN') node.textContent = piece;
        if (state.b) node.style.fontWeight = 'bold';
        if (state.i) node.style.fontStyle = 'italic';
        if (state.u) node.style.textDecoration = 'underline';
        if (state.fg !== null) node.style.color = PALETTE[state.fg % 16];
        into.append(node);
      }
    };
    while ((match = re.exec(text))) {
      flush(text.slice(last, match.index));
      last = re.lastIndex;
      const code = match[0][0];
      if (code === '\x02') state.b = !state.b;
      else if (code === '\x1d') state.i = !state.i;
      else if (code === '\x1f') state.u = !state.u;
      else if (code === '\x0f') Object.assign(state, { b: false, i: false, u: false, fg: null });
      else if (code === '\x03') state.fg = match[1] !== undefined ? Number(match[1]) : null;
    }
    flush(text.slice(last));
  }

  // ---------- Composing ----------
  function outgoing(text) {
    let out = text;
    if (style.color !== null) out = `\x03${String(style.color).padStart(2, '0')}${out}`;
    if (style.bold) out = `\x02${out}`;
    if (style.italic) out = `\x1d${out}`;
    if (style.underline) out = `\x1f${out}`;
    return out;
  }
  function submit() {
    const text = compose.value.trim();
    if (!text || !socket) return;
    compose.value = '';
    const [, command, rest = ''] = /^\/(\S+)\s*(.*)$/.exec(text) || [];
    if (command) {
      const verb = command.toLowerCase();
      if (verb === 'me') { send(`PRIVMSG ${CHANNEL} :\x01ACTION ${rest}\x01`); message(nick, rest, { action: true, self: true }); }
      else if (verb === 'nick' && NICK_RE.test(rest)) send(`NICK ${rest}`);
      else if (verb === 'msg' || verb === 'query') {
        const [, to, body] = /^(\S+)\s+(.+)$/.exec(rest) || [];
        if (to && body && /^[^\s#,:]+$/.test(to)) { send(`PRIVMSG ${to} :${body}`); message(`${nick} → ${to}`, body, { private: true, self: true }); }
        else system('Usage: /msg Name your message');
      } else if (verb === 'help') system('Commands: /me does something, /nick NewName, /msg Name text');
      else system(`Unknown command: /${command}. Type /help for commands.`);
      return;
    }
    const line = outgoing(text);
    send(`PRIVMSG ${CHANNEL} :${line}`);
    message(nick, line, { self: true });
  }
  $('aim-send').addEventListener('click', submit);
  compose.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit(); }
  });

  function toggle(button, key, cls) {
    $(button).addEventListener('click', () => {
      style[key] = !style[key];
      $(button).setAttribute('aria-pressed', String(style[key]));
      compose.classList.toggle(cls, style[key]);
      compose.focus();
    });
  }
  toggle('aim-fmt-bold', 'bold', 'is-bold');
  toggle('aim-fmt-italic', 'italic', 'is-italic');
  toggle('aim-fmt-underline', 'underline', 'is-underline');
  const sizes = { 'aim-fmt-smaller': '13px', 'aim-fmt-normal': '16px', 'aim-fmt-bigger': '20px' };
  for (const [id, size] of Object.entries(sizes)) $(id).addEventListener('click', () => transcript.style.setProperty('--aim-size', size));

  const colorPopup = $('aim-color-popup');
  const smileyPopup = $('aim-smiley-popup');
  [1, 2, 3, 4, 5, 6, 7, 10, 12, 13, 14, 15, 0, 8, 9, 11].forEach(index => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.style.background = PALETTE[index];
    swatch.title = `Color ${index}`;
    swatch.addEventListener('click', () => {
      style.color = index === 1 ? null : index;
      compose.style.color = PALETTE[index];
      $('aim-fmt-color').style.color = PALETTE[index];
      colorPopup.hidden = true;
      compose.focus();
    });
    colorPopup.append(swatch);
  });
  for (const face of ['🙂', '😉', '😛', '😮', '😢', '😠', '😎', '😇', '😘', '🤔', '😂', '💀']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = face;
    button.addEventListener('click', () => { insert(face); smileyPopup.hidden = true; });
    smileyPopup.append(button);
  }
  function insert(text) {
    const start = compose.selectionStart ?? compose.value.length;
    compose.setRangeText(text, start, compose.selectionEnd ?? start, 'end');
    compose.focus();
  }
  const popups = [colorPopup, smileyPopup];
  function flip(popup) { const show = popup.hidden; popups.forEach(p => { p.hidden = true; }); popup.hidden = !show; }
  $('aim-fmt-color').addEventListener('click', () => flip(colorPopup));
  $('aim-fmt-smiley').addEventListener('click', () => flip(smileyPopup));
  $('aim-expressions').addEventListener('click', () => flip(smileyPopup));
  $('aim-fmt-link').addEventListener('click', () => insert('https://'));
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest?.('.aim-popup, #aim-fmt-color, #aim-fmt-smiley, #aim-expressions')) popups.forEach(p => { p.hidden = true; });
  });

  // ---------- Window lifecycle ----------
  document.addEventListener('xp:closed', event => {
    if (event.detail?.window === 'messenger-im' && socket) {
      quitting = true;
      send('QUIT :Signed off');
      socket.close();
    }
  });
  let autoTried = false;
  document.addEventListener('xp:window-opened', event => {
    if (event.detail?.window !== 'messenger') return;
    dialog.hidden = true;
    if (autoLogin.checked && !autoTried && !socket && NICK_RE.test(nameInput.value.trim())) { autoTried = true; signOn(); }
    else setTimeout(() => nameInput.focus(), 50);
  });
  compose.disabled = true;
  $('aim-send').disabled = true;

  window.JHMessenger = { _test: { parse, stripCodes } };
})();
