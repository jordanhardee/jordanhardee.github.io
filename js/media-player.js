// XP player. WMP Legacy Visualizers supplies the renderers and stereo analyzer.
// WMP 9 chrome and timing adapted from the same project. See assets/era/SOURCES.md.
(function () {
  'use strict';

  const root = document.getElementById('media-player');
  const canvas = document.getElementById('media-canvas');
  if (!root || !canvas) return;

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
    { title: 'File Select', artist: 'Super Mario 64', src: 'https://archive.org/download/super-mario-64-soundtrack/Super%20Mario%2064%20%28Soundtrack%29/1-18%20File%20Select.mp3' },
    { title: 'Voodoo People', artist: 'The Prodigy', src: 'https://archive.org/download/prodigydisco_202004/The%20Prodigy/The%20Prodigy/1994%20-%20The%20Prodigy%20-%20Voodoo%20People/01.%20The%20Prodigy%20-%20Voodoo%20People.mp3' },
    { title: 'Holy Moly', artist: 'Floppa Friday', src: 'assets/floppa-friday/holy-moly.mp3' },
  ];
  const { PRESETS, createEngine, createAnalyserSource, makeLevel } = window.XPVisuals;
  const level = makeLevel();
  const panel = root.closest('.media-panel');
  let engine, preset;
  let viz = 0;
  let VIZ = [];
  let version = 9;
  const timings = [];
  let due = 0;

  // The port lists unchanged effects once and adds numbered variants only
  // where a release actually changed the renderer. Keep WMP's menu order.
  function presetsFor(version) {
    const entries = new Map();
    for (const p of PRESETS) {
      const [, name, from, to = from] = /^(.*?)(?: \(WMP (\d+)(?:-(\d+))?\))?$/.exec(p.name);
      const key = p.group + ': ' + name;
      const target = p.vis === 'alchemy' ? 9 : version;
      if (!from || (+from <= target && target <= +to)) entries.set(key, { ...p, name, key });
    }
    return [...entries.values()];
  }

  function useSkin(n) {
    version = n;
    panel.classList.toggle('wmp9', n === 9);
    root.classList.remove('compact', 'collapsed');
    $('media-handle').setAttribute('aria-pressed', 'true');
    $('media-compact').setAttribute('aria-pressed', 'false');
    VIZ = presetsFor(n);
    vizName.replaceChildren();
    let group;
    for (const p of VIZ) {
      if (group?.label !== p.group) {
        group = document.createElement('optgroup');
        group.label = p.group;
        vizName.append(group);
      }
      group.append(new Option(p.key, p.key));
    }
    const key = preset?.key || (n === 9 ? 'Alchemy: Random' : 'Ambience: Water');
    selectViz(Math.max(0, VIZ.findIndex(p => p.key === key)), false);
    try { localStorage.setItem('jh-wmp-skin', String(n)); } catch {}
  }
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
  let current = 0;
  let playing = false;
  let requested = false;
  let seeking = false;
  let mediaEl = null;
  let mediaSource = null;
  let analysedMedia = true;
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
    analyser = createAnalyserSource({ context: audioCtx });
    configureAnalyser();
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
    tail.connect(analyser.input);
    tail.connect(audioCtx.destination);
    return true;
  }

  function highlight() {
    [...tracksEl.children].forEach((li, i) => li.classList.toggle('is-current', i === current));
    titleEl.textContent = TRACKS[current].title;
    artistEl.textContent = TRACKS[current].artist;
  }

  function load(index) {
    requested = false;
    mediaEl?.pause();
    setPlaying(false);
    root.classList.remove('paused');
    current = (index + TRACKS.length) % TRACKS.length;
    highlight();
    seek.value = '0';
    const track = TRACKS[current];
    root.classList.toggle('has-video', !!track.video);
    if (track.video) $('media-playing').click();
    $('media-status').textContent = 'Ready';
    startLoop();
    makeMedia(true);
    mediaEl.src = track.src;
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
      // Cross-origin media can still play without access to its samples.
      if (analysedMedia && /^https?:/.test(TRACKS[current].src)) {
        const src = TRACKS[current].src;
        makeMedia(false);
        mediaEl.src = src;
        if (requested) play();
      } else {
        requested = false;
        setPlaying(false);
        $('media-status').textContent = 'Cannot play file';
        artistEl.textContent = 'This track could not load.';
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
    if (on || preset.vis === 'particle') startLoop();
  }

  function quietOtherMusic() {
    const tray = document.getElementById('xp-music-toggle');
    if (tray?.getAttribute('aria-pressed') === 'true') tray.click();
  }

  function play() {
    ensureAudio();
    audioCtx?.resume?.();
    quietOtherMusic();
    if (!mediaEl || mediaEl.error) load(current);
    requested = true;
    const el = mediaEl;
    el.play().then(() => {
      if (requested && el === mediaEl && !el.paused) setPlaying(true);
    }).catch(error => {
      if (el === mediaEl && error.name !== 'AbortError' && !el.error) {
        requested = false;
        setPlaying(false);
      }
    });
  }

  function pause() {
    requested = false;
    if (mediaEl) mediaEl.pause();
    setPlaying(false);
  }

  function stop() {
    requested = false;
    if (mediaEl) { mediaEl.pause(); try { mediaEl.currentTime = 0; } catch { /* not loaded */ } }
    setPlaying(false);
    root.classList.remove('paused');
    $('media-status').textContent = 'Stopped';
    startLoop();
    seek.value = '0';
    updateTime();
  }

  function fmt(s) {
    if (!Number.isFinite(s)) return '0:00';
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  }
  function position() {
    return { now: mediaEl?.currentTime || 0, total: mediaEl?.duration || 0 };
  }
  function updateTime() {
    const { now, total } = position();
    const time = fmt(now);
    if (timeEl.textContent !== time) timeEl.textContent = time;
    if (total && !seeking) seek.value = String(Math.round(now / total * 1000));
  }

  playBtn.addEventListener('click', () => (requested ? pause() : play()));
  $('media-stop').addEventListener('click', stop);
  $('media-next').addEventListener('click', () => { const was = requested; load(nextIndex()); if (was) play(); });
  $('media-prev').addEventListener('click', () => { const was = requested; load(current - 1); if (was) play(); });
  seek.addEventListener('input', () => { seeking = true; });
  seek.addEventListener('pointercancel', () => { seeking = false; });
  seek.addEventListener('change', () => {
    seeking = false;
    const { total } = position();
    const target = seek.value / 1000 * total;
    if (mediaEl && total) mediaEl.currentTime = target;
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
  function configureAnalyser() {
    const old = preset.vis === 'musical' || (version === 8 && preset.vis !== 'alchemy');
    analyser?.setBuild(old ? 'wmp7' : 'wmp9', preset.vis === 'musical');
  }
  function selectViz(index, show = true) {
    viz = (index + VIZ.length) % VIZ.length;
    vizName.selectedIndex = viz;
    preset = VIZ[viz];
    vizName.title = preset.key;
    configureAnalyser();
    // Reuse the same canvas and family state across presets.
    if (engine?.kind === preset.vis && preset.vis !== 'spikes') engine.setPreset(preset.preset);
    else engine = createEngine(preset.vis, canvas, {
      preset: preset.preset, scale: 'original',
      options: { foregroundColor: version === 9 ? 0x89e116 : null }
    });
    timings.length = 0;
    due = 0;
    if (root.classList.contains('paused')) {
      level.state = 2;
      engine.render(level);
      engine.present();
    }
    if (show && root.classList.contains('is-library')) $('media-playing').click();
    startLoop();
  }
  vizName.onchange = () => selectViz(vizName.selectedIndex);
  $('media-viz-back').onclick = () => selectViz(viz - 1);
  $('media-viz').onclick = () => selectViz(viz + 1);
  canvas.ondblclick = () => $('media-expand').click();
  const stage = canvas.parentElement;
  // Use the XP flyout on desktop and the native grouped picker for touch and keyboard.
  const popup = document.createElement('div');
  popup.className = 'media-effects';
  popup.popover = 'auto';
  stage.append(popup);
  function effectsMenu(event) {
    if (!popup.showPopover || event.pointerType === 'touch') return;
    event.preventDefault();
    if (popup.matches(':popover-open')) popup.hidePopover();
    popup.replaceChildren();
    const families = document.createElement('div');
    const choices = document.createElement('div');
    popup.append(families, choices);
    function button(list, name, active, action) {
      const item = document.createElement('button');
      item.textContent = name;
      item.classList.toggle('checked', active);
      item.onclick = action;
      list.append(item);
      return item;
    }
    for (const family of new Set(VIZ.map(p => p.group))) {
      const fill = () => {
        for (const row of families.children) row.classList.toggle('selected', row === entry);
        choices.replaceChildren();
        VIZ.forEach((p, i) => {
          if (p.group === family) button(choices, p.name, i === viz, () => {
            popup.hidePopover();
            selectViz(i);
          });
        });
      };
      const entry = button(families, family, family === preset.group, fill);
      entry.onmouseenter = entry.onfocus = fill;
      if (family === preset.group) fill();
    }
    // Let long families scroll without moving the row under the pointer.
    const y = Math.max(0, Math.min(event.clientY, innerHeight - 300));
    popup.style.setProperty('--room', (innerHeight - y - 4) + 'px');
    popup.showPopover();
    popup.style.left = Math.max(0, Math.min(event.clientX, innerWidth - popup.offsetWidth)) + 'px';
    popup.style.top = y + 'px';
  }
  canvas.oncontextmenu = effectsMenu;
  vizName.onmousedown = event => {
    if (event.button === 0 && matchMedia('(hover: hover) and (pointer: fine)').matches) effectsMenu(event);
  };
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
    if (root.classList.contains('compact')) {
      $('media-compact').click();
      root.classList.add('no-list');
    }
    event.currentTarget.setAttribute('aria-pressed', String(!root.classList.toggle('no-list')));
  };
  toggle('media-compact', on => {
    if (on) $('media-playing').click();
    root.classList.toggle('compact', on);
  });
  const skins = $('media-skins');
  $('media-skin').onclick = () => {
    skins.returnValue = '';
    skins.querySelectorAll('button').forEach(b => b.classList.toggle('current', +b.value === version));
    skins.showModal();
  };
  skins.onclose = () => {
    if (['8', '9'].includes(skins.returnValue)) useSkin(+skins.returnValue);
  };
  document.addEventListener('xp:restored', event => {
    if (event.detail?.window === 'media-player') startLoop();
  });
  document.addEventListener('visibilitychange', startLoop);

  // Stop the music when the window closes; keep it going when minimized.
  document.addEventListener('xp:closed', event => {
    if (event.detail?.window === 'media-player') {
      popup.hidePopover?.();
      root.classList.remove('expanded');
      stop();
    }
  });
  document.addEventListener('xp:window-opened', event => {
    if (event.detail?.window !== 'media-player') return;
    highlight();
    startLoop();
  });

  // ---------- Visualizations ----------
  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    engine.resize();
    engine.present();
    startLoop();
  }
  function draw(now) {
    frame = 0;
    if (document.hidden || !canvas.clientWidth || !canvas.clientHeight ||
        panel.matches('.module-closed, .module-minimized')) return;
    if (now + 2 < due) return startLoop();
    const start = performance.now();
    const paused = root.classList.contains('paused');
    if (paused && preset.vis !== 'particle') return;
    if (playing && analysedMedia && analyser) analyser.fill(level);
    else {
      level.freq.forEach(bytes => bytes.fill(0));
      level.wave.forEach(bytes => bytes.fill(128));
      level.timeStamp = Math.floor(now * 10000);
    }
    // Preview before play, hold the image on pause. Particle keeps rotating.
    level.state = paused ? 1 : 2;
    engine.render(level);
    engine.present();
    const elapsed = performance.now() - start;
    timings.push(elapsed);
    if (timings.length > 8) timings.shift();
    const avg = timings.reduce((sum, ms) => sum + ms, 0) / timings.length;
    due = now + elapsed + (timings.length < 8 ? 30 :
      Math.trunc(Math.min(500, Math.max(10, Math.max(avg / .6, 100 / 3) - avg))));
    startLoop();
  }
  function startLoop() { if (!frame) frame = requestAnimationFrame(draw); }

  try { if (localStorage.getItem('jh-wmp-skin') === '8') version = 8; } catch {}
  useSkin(version);
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);
  highlight();
  updateTime();
})();
