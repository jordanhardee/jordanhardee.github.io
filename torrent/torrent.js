// TorrentXP: a small BitTorrent client that runs entirely in the browser,
// built on WebTorrent (vendored, MIT). It talks only to WebRTC peers and web
// seeds. Torrent names, file names and peer data come from strangers, so they
// are only ever written with textContent, never as HTML.
import WebTorrent from 'webtorrent';

const TRACKERS = [
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.webtorrent.dev',
  'wss://tracker.btorrent.xyz',
  'wss://tracker.files.fm:7073/announce',
];
// Sintel (2010), Blender Foundation, CC BY 3.0. The web seed lets it download
// even when no browser peers are online.
const SINTEL = 'magnet:?xt=urn:btih:08ada5a7a6183aae1e09d831df6748d566095a10&dn=Sintel'
  + '&tr=wss%3A%2F%2Ftracker.btorrent.xyz&tr=wss%3A%2F%2Ftracker.fastcast.nz&tr=wss%3A%2F%2Ftracker.openwebtorrent.com'
  + '&ws=https%3A%2F%2Fwebtorrent.io%2Ftorrents%2F&xs=https%3A%2F%2Fwebtorrent.io%2Ftorrents%2Fsintel.torrent';
const INTRO_KEY = 'torrentxp-intro-seen-v1';
const VIEW_KEY = 'torrentxp-view-v1';
const MEDIA = /\.(mp4|m4v|webm|mkv|mov|ogv|mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i;
const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const state = {
  selected: null,       // infoHash of the selected torrent
  filter: 'all',
  search: '',
  tab: 'general',
  added: new Map(),     // infoHash -> time added, for "Time Elapsed"
  order: [],            // infoHashes in the order they were added
  streaming: false,     // service worker ready for streaming
  playing: null,        // the File being played
};

// ---------- formatting ----------
function bytes(n) {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const units = ['B', 'kB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const v = n / 1024 ** i;
  return `${v.toFixed(i === 0 ? 0 : v < 10 ? 2 : 1)} ${units[i]}`;
}
const speed = n => (n > 50 ? `${(n / 1024).toFixed(1)} kB/s` : '');
const speedAlways = n => `${(Math.max(0, n) / 1024).toFixed(1)} kB/s`;
function duration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '∞';
  let s = Math.round(ms / 1000);
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s}s`;
  return `${s}s`;
}
const pct = p => `${(Math.floor(p * 1000) / 10).toFixed(1)}%`;

// ---------- toast ----------
let toastTimer;
function toast(message, isError = false) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.toggle('error', isError);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, isError ? 7000 : 4000);
}

// ---------- client ----------
let storageReady = Promise.resolve();
let client;
try {
  client = new WebTorrent();
} catch (err) {
  document.body.textContent = `TorrentXP could not start: ${err.message}`;
  throw err;
}
client.on('error', err => toast(String(err?.message || err), true));
if (!WebTorrent.WEBRTC_SUPPORT) {
  toast('This browser has no WebRTC, so only web seeds will work.', true);
}

// Old torrent data lives in the origin's private file system. When no other
// TorrentXP tab is open, clear what earlier visits left behind, then hold a
// shared lock so other tabs know this one is using it.
async function tidyStorage() {
  if (!navigator.locks || !navigator.storage?.getDirectory) return;
  try {
    await navigator.locks.request('torrentxp-active', { ifAvailable: true }, async lock => {
      if (!lock) return;
      const root = await navigator.storage.getDirectory();
      for await (const [name, handle] of root.entries()) {
        if (handle.kind === 'directory' && / - [0-9a-f]{8}$/.test(name)) {
          await root.removeEntry(name, { recursive: true }).catch(() => {});
        }
      }
    });
  } catch { /* Storage cleanup is best effort. */ }
  navigator.locks.request('torrentxp-active', { mode: 'shared' }, () => new Promise(() => {}));
}

// Streaming goes through a service worker scoped to /torrent/, which hands
// <video> range requests to WebTorrent so playback starts before the download ends.
async function setupStreaming() {
  if (!('serviceWorker' in navigator)) return false;
  try {
    const registration = await navigator.serviceWorker.register('./sw.min.js', { scope: './' });
    await navigator.serviceWorker.ready;
    const worker = registration.active;
    if (worker && worker.state !== 'activated') {
      await new Promise(resolve => {
        worker.addEventListener('statechange', () => { if (worker.state === 'activated') resolve(); });
        setTimeout(resolve, 3000);
      });
    }
    if (!navigator.serviceWorker.controller) {
      await new Promise(resolve => {
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
        setTimeout(resolve, 3000);
      });
    }
    client.createServer({ controller: registration });
    return Boolean(navigator.serviceWorker.controller);
  } catch (err) {
    console.warn('TorrentXP streaming unavailable', err);
    return false;
  }
}

function torrentByHash(hash) {
  return client.torrents.find(t => t.infoHash === hash) || null;
}
function selectedTorrent() {
  return state.selected ? torrentByHash(state.selected) : null;
}

function track(torrent) {
  const remember = () => {
    if (!torrent.infoHash || state.added.has(torrent.infoHash)) return;
    state.added.set(torrent.infoHash, Date.now());
    state.order.push(torrent.infoHash);
    if (!state.selected) state.selected = torrent.infoHash;
    render();
  };
  if (torrent.infoHash) remember(); else torrent.once('infoHash', remember);
  torrent.on('metadata', render);
  torrent.on('done', () => {
    toast(`Finished: ${torrent.name}`);
    render();
  });
  torrent.on('warning', err => console.warn('TorrentXP', err));
  torrent.on('error', err => toast(`${torrent.name || 'Torrent'}: ${err.message || err}`, true));
}

async function addTorrent(id) {
  if (!id) return;
  await storageReady;
  let source = id;
  if (typeof source === 'string') {
    source = source.trim();
    if (/^[0-9a-f]{40}$/i.test(source) || /^[a-z2-7]{32}$/i.test(source)) source = `magnet:?xt=urn:btih:${source}`;
    if (!/^(magnet:|https?:)/i.test(source)) {
      toast('That doesn’t look like a magnet link, info hash or .torrent URL.', true);
      return;
    }
  }
  try {
    const existing = await client.get(source);
    if (existing) {
      state.selected = existing.infoHash;
      toast('That torrent is already in the list.');
      render();
      return;
    }
  } catch { /* Unparseable ids fail in add() with a clearer message. */ }
  try {
    const torrent = client.add(source, { announce: TRACKERS, destroyStoreOnDestroy: true });
    track(torrent);
  } catch (err) {
    toast(`Could not add torrent: ${err.message || err}`, true);
  }
}

async function addTorrentFiles(fileList) {
  for (const file of fileList) {
    if (!/\.torrent$/i.test(file.name) && file.type !== 'application/x-bittorrent') {
      toast(`${file.name} is not a .torrent file. Use Create New Torrent to share files.`, true);
      continue;
    }
    const data = new Uint8Array(await file.arrayBuffer());
    await addTorrent(data);
  }
}

async function seedFiles(fileList) {
  if (!fileList.length) return;
  await storageReady;
  const torrent = client.seed([...fileList], { announce: TRACKERS }, t => {
    toast(`Sharing ${t.name}. Copy its magnet link and send it to a friend.`);
    render();
  });
  track(torrent);
}

function removeTorrent(torrent) {
  if (!torrent) return;
  if (state.playing && torrent.files.includes(state.playing)) stopPlayer();
  const hash = torrent.infoHash;
  client.remove(torrent, { destroyStore: true }, () => render());
  state.order = state.order.filter(h => h !== hash);
  state.added.delete(hash);
  if (state.selected === hash) state.selected = state.order[0] || null;
  render();
}

// ---------- files: play and save ----------
function largestMedia(torrent) {
  return torrent.files.filter(f => MEDIA.test(f.name)).sort((a, b) => b.length - a.length)[0] || null;
}

function stopPlayer() {
  const stage = $('#player-stage');
  $$('video, audio', stage).forEach(el => { el.pause(); el.removeAttribute('src'); el.load(); el.remove(); });
  state.playing = null;
  $('#player-hint').hidden = false;
}

async function playFile(file) {
  if (!file) { toast('This torrent has no video or audio file to stream.', true); return; }
  stopPlayer();
  const stage = $('#player-stage');
  const el = document.createElement(AUDIO.test(file.name) ? 'audio' : 'video');
  el.controls = true;
  el.autoplay = true;
  el.playsInline = true;
  el.title = file.name;
  el.addEventListener('error', () => {
    if (state.playing === file) toast(`Your browser can’t play ${file.name}. Try Save once it finishes.`, true);
  });
  file.select();
  if (state.streaming) {
    file.streamTo(el);
  } else if (file.done) {
    el.src = URL.createObjectURL(await file.blob());
  } else {
    toast('Streaming needs service workers, which this browser has turned off. Playback will start when the file finishes.', true);
    file.once?.('done', () => playFile(file));
    return;
  }
  $('#player-hint').hidden = true;
  stage.append(el);
  state.playing = file;
  showTab('player');
}

async function saveFile(file) {
  if (!file.done) { toast(`${file.name} hasn’t finished downloading yet.`); return; }
  try {
    const blob = await file.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    toast(`Could not save ${file.name}: ${err.message || err}`, true);
  }
}

async function saveTorrent(torrent) {
  if (!torrent?.ready) return;
  const done = torrent.files.filter(f => f.done);
  if (!done.length) { toast('No files have finished yet. Files save once they reach 100%.'); return; }
  for (const file of done) await saveFile(file);
}

async function copyMagnet(torrent) {
  if (!torrent?.magnetURI) return;
  try {
    await navigator.clipboard.writeText(torrent.magnetURI);
    toast('Magnet link copied.');
  } catch {
    window.prompt('Copy the magnet link:', torrent.magnetURI);
  }
}

// ---------- status ----------
function statusOf(t) {
  if (!t.ready) return { text: t.paused ? 'Paused' : 'Finding metadata', icon: 'meta', bar: '' };
  if (t.done) return { text: t.paused ? 'Finished' : 'Seeding', icon: t.paused ? 'paused' : 'seed', bar: 'seeding' };
  if (t.paused) return { text: 'Paused', icon: 'paused', bar: 'paused' };
  if (!t.numPeers) return { text: 'Connecting to peers', icon: 'down', bar: '' };
  return { text: 'Downloading', icon: 'down', bar: '' };
}
function peerCounts(t) {
  let seeds = 0;
  for (const w of t.wires) if (w.isSeeder || w.type === 'webSeed') seeds++;
  return { seeds, peers: t.wires.length - seeds };
}
const isActive = t => t.downloadSpeed > 512 || t.uploadSpeed > 512;
function matchesFilter(t) {
  if (state.search && !(t.name || t.infoHash || '').toLowerCase().includes(state.search)) return false;
  switch (state.filter) {
    case 'downloading': return !t.done;
    case 'completed': return t.done;
    case 'active': return isActive(t);
    case 'inactive': return !isActive(t);
    default: return true;
  }
}

// ---------- rendering ----------
const rowCache = new Map();
function cell(row, cls) {
  let td = row.querySelector(`td.${cls}`);
  if (!td) { td = document.createElement('td'); td.className = cls; row.append(td); }
  return td;
}
function setText(el, text) { if (el.textContent !== text) el.textContent = text; }

function torrentRow(t, index) {
  let row = rowCache.get(t.infoHash);
  if (!row) {
    row = document.createElement('tr');
    row.dataset.hash = t.infoHash;
    row.tabIndex = -1;
    ['num', 'name', 'size', 'done', 'status', 'seeds', 'peers', 'down', 'up', 'eta', 'upl', 'ratio'].forEach(c => cell(row, c));
    const icon = document.createElement('span');
    icon.className = 't-icon';
    const label = document.createElement('span');
    cell(row, 'name').append(icon, label);
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.append(document.createElement('i'), document.createElement('span'));
    cell(row, 'done').append(bar);
    rowCache.set(t.infoHash, row);
  }
  const st = statusOf(t);
  const { seeds, peers } = peerCounts(t);
  setText(cell(row, 'num'), String(index + 1));
  const nameCell = cell(row, 'name');
  nameCell.querySelector('.t-icon').className = `t-icon ${st.icon}`;
  setText(nameCell.lastChild, t.name || t.infoHash);
  nameCell.title = t.name || t.infoHash;
  setText(cell(row, 'size'), t.ready ? bytes(t.length) : '');
  const bar = cell(row, 'done').firstChild;
  bar.className = `bar ${st.bar}`;
  bar.firstChild.style.width = `${(t.progress * 100).toFixed(2)}%`;
  setText(bar.lastChild, pct(t.progress));
  setText(cell(row, 'status'), st.text);
  setText(cell(row, 'seeds'), String(seeds));
  setText(cell(row, 'peers'), String(peers));
  setText(cell(row, 'down'), t.done ? '' : speed(t.downloadSpeed));
  setText(cell(row, 'up'), speed(t.uploadSpeed));
  setText(cell(row, 'eta'), t.done || !t.ready ? '' : duration(t.timeRemaining));
  setText(cell(row, 'upl'), bytes(t.uploaded));
  setText(cell(row, 'ratio'), t.ready ? (t.uploaded / Math.max(1, t.downloaded)).toFixed(3) : '');
  row.classList.toggle('selected', t.infoHash === state.selected);
  return row;
}

function renderList() {
  const tbody = $('#torrent-rows');
  const torrents = state.order.map(torrentByHash).filter(Boolean);
  const shown = torrents.filter(matchesFilter);
  const rows = shown.map((t, i) => torrentRow(t, i));
  rows.forEach((row, i) => { if (tbody.children[i] !== row) tbody.insertBefore(row, tbody.children[i] || null); });
  while (tbody.children.length > rows.length) tbody.lastChild.remove();
  for (const hash of rowCache.keys()) if (!torrentByHash(hash)) rowCache.delete(hash);
  $('#empty').hidden = torrents.length > 0;

  const counts = { all: torrents.length, downloading: 0, completed: 0, active: 0, inactive: 0 };
  for (const t of torrents) {
    counts[t.done ? 'completed' : 'downloading']++;
    counts[isActive(t) ? 'active' : 'inactive']++;
  }
  for (const [key, n] of Object.entries(counts)) setText($(`[data-count="${key}"]`), `(${n})`);
}

function renderGeneral(t) {
  const g = key => $(`[data-g="${key}"]`);
  const values = t ? {
    elapsed: duration(Date.now() - (state.added.get(t.infoHash) || Date.now())),
    eta: t.done ? 'Finished' : t.ready ? duration(t.timeRemaining) : '–',
    downloaded: bytes(t.downloaded),
    down: speedAlways(t.downloadSpeed),
    uploaded: bytes(t.uploaded),
    up: speedAlways(t.uploadSpeed),
    peers: (() => { const c = peerCounts(t); return `${c.seeds} seeds, ${c.peers} peers`; })(),
    ratio: t.ready ? (t.uploaded / Math.max(1, t.downloaded)).toFixed(3) : '–',
    name: t.name || '–',
    size: t.ready ? `${bytes(t.length)} (${t.files.length} file${t.files.length === 1 ? '' : 's'})` : '–',
    pieces: t.ready ? `${t.pieces.length} × ${bytes(t.pieceLength)}` : '–',
    hash: t.infoHash || '–',
    comment: t.comment || '–',
  } : {};
  for (const el of $$('[data-g]')) setText(el, values[el.dataset.g] ?? '–');

  const canvas = $('#pieces');
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!t?.ready || !t.pieces.length) return;
  const n = t.pieces.length;
  const width = canvas.width;
  ctx.fillStyle = '#2f7ed8';
  for (let x = 0; x < width; x++) {
    const from = Math.floor((x / width) * n);
    const to = Math.max(from + 1, Math.floor(((x + 1) / width) * n));
    let have = 0;
    for (let i = from; i < to; i++) if (t.bitfield.get(i)) have++;
    if (have) {
      ctx.globalAlpha = have / (to - from);
      ctx.fillRect(x, 0, 1, canvas.height);
    }
  }
  ctx.globalAlpha = 1;
}

function placeholder(tbody, cols, text) {
  tbody.replaceChildren();
  const tr = document.createElement('tr');
  tr.className = 'placeholder';
  const td = document.createElement('td');
  td.colSpan = cols;
  td.textContent = text;
  tr.append(td);
  tbody.append(tr);
}

let filesFor = null;
function renderFiles(t) {
  const tbody = $('#file-rows');
  if (!t) { filesFor = null; placeholder(tbody, 4, 'Select a torrent.'); return; }
  if (!t.ready) { filesFor = null; placeholder(tbody, 4, 'Waiting for the torrent’s file list from peers…'); return; }
  if (filesFor !== t) {
    filesFor = t;
    tbody.replaceChildren();
    t.files.forEach((file, i) => {
      const tr = document.createElement('tr');
      tr.dataset.index = String(i);
      const name = document.createElement('td');
      name.textContent = file.path;
      name.title = file.path;
      const size = document.createElement('td');
      size.className = 'num';
      size.textContent = bytes(file.length);
      const done = document.createElement('td');
      const bar = document.createElement('div');
      bar.className = 'bar';
      bar.append(document.createElement('i'), document.createElement('span'));
      done.append(bar);
      const actions = document.createElement('td');
      const play = document.createElement('button');
      play.type = 'button'; play.className = 'mini'; play.textContent = '▶ Play'; play.dataset.fileAction = 'play';
      play.disabled = !MEDIA.test(file.name);
      const save = document.createElement('button');
      save.type = 'button'; save.className = 'mini'; save.textContent = 'Save'; save.dataset.fileAction = 'save';
      actions.append(play, save);
      tr.append(name, size, done, actions);
      tbody.append(tr);
    });
  }
  [...tbody.children].forEach(tr => {
    const file = t.files[Number(tr.dataset.index)];
    if (!file) return;
    const bar = tr.querySelector('.bar');
    bar.className = `bar ${file.done ? 'seeding' : ''}`;
    bar.firstChild.style.width = `${(file.progress * 100).toFixed(2)}%`;
    setText(bar.lastChild, pct(file.progress));
    const save = tr.querySelector('[data-file-action="save"]');
    save.disabled = !file.done;
    save.title = file.done ? `Save ${file.name}` : 'Available at 100%';
  });
}

function clientName(wire) {
  if (wire.type === 'webSeed') return 'Web seed';
  const id = wire.peerId ? String(wire.peerId) : '';
  const ascii = /^[0-9a-f]+$/i.test(id) ? id.slice(0, 16).replace(/../g, h => String.fromCharCode(parseInt(h, 16))) : id;
  const m = /^-([A-Za-z]{2})(\w{4})-/.exec(ascii);
  if (!m) return 'Unknown';
  const names = { WW: 'WebTorrent', WD: 'WebTorrent Desktop', BC: 'BitComet', qB: 'qBittorrent', TR: 'Transmission' };
  return `${names[m[1]] || m[1]} ${m[2].replace(/^0+/, '').split('').join('.')}`;
}

function renderPeers(t) {
  const tbody = $('#peer-rows');
  if (!t) { placeholder(tbody, 7, 'Select a torrent.'); return; }
  if (!t.wires.length) { placeholder(tbody, 7, 'No peers connected yet. Browsers can only reach WebRTC peers and web seeds.'); return; }
  tbody.replaceChildren();
  for (const wire of t.wires) {
    const tr = document.createElement('tr');
    const values = [
      wire.type === 'webSeed' ? (wire.remoteAddress || 'web seed') : (wire.remoteAddress ? `${wire.remoteAddress}${wire.remotePort ? `:${wire.remotePort}` : ''}` : 'WebRTC peer'),
      wire.type === 'webrtc' ? 'WebRTC' : wire.type === 'webSeed' ? 'HTTP' : String(wire.type || '?'),
      clientName(wire),
      speedAlways(wire.downloadSpeed()),
      speedAlways(wire.uploadSpeed()),
      bytes(wire.downloaded),
      bytes(wire.uploaded),
    ];
    values.forEach((v, i) => {
      const td = document.createElement('td');
      td.textContent = v;
      if (i >= 3) td.className = 'num';
      tr.append(td);
    });
    tbody.append(tr);
  }
}

let trackersFor = null;
function renderTrackers(t) {
  const tbody = $('#tracker-rows');
  const key = t ? `${t.infoHash}:${t.announce?.length}:${t.urlList?.length}` : null;
  if (key === trackersFor) return;
  trackersFor = key;
  if (!t) { placeholder(tbody, 2, 'Select a torrent.'); return; }
  tbody.replaceChildren();
  const list = [
    ...(t.announce || []).map(url => [url, /^wss?:/i.test(url) ? 'WebSocket tracker' : 'Unreachable from a browser']),
    ...(t.urlList || []).map(url => [url, 'Web seed']),
  ];
  if (!list.length) { placeholder(tbody, 2, 'No trackers.'); return; }
  for (const [url, kind] of list) {
    const tr = document.createElement('tr');
    const a = document.createElement('td'); a.textContent = url; a.title = url;
    const b = document.createElement('td'); b.textContent = kind;
    tr.append(a, b);
    tbody.append(tr);
  }
}

function renderToolbar(t) {
  $$('[data-needs-selection]').forEach(btn => { btn.disabled = !t; });
  if (!t) return;
  $('.tool[data-action="start"]').disabled = !t.paused;
  $('.tool[data-action="pause"]').disabled = t.paused;
  $('.tool[data-action="play"]').disabled = !t.ready || !largestMedia(t);
  $('.tool[data-action="save"]').disabled = !t.ready || !t.files.some(f => f.done);
  $('.tool[data-action="copy-magnet"]').disabled = !t.magnetURI;
}

function renderStatus() {
  const peers = client.torrents.reduce((n, t) => n + t.numPeers, 0);
  setText($('#sb-net'), WebTorrent.WEBRTC_SUPPORT
    ? `WebRTC: OK · ${peers} peer${peers === 1 ? '' : 's'}${state.streaming ? ' · streaming ready' : ''}`
    : 'WebRTC: unavailable');
  setText($('#sb-down'), `D: ${speedAlways(client.downloadSpeed)} T: ${bytes(client.torrents.reduce((n, t) => n + t.received, 0))}`);
  setText($('#sb-up'), `U: ${speedAlways(client.uploadSpeed)} T: ${bytes(client.torrents.reduce((n, t) => n + t.uploaded, 0))}`);
}

function render() {
  if (state.selected && !torrentByHash(state.selected)) state.selected = state.order[0] || null;
  const t = selectedTorrent();
  renderList();
  renderToolbar(t);
  renderStatus();
  if (state.tab === 'general') renderGeneral(t);
  if (state.tab === 'files') renderFiles(t);
  if (state.tab === 'peers') renderPeers(t);
  if (state.tab === 'trackers') renderTrackers(t);
  document.title = client.downloadSpeed > 50
    ? `[D: ${speedAlways(client.downloadSpeed)}] TorrentXP`
    : 'TorrentXP · a torrent client in your browser';
}

function showTab(name) {
  state.tab = name;
  $$('.tab').forEach(tab => {
    const on = tab.dataset.tab === name;
    tab.classList.toggle('selected', on);
    tab.setAttribute('aria-selected', String(on));
  });
  $$('.panel').forEach(panel => { panel.hidden = panel.dataset.panel !== name; });
  filesFor = null;
  trackersFor = null;
  render();
}

// ---------- dialogs ----------
function openDialog(id) {
  const dialog = document.getElementById(id);
  if (!dialog.open) dialog.showModal();
  return dialog;
}
$$('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-close]')) dialog.close();
  });
});
$('#intro-dialog').addEventListener('close', () => {
  try {
    if ($('#intro-ack').checked) localStorage.setItem(INTRO_KEY, '1');
    else localStorage.removeItem(INTRO_KEY);
  } catch { /* Private mode: show it again next time. */ }
});
$('#link-form').addEventListener('submit', () => {
  const value = $('#link-input').value;
  $('#link-input').value = '';
  addTorrent(value);
});

// ---------- views ----------
function loadView() {
  let view = {};
  try { view = JSON.parse(localStorage.getItem(VIEW_KEY) || '{}'); } catch { /* Defaults. */ }
  return { sidebar: view.sidebar !== false, details: view.details !== false, status: view.status !== false };
}
const view = loadView();
function applyView() {
  $('#sidebar').classList.toggle('off', !view.sidebar);
  $('#details').classList.toggle('off', !view.details);
  $('#statusbar').classList.toggle('off', !view.status);
  $('[data-action="toggle-sidebar"]').classList.toggle('checked', view.sidebar);
  $('[data-action="toggle-details"]').classList.toggle('checked', view.details);
  $('[data-action="toggle-status"]').classList.toggle('checked', view.status);
  try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch { /* Not saved. */ }
}
applyView();

// ---------- actions ----------
const actions = {
  'add-file': () => $('#torrent-file').click(),
  'add-link': () => { openDialog('link-dialog'); $('#link-input').focus(); },
  create: () => $('#seed-files').click(),
  sample: () => addTorrent(SINTEL),
  remove: () => removeTorrent(selectedTorrent()),
  start: () => { selectedTorrent()?.resume(); render(); },
  pause: () => { selectedTorrent()?.pause(); render(); },
  play: () => { const t = selectedTorrent(); if (t?.ready) playFile(largestMedia(t)); },
  save: () => saveTorrent(selectedTorrent()),
  'copy-magnet': () => copyMagnet(selectedTorrent()),
  intro: () => openDialog('intro-dialog'),
  about: () => openDialog('about-dialog'),
  'toggle-sidebar': () => { view.sidebar = !view.sidebar; applyView(); },
  'toggle-details': () => { view.details = !view.details; applyView(); },
  'toggle-status': () => { view.status = !view.status; applyView(); },
};

function closeMenus(except) {
  $$('.menu').forEach(menu => {
    if (menu === except) return;
    $('.menu-list', menu).hidden = true;
    $('.menu-title', menu).setAttribute('aria-expanded', 'false');
  });
}

document.addEventListener('click', event => {
  const title = event.target.closest('.menu-title');
  if (title) {
    const menu = title.parentElement;
    const list = $('.menu-list', menu);
    closeMenus(menu);
    list.hidden = !list.hidden;
    title.setAttribute('aria-expanded', String(!list.hidden));
    return;
  }
  if (!event.target.closest('.menu-list')) closeMenus();

  const actionEl = event.target.closest('[data-action]');
  if (actionEl && !actionEl.disabled) {
    closeMenus();
    actions[actionEl.dataset.action]?.();
    return;
  }
  const cat = event.target.closest('.cat');
  if (cat) {
    state.filter = cat.dataset.filter;
    $$('.cat').forEach(c => { const on = c === cat; c.classList.toggle('selected', on); c.setAttribute('aria-selected', String(on)); });
    render();
    return;
  }
  const tab = event.target.closest('.tab');
  if (tab) { showTab(tab.dataset.tab); return; }
  const row = event.target.closest('#torrent-rows tr');
  if (row) {
    state.selected = row.dataset.hash;
    filesFor = null;
    trackersFor = null;
    render();
    return;
  }
  const fileBtn = event.target.closest('[data-file-action]');
  if (fileBtn && !fileBtn.disabled) {
    const t = selectedTorrent();
    const file = t?.files[Number(fileBtn.closest('tr').dataset.index)];
    if (!file) return;
    if (fileBtn.dataset.fileAction === 'play') playFile(file);
    else saveFile(file);
  }
});

document.addEventListener('dblclick', event => {
  const row = event.target.closest('#torrent-rows tr');
  if (!row) return;
  const t = torrentByHash(row.dataset.hash);
  if (t?.ready && largestMedia(t)) playFile(largestMedia(t));
  else showTab('files');
});

$('#filter').addEventListener('input', event => {
  state.search = event.target.value.trim().toLowerCase();
  render();
});
$('#torrent-file').addEventListener('change', event => {
  addTorrentFiles([...event.target.files]);
  event.target.value = '';
});
$('#seed-files').addEventListener('change', event => {
  seedFiles([...event.target.files]);
  event.target.value = '';
});

document.addEventListener('keydown', event => {
  const typing = event.target.closest('input, textarea');
  const mod = event.ctrlKey || event.metaKey;
  if (event.key === 'F1') { event.preventDefault(); actions.intro(); }
  else if (mod && event.key.toLowerCase() === 'o') { event.preventDefault(); actions['add-file'](); }
  else if (mod && event.key.toLowerCase() === 'u') { event.preventDefault(); actions['add-link'](); }
  else if (mod && event.key.toLowerCase() === 'n') { event.preventDefault(); actions.create(); }
  else if (event.key === 'Escape') closeMenus();
  else if (!typing && event.key === 'Delete' && selectedTorrent()) actions.remove();
  else if (!typing && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
    const rows = $$('#torrent-rows tr');
    if (!rows.length) return;
    const i = rows.findIndex(r => r.dataset.hash === state.selected);
    const next = rows[Math.max(0, Math.min(rows.length - 1, i + (event.key === 'ArrowDown' ? 1 : -1)))];
    state.selected = next.dataset.hash;
    filesFor = null;
    trackersFor = null;
    event.preventDefault();
    render();
  }
});

// Paste a magnet link anywhere outside a text box.
document.addEventListener('paste', event => {
  if (event.target.closest('input, textarea')) return;
  const text = event.clipboardData?.getData('text') || '';
  if (/^\s*magnet:/i.test(text)) { event.preventDefault(); addTorrent(text); }
});

// Drag and drop .torrent files.
let dragDepth = 0;
const overlay = $('#drop-overlay');
document.addEventListener('dragenter', event => {
  if (![...(event.dataTransfer?.types || [])].includes('Files')) return;
  dragDepth++;
  overlay.hidden = false;
});
document.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; overlay.hidden = true; } });
document.addEventListener('dragover', event => event.preventDefault());
document.addEventListener('drop', event => {
  event.preventDefault();
  dragDepth = 0;
  overlay.hidden = true;
  const files = [...(event.dataTransfer?.files || [])];
  if (files.length) addTorrentFiles(files);
  else {
    const text = event.dataTransfer?.getData('text') || '';
    if (text) addTorrent(text);
  }
});

// ---------- start ----------
setInterval(render, 1000);
render();
storageReady = tidyStorage();
setupStreaming().then(ok => { state.streaming = ok; render(); });

let seenIntro = false;
try { seenIntro = localStorage.getItem(INTRO_KEY) === '1'; } catch { /* Show it. */ }
if (!seenIntro) openDialog('intro-dialog');

// A magnet passed as ?magnet=… or #magnet:… opens straight away.
const params = new URLSearchParams(location.search);
const startLink = params.get('magnet') || (location.hash.startsWith('#magnet:') ? decodeURIComponent(location.hash.slice(1)) : '');
if (startLink) addTorrent(startLink);

window.addEventListener('pagehide', () => { try { client.destroy(); } catch { /* Closing anyway. */ } });
