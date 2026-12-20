// Windows Media Player for XP, browser recreation. Visualizations are drawn
// from a Web Audio analyser. "Aquarium Groove" is an original tune synthesized
// in the browser, so there is always something the pictures can react to.
(function () {
  'use strict';

  const root = document.getElementById('media-player');
  const canvas = document.getElementById('media-canvas');
  const ctx = canvas?.getContext('2d');
  if (!root || !ctx) return;

  const $ = id => document.getElementById(id);
  const titleEl = $('media-title');
  const artistEl = $('media-artist');
  const vizName = $('media-viz-name');
  const tracksEl = $('media-tracks');
  const seek = $('media-seek');
  const timeEl = $('media-time');
  const playBtn = $('media-play');
  const volume = $('media-volume');

  const TRACKS = [
    { title: 'Aquarium Groove', artist: 'Live synthesizer', synth: true, length: 96 },
    { title: 'File Select', artist: 'Super Mario 64', src: 'https://archive.org/download/super-mario-64-soundtrack/Super%20Mario%2064%20%28Soundtrack%29/1-18%20File%20Select.mp3' },
    { title: 'Voodoo People', artist: 'The Prodigy', src: 'https://archive.org/download/prodigydisco_202004/The%20Prodigy/The%20Prodigy/1994%20-%20The%20Prodigy%20-%20Voodoo%20People/01.%20The%20Prodigy%20-%20Voodoo%20People.mp3' },
    { title: 'Holy Moly', artist: 'Floppa Friday', src: 'assets/floppa-friday/holy-moly.mp3' },
  ];
  const VIZ = ['Alchemy • Bloom', 'Alchemy • Vortex', 'Particle Fountain', 'Spectrum Bars', 'Scope Ribbon', 'Plasma Tunnel', 'Starburst', 'Water Rings'];

  let audioCtx = null;
  let analyser = null;
  let master = null;
  let freq = new Uint8Array(128);
  let wave = new Uint8Array(256);
  let current = 0;
  let playing = false;
  let viz = 0;
  VIZ.forEach(name => vizName.add(new Option(name)));
  let mediaEl = null;
  let mediaSource = null;
  let analysedMedia = true;
  let synth = null;
  let frame = 0;
  let t0 = performance.now();

  // ---------- Playlist ----------
  function addRow(track, i) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    const name = document.createElement('span');
    name.textContent = track.title;
    const by = document.createElement('small');
    by.textContent = track.artist;
    b.append(name, by);
    b.addEventListener('click', () => { load(i); play(); });
    li.append(b);
    tracksEl.append(li);
  }
  TRACKS.forEach(addRow);

  const menu = root.querySelector('.media-menu');
  document.addEventListener('click', event => {
    const command = event.target.closest('[data-command]');
    menu.querySelectorAll('details[open]').forEach(item => {
      if (!item.contains(event.target) || command) item.open = false;
    });
    if (!command || !menu.contains(command)) return;
    const id = command.dataset.command;
    if (id === 'close') root.closest('.media-panel').querySelector('.xp-close').click();
    else if (id === 'media-about') $(id).showModal();
    else $(id).click();
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') menu.querySelectorAll('details').forEach(item => { item.open = false; });
  });
  $('media-file').addEventListener('change', event => {
    const first = TRACKS.length;
    for (const file of event.target.files) {
      const track = { title: file.name, artist: 'Local file', src: URL.createObjectURL(file) };
      addRow(track, TRACKS.push(track) - 1);
    }
    event.target.value = '';
    if (TRACKS.length > first) { load(first); play(); }
  });
  for (const id of ['media-playing', 'media-library']) {
    $(id).addEventListener('click', () => {
      const library = id === 'media-library';
      root.classList.toggle('is-library', library);
      $('media-playing').setAttribute('aria-pressed', String(!library));
      $('media-library').setAttribute('aria-pressed', String(library));
      root.querySelector('.media-playlist-head').textContent = library ? 'Media Library — All Music' : 'Now Playing';
      if (!library) startLoop();
    });
  }
  let previousVolume = 80;
  $('media-mute').addEventListener('click', () => {
    if (+volume.value) {
      previousVolume = volume.value;
      volume.value = 0;
    } else volume.value = previousVolume;
    volume.dispatchEvent(new Event('input'));
  });

  function ensureAudio() {
    if (audioCtx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    audioCtx = new AC();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = .78;
    freq = new Uint8Array(analyser.frequencyBinCount);
    wave = new Uint8Array(analyser.fftSize);
    master = audioCtx.createGain();
    master.gain.value = volume.value / 100;
    master.connect(analyser);
    analyser.connect(audioCtx.destination);
    return true;
  }

  function highlight() {
    [...tracksEl.children].forEach((li, i) => li.classList.toggle('is-current', i === current));
    titleEl.textContent = TRACKS[current].title;
    artistEl.textContent = TRACKS[current].artist;
  }

  function stopAll() {
    if (synth) { synth.stop(); synth = null; }
    if (mediaEl) { mediaEl.pause(); }
  }

  function load(index) {
    stopAll();
    current = (index + TRACKS.length) % TRACKS.length;
    highlight();
    seek.value = '0';
    const track = TRACKS[current];
    $('media-status').textContent = 'Ready';
    if (!track.synth) {
      if (mediaEl) { mediaEl.removeAttribute('src'); mediaEl.load(); }
      makeMedia(true);
      mediaEl.src = track.src;
    }
    updateTime();
  }

  function makeMedia(withCors) {
    if (mediaEl && analysedMedia === withCors) return;
    if (mediaEl) { mediaEl.pause(); mediaEl.removeAttribute('src'); mediaEl.load(); }
    mediaEl = new Audio();
    mediaEl.preload = 'none';
    analysedMedia = withCors;
    if (withCors) {
      mediaEl.crossOrigin = 'anonymous';
      if (ensureAudio()) {
        mediaSource = audioCtx.createMediaElementSource(mediaEl);
        mediaSource.connect(master);
      }
    } else {
      mediaEl.volume = volume.value / 100;
    }
    mediaEl.addEventListener('ended', () => { load(current + 1); play(); });
    mediaEl.addEventListener('timeupdate', updateTime);
    mediaEl.addEventListener('error', () => {
      // Some hosts don't allow the analyser to listen in. Play the track plainly
      // and let the visualizations improvise to its beat instead.
      if (analysedMedia && TRACKS[current].src) {
        const src = TRACKS[current].src;
        makeMedia(false);
        mediaEl.src = src;
        if (playing) mediaEl.play().catch(() => setPlaying(false));
      } else {
        artistEl.textContent = 'This track could not load.';
        setPlaying(false);
      }
    });
  }

  function setPlaying(on) {
    playing = on;
    $('media-status').textContent = on ? 'Playing' : 'Paused';
    playBtn.textContent = on ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
    playBtn.title = on ? 'Pause' : 'Play';
    root.classList.toggle('is-playing', on);
    if (on) startLoop();
  }

  function quietOtherMusic() {
    const tray = document.getElementById('xp-music-toggle');
    if (tray?.getAttribute('aria-pressed') === 'true') tray.click();
  }

  function play() {
    ensureAudio();
    audioCtx?.resume?.();
    quietOtherMusic();
    const track = TRACKS[current];
    if (track.synth) {
      if (!synth) synth = groove(audioCtx, master, track.length, () => { synth = null; load(current + 1); play(); });
      synth.play();
      setPlaying(true);
    } else {
      if (!mediaEl) load(current);
      mediaEl.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  }

  function pause() {
    if (synth) synth.pause();
    if (mediaEl) mediaEl.pause();
    setPlaying(false);
  }

  function stop() {
    if (synth) { synth.stop(); synth = null; }
    if (mediaEl) { mediaEl.pause(); try { mediaEl.currentTime = 0; } catch { /* not loaded */ } }
    setPlaying(false);
    $('media-status').textContent = 'Stopped';
    seek.value = '0';
    updateTime();
  }

  function fmt(s) {
    if (!Number.isFinite(s)) return '0:00';
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  }
  function position() {
    const track = TRACKS[current];
    if (track.synth) return { now: synth ? synth.time() : 0, total: track.length };
    return { now: mediaEl?.currentTime || 0, total: mediaEl?.duration || 0 };
  }
  function updateTime() {
    const { now, total } = position();
    const time = `${fmt(now)} / ${fmt(total)}`;
    if (timeEl.textContent !== time) timeEl.textContent = time;
    if (total && document.activeElement !== seek) seek.value = String(Math.round(now / total * 1000));
  }

  playBtn.addEventListener('click', () => (playing ? pause() : play()));
  $('media-stop').addEventListener('click', stop);
  $('media-next').addEventListener('click', () => { const was = playing; load(current + 1); if (was) play(); });
  $('media-prev').addEventListener('click', () => { const was = playing; load(current - 1); if (was) play(); });
  seek.addEventListener('change', () => {
    const { total } = position();
    const target = seek.value / 1000 * total;
    if (TRACKS[current].synth) synth?.seek(target);
    else if (mediaEl && total) mediaEl.currentTime = target;
  });
  volume.addEventListener('input', () => {
    const mute = $('media-mute');
    mute.setAttribute('aria-pressed', String(+volume.value === 0));
    mute.title = +volume.value ? 'Mute' : 'Unmute';
    mute.setAttribute('aria-label', mute.title);
    if (master) master.gain.value = volume.value / 100;
    if (mediaEl && !analysedMedia) mediaEl.volume = volume.value / 100;
  });
  function selectViz(index) {
    viz = (index + VIZ.length) % VIZ.length;
    vizName.selectedIndex = viz;
    ctx.clearRect(0, 0, W, H);
    if (root.classList.contains('is-library')) $('media-playing').click();
    startLoop();
  }
  vizName.onchange = () => selectViz(vizName.selectedIndex);
  $('media-viz-back').onclick = () => selectViz(viz - 1);
  $('media-viz').onclick = canvas.onclick = () => selectViz(viz + 1);
  const stage = canvas.parentElement;
  $('media-expand').onclick = async () => {
    if (document.fullscreenElement === stage) return document.exitFullscreen();
    if (root.classList.contains('expanded')) return root.classList.remove('expanded');
    if (stage.requestFullscreen) {
      try { await stage.requestFullscreen(); return; } catch { /* use in-window view */ }
    }
    root.classList.add('expanded');
  };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') root.classList.remove('expanded');
  });
  $('media-list-toggle').onclick = event => {
    if (root.classList.contains('is-library')) $('media-playing').click();
    event.currentTarget.setAttribute('aria-pressed', String(!root.classList.toggle('no-list')));
  };
  $('media-skin').onclick = event => {
    event.currentTarget.setAttribute('aria-pressed', String(root.classList.toggle('midnight')));
  };
  document.addEventListener('xp:restored', event => {
    if (event.detail?.window === 'media-player') startLoop();
  });
  document.addEventListener('visibilitychange', startLoop);

  // Stop the music when the window closes; keep it going when minimized.
  document.addEventListener('xp:closed', event => { if (event.detail?.window === 'media-player') {
      root.classList.remove('expanded');
      stop();
    } });
  document.addEventListener('xp:window-opened', event => {
    if (event.detail?.window !== 'media-player') return;
    highlight();
    startLoop();
  });

  // ---------- Original synth tune: "Aquarium Groove" ----------
  function groove(ac, out, length, onEnd) {
    const bpm = 112;
    const step = 60 / bpm / 4; // sixteenth notes
    const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
    const lead = [76, null, 72, 74, 76, null, 79, null, 77, 76, 74, null, 72, null, 74, 76,
      72, null, 69, 72, 74, null, 72, null, 71, null, 67, 69, 71, null, 74, null];
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    let index = 0;
    let nextTime = 0;
    let timer = 0;
    let startedAt = 0;
    let offset = 0;
    let running = false;
    const noise = (() => {
      const buffer = ac.createBuffer(1, ac.sampleRate * .2, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      return buffer;
    })();
    function note(type, f, t, dur, vol, glide) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + .008);
      g.gain.exponentialRampToValueAtTime(.0008, t + dur);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + dur + .02);
    }
    function hat(t, vol) {
      const s = ac.createBufferSource();
      s.buffer = noise;
      const f = ac.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 7000;
      const g = ac.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(.001, t + .05);
      s.connect(f).connect(g).connect(out);
      s.start(t);
      s.stop(t + .06);
    }
    function schedule(i, t) {
      const bar = Math.floor(i / 16) % 4;
      const s16 = i % 16;
      const chord = chords[bar];
      if (s16 % 4 === 0) note('sine', 150, t, .22, .55, 45); // kick
      if (s16 === 4 || s16 === 12) { hat(t, .22); note('triangle', 220, t, .09, .12, 120); } // snare
      if (s16 % 2 === 1) hat(t, .07);
      if (s16 % 4 === 0 || s16 === 10) note('square', hz(chord[0] - 24), t, step * 1.8, .09);
      note('triangle', hz(chord[s16 % 3] + 12), t, step * .9, .045);
      const melody = lead[(Math.floor(i / 2)) % lead.length];
      if (i % 2 === 0 && melody && Math.floor(i / 64) % 2 === 1) note('square', hz(melody), t, step * 1.7, .05);
    }
    function pump() {
      while (nextTime < ac.currentTime + .12) {
        if (index * step >= length) { stop(); onEnd?.(); return; }
        schedule(index, nextTime);
        index += 1;
        nextTime += step;
      }
    }
    function play() {
      if (running) return;
      running = true;
      nextTime = ac.currentTime + .05;
      startedAt = nextTime - index * step;
      timer = window.setInterval(pump, 25);
      pump();
    }
    function pause() { running = false; window.clearInterval(timer); offset = index * step; }
    function stop() { running = false; window.clearInterval(timer); }
    return {
      play, pause, stop,
      time: () => (running ? Math.max(0, ac.currentTime - startedAt) : offset || index * step),
      seek: s => { index = Math.max(0, Math.floor(s / step)); if (running) { nextTime = ac.currentTime + .05; startedAt = nextTime - index * step; } },
    };
  }

  // ---------- Visualizations ----------
  let W = 1;
  let H = 1;
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, canvas.clientWidth);
    H = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  resize();

  const peaks = new Float32Array(48);
  const stars = Array.from({ length: 140 }, () => ({ a: Math.random() * Math.PI * 2, r: Math.random(), s: .3 + Math.random() }));

  function sample(now) {
    const audible = playing && analyser && (TRACKS[current].synth || analysedMedia);
    if (audible) {
      analyser.getByteFrequencyData(freq);
      analyser.getByteTimeDomainData(wave);
      return;
    }
    // Silent or not analysable: an improvised spectrum that still dances.
    const beat = playing ? Math.pow(Math.max(0, Math.sin(now / 1000 * Math.PI * 2 * 1.9)), 6) : 0;
    for (let i = 0; i < freq.length; i++) {
      const base = playing ? 150 * Math.exp(-i / 40) + 60 * beat * Math.exp(-i / 18) : 18 * Math.exp(-i / 60);
      freq[i] = Math.max(0, Math.min(255, base + (playing ? 45 : 8) * (Math.sin(now / 260 + i * .7) + Math.sin(now / 410 + i * .23)) / 2));
    }
    for (let i = 0; i < wave.length; i++) {
      wave[i] = 128 + (playing ? 40 + 50 * beat : 6) * Math.sin(i / wave.length * Math.PI * 6 + now / 180) * Math.sin(now / 900 + i / 30);
    }
  }
  const energy = (a, b) => { let sum = 0; for (let i = a; i < b; i++) sum += freq[i]; return sum / ((b - a) * 255); };

  function draw(now) {
    frame = 0;
    if (root.classList.contains('is-library') || root.closest('.module-closed, .module-minimized') || document.hidden) return;
    sample(now);
    const t = (now - t0) / 1000;
    const bass = energy(0, 8);
    const mids = energy(8, 48);
    if (viz < 2) alchemy(t, bass, mids, viz === 1);
    else if (viz === 2) fountain(t, bass, mids);
    else if (viz === 3) bars();
    else if (viz === 4) scope(t, bass);
    else if (viz === 5) tunnel(t, bass, mids);
    else if (viz === 6) starburst(t, bass);
    else rings(t, bass, mids);
    updateTime();
    frame = requestAnimationFrame(draw);
  }
  function startLoop() { if (!frame) frame = requestAnimationFrame(draw); }

  // Layers of luminous, twisting loops with independent bass and treble motion.
  function alchemy(t, bass, mids, vortex) {
    const size = Math.min(W, H);
    ctx.fillStyle = 'rgba(1, 0, 12, .29)';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.globalCompositeOperation = 'lighter';
    const phase = t * .64;
    for (let layer = 0; layer < 42; layer++) {
      const z = layer / 42;
      const twist = phase + z * (1.7 + Math.sin(phase) * .9);
      const depth = vortex ? (z + t * .24) % 1 : z;
      const radius = size * (vortex ? .035 + depth ** 2 * .75 : .19 + z * .19 + bass * .095);
      ctx.beginPath();
      for (let i = 0; i <= 240; i++) {
        const a = i * Math.PI / 120;
        const ripple = (wave[Math.floor(i * (wave.length - 1) / 240)] - 128) / 128;
        const petal = Math.sin(a * (vortex ? 4 : 5) + twist * 2);
        const r = radius * (1 + (.26 + mids * .33) * petal + .12 * Math.cos(3 * a - t + z * 5) + ripple * .13);
        const x = Math.cos(a + phase) * r + size * .09 * Math.sin(phase * 2 + depth * 6);
        const y = Math.sin(a + phase) * r * (.83 + .15 * Math.sin(t + z * 4));
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = `hsla(${190 + 128 * z + 60 * Math.sin(phase) + bass * 36},100%,58%,${.09 + .2 * Math.sin(z * Math.PI)})`;
      ctx.lineWidth = .6 + bass * 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function fountain(t, bass, mids) {
    ctx.fillStyle = 'rgba(0, 2, 18, .25)';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 12; j++) {
      ctx.fillStyle = `hsl(${(t * 35 + j * 16) % 360}, 100%, 65%)`;
      for (let i = 0; i < 100; i++) {
        const u = (i / 100 + t * .45) % 1;
        const a = j * Math.PI / 6 + t - u * 3;
        const x = W * (.5 + Math.cos(a) * u * (.42 + mids * .3));
        const y = H * (.95 - u * (1 - u) * (2.6 + bass + Math.sin(a) * .6));
        ctx.globalAlpha = 1 - u;
        const d = 1 + freq[j * 3] / 80 + Math.sin(a) * .7;
        ctx.fillRect(x, y, d, d);
      }
    }
    ctx.restore();
  }

  function bars() {
    ctx.fillStyle = 'rgba(0, 6, 20, .55)';
    ctx.fillRect(0, 0, W, H);
    const n = peaks.length;
    const gap = 3;
    const bw = (W - gap * (n + 1)) / n;
    for (let i = 0; i < n; i++) {
      const v = freq[Math.floor(Math.pow(i / n, 1.5) * freq.length * .85)] / 255;
      const h = v * H * .88;
      const x = gap + i * (bw + gap);
      const g = ctx.createLinearGradient(0, H, 0, H - h);
      g.addColorStop(0, '#0b3dbb');
      g.addColorStop(.6, '#2fd0ff');
      g.addColorStop(1, '#e8fbff');
      ctx.fillStyle = g;
      ctx.fillRect(x, H - h, bw, h);
      peaks[i] = Math.max(peaks[i] - H * .006, h);
      ctx.fillStyle = '#ffde59';
      ctx.fillRect(x, H - peaks[i] - 4, bw, 3);
    }
  }
  function scope(t, bass) {
    ctx.fillStyle = 'rgba(2, 10, 6, .22)';
    ctx.fillRect(0, 0, W, H);
    for (let pass = 0; pass < 3; pass++) {
      ctx.beginPath();
      for (let i = 0; i < wave.length; i++) {
        const x = i / (wave.length - 1) * W;
        const y = H / 2 + (wave[i] - 128) / 128 * H * (.42 - pass * .08) + Math.sin(t * 2 + pass) * 6;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = ['#7cff6b', '#21d4ff', '#ff58d8'][pass];
      ctx.lineWidth = 2.5 + bass * 4 - pass;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 12;
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
  function tunnel(t, bass, mids) {
    ctx.fillStyle = 'rgba(8, 0, 20, .35)';
    ctx.fillRect(0, 0, W, H);
    const cx = W / 2 + Math.sin(t * .7) * W * .08;
    const cy = H / 2 + Math.cos(t * .5) * H * .08;
    for (let k = 0; k < 18; k++) {
      const z = (k + (t * (1.2 + bass * 3)) % 1) / 18;
      const r = Math.pow(z, 2.2) * Math.max(W, H) * .9;
      ctx.beginPath();
      const sides = 6;
      for (let s = 0; s <= sides; s++) {
        const a = s / sides * Math.PI * 2 + t * .4 + k * .12;
        const rr = r * (1 + .18 * (freq[(s * 9 + k * 3) % 96] / 255));
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (s) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = `hsla(${(t * 50 + k * 18) % 360}, 95%, ${45 + mids * 35}%, ${.25 + z * .75})`;
      ctx.lineWidth = 1 + z * 4;
      ctx.stroke();
    }
  }
  function starburst(t, bass) {
    ctx.fillStyle = 'rgba(0, 0, 0, .28)';
    ctx.fillRect(0, 0, W, H);
    const cx = W / 2;
    const cy = H / 2;
    for (const s of stars) {
      s.r += (.004 + s.s * .01) * (1 + bass * 6);
      if (s.r > 1.2) { s.r = 0; s.a = Math.random() * Math.PI * 2; }
      const d = s.r * s.r * Math.max(W, H) * .75;
      const x = cx + Math.cos(s.a + t * .15) * d;
      const y = cy + Math.sin(s.a + t * .15) * d;
      ctx.fillStyle = `hsl(${(s.a * 57 + t * 40) % 360}, 90%, ${55 + s.r * 30}%)`;
      ctx.fillRect(x, y, 1 + s.r * 3.5, 1 + s.r * 3.5);
    }
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 30 + bass * 120);
    g.addColorStop(0, 'rgba(255, 240, 180, .55)');
    g.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  function rings(t, bass, mids) {
    ctx.fillStyle = 'rgba(0, 12, 30, .18)';
    ctx.fillRect(0, 0, W, H);
    for (let k = 0; k < 5; k++) {
      const cx = W * (.2 + .15 * k) + Math.sin(t + k) * 30;
      const cy = H * .5 + Math.cos(t * 1.3 + k) * H * .25;
      const r = 10 + ((t * 60 + k * 40) % 140) * (1 + bass);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = `hsla(${190 + k * 12 + mids * 60}, 90%, 65%, ${Math.max(0, 1 - r / 260)})`;
      ctx.lineWidth = 2 + bass * 5;
      ctx.stroke();
    }
  }

  // An idle picture before anything plays.
  highlight();
  titleEl.textContent = 'Press play';
  artistEl.textContent = `${TRACKS.length} tracks in the Now Playing list`;
  startLoop();
})();
