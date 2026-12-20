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
  const { VIZ_PRESETS: VIZ, drawViz, resolveViz } = window.XPVisuals;
  let preset = resolveViz(VIZ[0]);
  let shuffle = false;
  let repeat = false;
  const bands = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const filters = [];
  const bandInputs = bands.map((hz, i) => {
    const label = document.createElement('label');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = -12;
    slider.max = 12;
    slider.value = 0;
    slider.setAttribute('aria-label', hz + ' Hz');
    slider.oninput = () => { if (filters[i]) filters[i].gain.value = +slider.value; };
    label.append(slider, hz < 1000 ? hz : hz / 1000 + 'K');
    $('media-bands').append(label);
    return slider;
  });
  function toggle(id, callback) {
    $(id).onclick = () => {
      const on = $(id).getAttribute('aria-pressed') !== 'true';
      $(id).setAttribute('aria-pressed', String(on));
      callback(on);
    };
  }
  toggle('media-shuffle', on => { shuffle = on; });
  toggle('media-loop', on => { repeat = on; });
  toggle('media-eq', on => {
    $('media-bands').hidden = !on;
    if (on) $('media-playing').click();
  });
  toggle('media-menubar', on => { root.querySelector('.media-menu').hidden = !on; });
  toggle('media-handle', on => root.classList.toggle('collapsed', !on));
  $('media-add').onclick = () => $('media-file').click();
  $('media-choice').onchange = event => {
    const choice = event.target;
    if (choice.selectedIndex === 2) {
      $('media-add').click();
      choice.selectedIndex = Number(root.classList.contains('is-library'));
    } else $(choice.selectedIndex ? 'media-library' : 'media-playing').click();
  };
  function nextIndex() {
    return current + (shuffle ? 1 + Math.floor(Math.random() * (TRACKS.length - 1)) : 1);
  }
  function ended() {
    if (!repeat && !shuffle && current === TRACKS.length - 1) return stop();
    load(nextIndex());
    play();
  }

  let audioCtx = null;
  let analyser = null;
  let master = null;
  let freq = new Uint8Array(128);
  let wave = new Uint8Array(256);
  let current = 0;
  let playing = false;
  let seeking = false;
  let viz = 0;
  VIZ.forEach(name => vizName.add(new Option(name)));
  let mediaEl = null;
  let mediaSource = null;
  let analysedMedia = true;
  let synth = null;
  let frame = 0;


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
      const track = { title: file.name, artist: 'Local file', video: file.type.startsWith('video/'), src: URL.createObjectURL(file) };
      addRow(track, TRACKS.push(track) - 1);
    }
    event.target.value = '';
    if (TRACKS.length > first) { load(first); play(); }
  });
  for (const id of ['media-playing', 'media-library']) {
    $(id).addEventListener('click', () => {
      const library = id === 'media-library';
      root.classList.toggle('is-library', library);
      $('media-choice').selectedIndex = Number(library);
      $('media-playing').setAttribute('aria-pressed', String(!library));
      $('media-library').setAttribute('aria-pressed', String(library));
      root.querySelector('.media-playlist-head').textContent = library ? 'Media Library — All Media' : 'Now Playing';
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
    let tail = master;
    bands.forEach((hz, i) => {
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = hz;
      filter.Q.value = 1.4;
      filter.gain.value = +bandInputs[i].value;
      filters.push(filter);
      tail = tail.connect(filter);
    });
    tail.connect(analyser);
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
    root.classList.toggle('has-video', !!track.video);
    if (track.video) $('media-playing').click();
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
    mediaSource?.disconnect();
    mediaEl?.remove();
    mediaEl = document.createElement('video');
    mediaEl.playsInline = true;
    mediaEl.id = 'media-film';
    mediaEl.onclick = () => playBtn.click();
    canvas.after(mediaEl);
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
    mediaEl.addEventListener('ended', ended);
    mediaEl.addEventListener('timeupdate', updateTime);
    mediaEl.addEventListener('error', event => {
      if (event.target !== mediaEl || !TRACKS[current].src) return;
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
    root.classList.toggle('paused', !on);
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
    playBtn.title = on ? 'Pause' : 'Play';
    root.classList.toggle('is-playing', on);
    if (on) startLoop();
  }

  function quietOtherMusic() {
    const tray = document.getElementById('xp-music-toggle');
    if (tray?.getAttribute('aria-pressed') === 'true') tray.click();
  }

  function ensureSynth() {
    ensureAudio();
    if (!synth) synth = groove(audioCtx, master, TRACKS[current].length, () => { synth = null; ended(); });
  }

  function play() {
    ensureAudio();
    audioCtx?.resume?.();
    quietOtherMusic();
    const track = TRACKS[current];
    if (track.synth) {
      ensureSynth();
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
    root.classList.remove('paused');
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
    const time = fmt(now);
    if (timeEl.textContent !== time) timeEl.textContent = time;
    if (total && !seeking) seek.value = String(Math.round(now / total * 1000));
  }

  playBtn.addEventListener('click', () => (playing ? pause() : play()));
  $('media-stop').addEventListener('click', stop);
  $('media-next').addEventListener('click', () => { const was = playing; load(nextIndex()); if (was) play(); });
  $('media-prev').addEventListener('click', () => { const was = playing; load(current - 1); if (was) play(); });
  seek.addEventListener('input', () => { seeking = true; });
  seek.addEventListener('pointercancel', () => { seeking = false; });
  seek.addEventListener('change', () => {
    seeking = false;
    const { total } = position();
    const target = seek.value / 1000 * total;
    if (TRACKS[current].synth) { ensureSynth(); synth.seek(target); }
    else if (mediaEl && total) mediaEl.currentTime = target;
    updateTime();
  });
  function nudge(seconds) {
    const { now, total } = position();
    if (!total) return;
    seek.value = (now + seconds) / total * 1000;
    seek.dispatchEvent(new Event('change'));
  }
  $('media-rew').onclick = () => nudge(-5);
  $('media-ff').onclick = () => nudge(5);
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
    preset = resolveViz(VIZ[viz]);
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
  $('media-compact').onclick = () => $('media-skin').click();
  $('media-skin').onclick = event => {
    event.currentTarget.setAttribute('aria-pressed', String(root.classList.toggle('compact')));
  };
  document.addEventListener('xp:restored', event => {
    if (event.detail?.window === 'media-player') startLoop();
  });
  document.addEventListener('visibilitychange', startLoop);

  // Stop the music when the window closes; keep it going when minimized.
  document.addEventListener('xp:closed', event => {
    if (event.detail?.window === 'media-player') {
      root.classList.remove('expanded');
      stop();
    }
  });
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
      seek: s => { offset = s; index = Math.max(0, Math.floor(s / step)); if (running) { nextTime = ac.currentTime + .05; startedAt = nextTime - index * step; } },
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
  function draw(now) {
    frame = 0;
    if (root.closest('.module-closed, .module-minimized') || document.hidden) return;
    if (TRACKS[current].video || root.classList.contains('is-library')) {
      updateTime();
      frame = requestAnimationFrame(draw);
      return;
    }
    sample(now);
    ctx.save();
    ctx.resetTransform();
    drawViz(ctx, preset, freq, wave, { playing });
    ctx.restore();
    updateTime();
    frame = requestAnimationFrame(draw);
  }
  function startLoop() { if (!frame) frame = requestAnimationFrame(draw); }

  highlight();
  startLoop();
})();
