// Shared high scores for 3D Pinball (pinball.html).
//
// The game keeps its settings and its five-row High Scores table in
// /libsdl/SpaceCadetPinball/imgui_pb.ini inside Emscripten's in-memory file
// system, so on its own everything is forgotten when the page closes. This:
//   1. keeps that folder in the browser's IndexedDB, so settings survive;
//   2. before the game starts, writes the shared top five from the VPS
//      (infrastructure/pinball-scores/server.py) into the file, with the
//      checksum the game uses to reject edited tables;
//   3. watches the file while the game runs, and sends any new high score to
//      the VPS (after solving the same proof-of-work puzzle as the guestbook).
// Scores that can't be sent yet wait in localStorage and go next time.
(function () {
  'use strict';

  var DIR = '/libsdl/SpaceCadetPinball';
  var INI = DIR + '/imgui_pb.ini';
  var SECTION = '[Pinball][Settings]';
  var ROWS = 5;
  var EMPTY = { name: '', score: -999 }; // what the game writes for an unused row
  var endpoint = String(window.PINBALL_SCORES_ENDPOINT || 'https://biblio.jordanhardee.com/api/pinball').replace(/\/$/, '');
  var QUEUE_KEY = 'jordanhardee-pinball-unsent';
  var MIN_WAIT_MS = 4500; // the server refuses puzzle answers sooner than 4 s after issue

  var known = [];
  var lastText = null;
  var sending = false;

  // ---------- The game's settings file ----------
  function readIni() {
    try { return FS.readFile(INI, { encoding: 'utf8' }); } catch (e) { return null; }
  }
  function parseScores(text) {
    var rows = [];
    for (var i = 0; i < ROWS; i++) rows.push({ name: EMPTY.name, score: EMPTY.score });
    if (!text) return rows;
    var inSection = false;
    text.split(/\r?\n/).forEach(function (line) {
      if (/^\[.*\]$/.test(line.trim())) { inSection = line.trim() === SECTION; return; }
      if (!inSection) return;
      var m = /^([0-4])\.(Name|Score)=(.*)$/.exec(line);
      if (!m) return;
      if (m[2] === 'Name') rows[+m[1]].name = m[3];
      else rows[+m[1]].score = parseInt(m[3], 10) || 0;
    });
    return rows;
  }
  // high_score::read in the game: the sum of every name's characters and every
  // score, in 32-bit arithmetic, must equal "Verification" or the table is wiped.
  function checksum(rows) {
    var sum = 0;
    rows.forEach(function (row) {
      for (var i = 0; i < row.name.length; i++) sum = (sum + (row.name.charCodeAt(i) << 24 >> 24)) | 0;
      sum = (sum + row.score) | 0;
    });
    return sum;
  }
  function withScores(text, rows) {
    var keys = {};
    rows.forEach(function (row, i) { keys[i + '.Name'] = row.name; keys[i + '.Score'] = String(row.score); });
    keys.Verification = String(checksum(rows));
    var lines = text ? text.split(/\r?\n/) : [];
    var start = lines.findIndex(function (line) { return line.trim() === SECTION; });
    if (start < 0) {
      if (lines.length && lines[lines.length - 1] !== '') lines.push('');
      lines.push(SECTION);
      start = lines.length - 1;
    }
    var end = start + 1;
    while (end < lines.length && !/^\[.*\]$/.test(lines[end].trim())) end++;
    var body = lines.slice(start + 1, end).filter(function (line) {
      var key = line.split('=')[0];
      return !(key in keys) && line !== '';
    });
    Object.keys(keys).forEach(function (key) { body.push(key + '=' + keys[key]); });
    body.sort();
    return lines.slice(0, start + 1).concat(body, [''], lines.slice(end)).join('\n').replace(/\n{3,}/g, '\n\n');
  }
  function clean(name) {
    return String(name || '').replace(/[^\x20-\x7e]/g, '').replace(/ {2,}/g, ' ').trim().slice(0, 31).trim();
  }
  function sync(populate) {
    return new Promise(function (resolve) {
      try { FS.syncfs(populate, function () { resolve(); }); } catch (e) { resolve(); }
    });
  }

  // ---------- The VPS ----------
  function fetchWithTimeout(url, options, ms) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, ms) : 0;
    return fetch(url, Object.assign({ credentials: 'omit', cache: 'no-store', signal: controller && controller.signal }, options || {}))
      .finally(function () { clearTimeout(timer); });
  }
  function sharedTable() {
    return fetchWithTimeout(endpoint, {}, 4000).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).then(function (data) {
      if (!data || !Array.isArray(data.scores)) throw new Error('bad reply');
      var rows = data.scores.slice(0, ROWS).map(function (row) {
        return { name: clean(row.name), score: Math.max(1, Math.min(999999999, parseInt(row.score, 10) || 1)) };
      });
      while (rows.length < ROWS) rows.push({ name: EMPTY.name, score: EMPTY.score });
      return rows;
    });
  }

  // Pure-JS SHA-256 (as in js/guestbook.mjs): far faster than crypto.subtle per guess.
  function sha256Hex(text) {
    const K = sha256Hex.K || (sha256Hex.K = Uint32Array.from([
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ]));
    const length = text.length;
    const blocks = ((length + 8) >> 6) + 1;
    const words = new Uint32Array(blocks * 16);
    for (let i = 0; i < length; i += 1) words[i >> 2] |= (text.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8);
    words[length >> 2] |= 0x80 << (24 - (length % 4) * 8);
    words[blocks * 16 - 1] = length * 8;
    const w = new Uint32Array(64);
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    for (let block = 0; block < blocks; block += 1) {
      for (let t = 0; t < 16; t += 1) w[t] = words[block * 16 + t];
      for (let t = 16; t < 64; t += 1) {
        const a = w[t - 15], b = w[t - 2];
        const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
        const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let t = 0; t < 64; t += 1) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[t] + w[t]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }
  function solveRange(salt, challenge, start, end) {
    for (let number = start; number <= end; number += 1) {
      if (sha256Hex(salt + number) === challenge) return number;
    }
    return -1;
  }
  function solve(task) {
    return new Promise(function (resolve) {
      try {
        const source = sha256Hex + '\n' + solveRange + '\nonmessage = e => postMessage(solveRange(e.data.salt, e.data.challenge, 0, e.data.maxnumber));';
        const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
        const worker = new Worker(url);
        worker.onmessage = function (event) { worker.terminate(); URL.revokeObjectURL(url); resolve(event.data); };
        worker.onerror = function () { worker.terminate(); URL.revokeObjectURL(url); resolve(solveRange(task.salt, task.challenge, 0, task.maxnumber)); };
        worker.postMessage(task);
      } catch (e) {
        resolve(solveRange(task.salt, task.challenge, 0, task.maxnumber));
      }
    });
  }

  function loadQueue() {
    try { var q = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); return Array.isArray(q) ? q.slice(0, 20) : []; } catch (e) { return []; }
  }
  function saveQueue(queue) {
    try { if (queue.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(queue)); else localStorage.removeItem(QUEUE_KEY); } catch (e) { /* private mode */ }
  }
  function sendOne(entry) {
    var issued = Date.now();
    return fetchWithTimeout(endpoint + '/challenge', {}, 8000).then(function (response) {
      return response.json().then(function (challenge) {
        if (!response.ok) { var err = new Error(challenge.error || 'challenge refused'); err.status = response.status; throw err; }
        return solve({ salt: challenge.salt, challenge: challenge.challenge, maxnumber: challenge.maxnumber }).then(function (number) {
          var wait = issued + MIN_WAIT_MS - Date.now();
          return new Promise(function (resolve) { setTimeout(resolve, Math.max(0, wait)); }).then(function () {
            return fetchWithTimeout(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: entry.name, score: entry.score, altcha: {
                algorithm: challenge.algorithm, challenge: challenge.challenge, number: number, salt: challenge.salt, signature: challenge.signature } }),
            }, 10000);
          });
        });
      });
    }).then(function (response) {
      if (response.ok) return true;
      var err = new Error('HTTP ' + response.status); err.status = response.status; throw err;
    });
  }
  function flush() {
    if (sending) return;
    var queue = loadQueue();
    if (!queue.length) return;
    sending = true;
    var entry = queue[0];
    sendOne(entry).then(function () {
      var rest = loadQueue();
      rest.shift();
      saveQueue(rest);
      sending = false;
      flush();
    }, function (error) {
      sending = false;
      var rest = loadQueue();
      // A refused score (bad data, failed check) is retried a few times, then dropped.
      if (error && error.status >= 400 && error.status < 500 && error.status !== 429) {
        rest[0] = Object.assign({}, rest[0], { tries: (rest[0].tries || 0) + 1 });
        if (rest[0].tries >= 3) rest.shift();
        saveQueue(rest);
      }
      setTimeout(flush, 60000);
    });
  }
  function enqueue(entry) {
    var queue = loadQueue();
    queue.push({ name: clean(entry.name) || 'Space Cadet', score: entry.score });
    saveQueue(queue);
    flush();
  }

  // ---------- Start-up and watching ----------
  // Called from Module.preRun, before the game reads its settings.
  function prepare() {
    try { FS.mkdir('/libsdl'); } catch (e) { /* exists */ }
    try { FS.mkdir(DIR); } catch (e) { /* exists */ }
    try { FS.mount(IDBFS, {}, DIR); } catch (e) { /* no IndexedDB: memory only */ }
    return sync(true).then(function () {
      return sharedTable().then(function (rows) {
        FS.writeFile(INI, withScores(readIni(), rows));
      }, function () { /* VPS unreachable: the game keeps this browser's last table */ });
    }).then(function () {
      lastText = readIni();
      known = parseScores(lastText);
    });
  }
  // Called once the game is running: look for new rows every few seconds.
  function watch() {
    flush();
    setInterval(function () {
      var text = readIni();
      if (text === null || text === lastText) return;
      lastText = text;
      var rows = parseScores(text);
      var pool = known.map(function (row) { return row.name + '\u0000' + row.score; });
      rows.forEach(function (row) {
        if (row.score <= 0) return;
        var at = pool.indexOf(row.name + '\u0000' + row.score);
        if (at >= 0) pool.splice(at, 1);
        else enqueue(row);
      });
      known = rows;
      sync(false);
    }, 3000);
  }

  window.PinballScores = { prepare: prepare, watch: watch, _test: { parseScores: parseScores, checksum: checksum, withScores: withScores, clean: clean } };
})();
