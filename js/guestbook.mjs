// Guestbook.exe: a self-hosted guestbook on the Biblio VPS
// (infrastructure/guestbook/server.py). No account is needed.
//
// Posting requires solving a proof-of-work CAPTCHA (ALTCHA format): the server
// signs a SHA-256 puzzle, this page brute-forces it in a Web Worker, and the
// server checks the answer, its signature, its age and that it was not reused.
// Visitor text is only ever inserted with textContent, never as HTML.
const panel = document.querySelector('[data-window="guestbook"]');

// Pure-JS SHA-256 of an ASCII string, returning lowercase hex. It is much
// faster than awaiting crypto.subtle for every one of thousands of guesses.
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

// Try numbers from start to end; return the one whose hash matches, or -1.
function solveRange(salt, challenge, start, end) {
  for (let number = start; number <= end; number += 1) {
    if (sha256Hex(salt + number) === challenge) return number;
  }
  return -1;
}

function solveInWorker(task) {
  const source = `${sha256Hex}\n${solveRange}\nonmessage = e => {
    const { salt, challenge, maxnumber } = e.data;
    postMessage(solveRange(salt, challenge, 0, maxnumber));
  };`;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  return new Promise((resolve, reject) => {
    const worker = new Worker(url);
    worker.onmessage = event => { worker.terminate(); URL.revokeObjectURL(url); resolve(event.data); };
    worker.onerror = error => { worker.terminate(); URL.revokeObjectURL(url); reject(error); };
    worker.postMessage(task);
  });
}

