// Background music is streamed from Internet Archive, not copied into this repo.
// Music is opt-in on every visit; the tray or Credits button starts it.
(function () {
  const track = 'https://archive.org/download/super-mario-64-soundtrack/Super%20Mario%2064%20%28Soundtrack%29/1-18%20File%20Select.mp3';
  const trayButton = document.getElementById('xp-music-toggle');
  const creditsButton = document.getElementById('credits-music-toggle');
  const status = document.getElementById('credits-music-status');
  if (!trayButton || !creditsButton) return;

  const audio = new Audio();
  audio.loop = true;
  audio.volume = 0.18;
  audio.preload = 'none';

  const popup = document.getElementById('xp-sound-popup');
  const source = document.getElementById('xp-sound-source');
  const volume = document.getElementById('xp-sound-volume');
  const play = document.getElementById('xp-sound-play');
  const output = document.getElementById('xp-volume-value');
  const message = document.getElementById('xp-sound-status');
  let water = null;
  let enabled = false;
  const isWater = () => source?.value === 'water';
  function pauseSound() {
    water?.stop();
    water = null;
    audio.pause();
  }

  const activeVideos = new Set();
  let failure = '';

  function refresh() {
    trayButton.textContent = enabled ? '♫' : '♪';
    trayButton.setAttribute('aria-pressed', String(enabled));
    if (popup) {
      play.textContent = enabled ? 'Pause' : 'Play';
      message.textContent = !enabled ? '' : activeVideos.size ? 'Paused for other audio.' :
        failure || (isWater() ? 'Waterfall playing' : audio.paused ? 'Loading music…' : 'Music playing');
    } else {
      trayButton.setAttribute('aria-label', enabled ? 'Mute background music' : 'Play background music');
    }
    creditsButton.textContent = enabled ? 'Mute music' : 'Play music';
    creditsButton.setAttribute('aria-pressed', String(enabled));
    if (status && isWater() && enabled) {
      status.textContent = message.textContent;
    } else if (status) {
      status.textContent = !enabled ? 'Music is off.' : activeVideos.has('kali') ? 'Paused for Kali soundtrack.' : activeVideos.has('iji-run') ? 'Paused for IJI Run.' : activeVideos.size ? 'Paused while a video plays.' : failure ||
        (audio.paused ? 'Music will start after a tap if autoplay is blocked.' : 'Playing on repeat.');
    }
  }

  function tryPlay() {
    if (!enabled || activeVideos.size || water || !audio.paused) return;
    if (isWater()) {
      water = window.playAquariumWater?.(audio.volume);
      failure = water ? '' : 'Waterfall unavailable. Try again.';
      refresh();
      return;
    }
    if (!audio.src) audio.src = track;
    failure = '';
    const playback = audio.play();
    if (playback && typeof playback.then === 'function') {
      playback.then(() => {
        failure = '';
        refresh();
      }).catch(error => {
        if (!enabled || activeVideos.size || isWater() || error.name === 'AbortError') return;
        failure = error.name === 'NotAllowedError'
          ? 'Tap anywhere on the page to start the music.'
          : 'The Archive.org music stream is unavailable right now.';
        refresh();
      });
    }
    refresh();
  }

  function toggleMusic() {
    enabled = !enabled;
    if (enabled) tryPlay();
    else { pauseSound(); failure = ''; }
    refresh();
  }

  function retryAfterInteraction(event) {
    if (!enabled || activeVideos.size || water || !audio.paused) return;
    if (isWater()) return;
    if (event.target instanceof Element && event.target.closest('#xp-music-toggle, #credits-music-toggle, #xp-hack-planet')) return;
    tryPlay();
  }

  if (popup) {
    function show(open) {
      popup.hidden = !open;
      trayButton.setAttribute('aria-expanded', String(open));
      if (open) source.focus({preventScroll:true});
    }
    trayButton.addEventListener('click', () => show(popup.hidden));
    play.addEventListener('click', toggleMusic);
    volume.addEventListener('input', () => {
      audio.volume = Number(volume.value) / 100;
      water?.setVolume(audio.volume);
      output.textContent = volume.value + '%';
    });
    source.addEventListener('change', () => {
      pauseSound();
      failure = '';
      if (enabled) tryPlay();
      refresh();
    });
    document.addEventListener('pointerdown', event => {
      if (!popup.hidden && !popup.contains(event.target) && !trayButton.contains(event.target)) show(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !popup.hidden) {
        show(false);
        trayButton.focus();
      }
    });
  } else {
    trayButton.addEventListener('click', toggleMusic);
  }
  creditsButton.addEventListener('click', () => {
    if (!enabled && source) source.value = 'music';
    toggleMusic();
  });
  for (const kind of ['happy', 'hack', 'huh', 'floppa', 'kali', 'slots', 'aquarium']) {
    document.addEventListener(`xp:${kind}-playback-start`, () => {
      activeVideos.add(kind);
      pauseSound();
      refresh();
    });
    document.addEventListener(`xp:${kind}-playback-stop`, () => {
      if (!activeVideos.delete(kind)) return;
      if (enabled) tryPlay();
      refresh();
    });
  }
  // These games have their own audio. Do not mix the SM64 menu music into them.
  const gameWindows = new Set(['doom', 'space-cadet-pinball', 'iji-run']);
  function gameOpened(event) {
    const game = event.detail?.window;
    if (!gameWindows.has(game)) return;
    activeVideos.add(game);
    pauseSound();
    refresh();
  }
  function gameClosed(event) {
    const game = event.detail?.window;
    if (!gameWindows.has(game) || !activeVideos.delete(game)) return;
    if (enabled) tryPlay();
    refresh();
  }
  document.addEventListener('xp:window-opened', gameOpened);
  document.addEventListener('xp:closed', gameClosed);
  document.addEventListener('xp:minimized', event => {
    if (event.detail?.window === 'iji-run') gameClosed(event);
  });
  document.addEventListener('xp:restored', event => {
    if (event.detail?.window === 'iji-run') gameOpened(event);
  });
  document.addEventListener('click', retryAfterInteraction, { capture: true });
  document.addEventListener('keydown', retryAfterInteraction, { capture: true });
  audio.addEventListener('error', () => {
    if (isWater()) return;
    failure = 'The Archive.org music stream is unavailable right now.';
    refresh();
  });
  refresh();
})();