async function solveOnPage(task) {
  const step = 5000;
  for (let start = 0; start <= task.maxnumber; start += step) {
    const found = solveRange(task.salt, task.challenge, start, Math.min(task.maxnumber, start + step - 1));
    if (found >= 0) return found;
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  return -1;
}

async function solveChallenge(challenge) {
  const task = { salt: challenge.salt, challenge: challenge.challenge, maxnumber: challenge.maxnumber };
  if (typeof Worker === 'function' && typeof Blob === 'function' && typeof URL === 'function' && typeof URL.createObjectURL === 'function') {
    try { return await solveInWorker(task); } catch (error) { console.warn('Guestbook worker unavailable:', error); }
  }
  return solveOnPage(task);
}

if (panel) {
  const endpoint = (panel.dataset.apiEndpoint || 'https://biblio.jordanhardee.com/api/guestbook').replace(/\/$/, '');
  const form = document.getElementById('guestbook-form');
  const nameInput = document.getElementById('guestbook-name');
  const messageInput = document.getElementById('guestbook-message');
  const honeypot = document.getElementById('guestbook-website');
  const counter = document.getElementById('guestbook-count');
  const robot = document.getElementById('guestbook-robot');
  const robotLabel = document.getElementById('guestbook-robot-label');
  const submit = document.getElementById('guestbook-submit');
  const formStatus = document.getElementById('guestbook-form-status');
  const list = document.getElementById('guestbook-entries');
  const listStatus = document.getElementById('guestbook-status');
  const MIN_WAIT_MS = 4500; // The server refuses answers sooner than 4 s after issue.

  let solution = null;
  let solving = null;
  let posting = false;
  let loadSerial = 0;

  function setRobot(state, text) {
    robot.dataset.state = state;
    robot.setAttribute('aria-checked', state === 'done' ? 'true' : 'false');
    robotLabel.textContent = text;
  }

  function resetCaptcha() {
    solution = null;
    solving = null;
    setRobot('idle', "I'm not a robot");
  }

  function verify() {
    if (solution) return Promise.resolve(solution);
    if (solving) return solving;
    setRobot('busy', 'Verifying…');
    solving = (async () => {
      const response = await fetch(`${endpoint}/challenge`, { credentials: 'omit', cache: 'no-store' });
      const challenge = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(challenge.error || 'Verification is unavailable right now.');
      const issuedAt = Date.now();
      const number = await solveChallenge(challenge);
      if (number < 0) throw new Error('Verification failed. Please try again.');
      solution = {
        issuedAt,
        payload: { algorithm: challenge.algorithm, challenge: challenge.challenge, number, salt: challenge.salt, signature: challenge.signature },
      };
      setRobot('done', 'Verified — you are human');
      return solution;
    })().catch(error => {
      resetCaptcha();
      setRobot('error', "I'm not a robot — try again");
      throw error;
    });
    return solving;
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function render(entries) {
    list.replaceChildren();
    for (const entry of entries) {
      const item = document.createElement('li');
      item.className = 'guestbook-entry';
      const header = document.createElement('div');
      header.className = 'guestbook-entry-header';
      const name = document.createElement('strong');
      name.textContent = String(entry.name ?? '');
      const time = document.createElement('time');
      time.dateTime = String(entry.created ?? '');
      time.textContent = formatDate(entry.created);
      header.append(name, time);
      const message = document.createElement('p');
      message.className = 'guestbook-entry-message';
      message.textContent = String(entry.message ?? '');
      item.append(header, message);
      list.appendChild(item);
    }
  }

  async function loadEntries() {
    const attempt = ++loadSerial;
    listStatus.hidden = false;
    listStatus.textContent = 'Loading the guestbook…';
    try {
      const response = await fetch(endpoint, { credentials: 'omit', cache: 'no-cache' });
      if (!response.ok) throw new Error(`Guestbook returned ${response.status}`);
      const data = await response.json();
      if (attempt !== loadSerial) return;
      const entries = Array.isArray(data.entries) ? data.entries : [];
      render(entries);
      listStatus.textContent = entries.length ? '' : 'No entries yet. Be the first to sign!';
      listStatus.hidden = entries.length > 0;
    } catch (error) {
      if (attempt !== loadSerial) return;
      console.warn('Guestbook unavailable:', error);
      listStatus.textContent = "The guestbook can't be reached right now. Please try again later.";
    }
  }

  function updateCount() {
    counter.textContent = `${messageInput.value.length} / ${messageInput.maxLength}`;
  }

  async function post(event) {
    event.preventDefault();
    if (posting) return;
    const name = nameInput.value.trim();
    const message = messageInput.value.trim();
    if (!name || message.length < 2) {
      formStatus.dataset.tone = 'error';
      formStatus.textContent = 'Please enter your name and a message.';
      return;
    }
    posting = true;
    submit.disabled = true;
    formStatus.dataset.tone = '';
    formStatus.textContent = 'Signing…';
    try {
      const solved = await verify();
      const wait = solved.issuedAt + MIN_WAIT_MS - Date.now();
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      solution = null; // Each answer is single-use.
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, message, website: honeypot.value, altcha: solved.payload }),
      });
      const result = await response.json().catch(() => ({}));
      resetCaptcha();
      if (!response.ok) throw new Error(result.error || 'Something went wrong. Please try again.');
      messageInput.value = '';
      updateCount();
      formStatus.dataset.tone = 'ok';
      formStatus.textContent = result.status === 'published'
        ? 'Thanks for signing the guestbook!'
        : 'Thanks! Your message will appear once Jordan approves it.';
      loadEntries();
    } catch (error) {
      formStatus.dataset.tone = 'error';
      formStatus.textContent = error.message || 'Something went wrong. Please try again.';
    } finally {
      posting = false;
      submit.disabled = false;
    }
  }

  robot.addEventListener('click', () => { verify().catch(error => {
    formStatus.dataset.tone = 'error';
    formStatus.textContent = error.message;
  }); });
  robot.addEventListener('keydown', event => {
    if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); robot.click(); }
  });
  messageInput.addEventListener('input', updateCount);
  form.addEventListener('submit', post);
  document.addEventListener('xp:window-opened', event => {
    if (event.detail?.window === 'guestbook') loadEntries();
  });
  resetCaptcha();
  updateCount();
  loadEntries();
}
