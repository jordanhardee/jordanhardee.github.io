(() => {
  const root = document.documentElement;
  const button = document.getElementById('xp-aquarium-toggle');
  const taskbar = button.closest('.xp-taskbar');
  const edge = document.querySelector('.xp-aquarium-edge');
  const active = () => root.classList.contains('aquarium-view');
  let cursorTimer;
  let nativeFullscreen = false;
  let touchInput = false;

  function revealTaskbar(reveal) {
    taskbar.classList.toggle('aquarium-taskbar-visible', reveal);
  }

  function showCursor() {
    clearTimeout(cursorTimer);
    root.classList.remove('aquarium-cursor-idle');
    cursorTimer = setTimeout(() => {
      if (!taskbar.matches(':hover') && !document.querySelector('#xp-start-menu:not([hidden]), #xp-sound-popup:not([hidden]), #xp-time-popup:not([hidden])')) {
        root.classList.add('aquarium-cursor-idle');
      }
    }, 1800);
  }

  function setActive(enabled) {
    root.classList.toggle('aquarium-view', enabled);
    button.setAttribute('aria-pressed', String(enabled));
    button.title = enabled ? 'Exit fullscreen aquarium' : 'Fullscreen aquarium';
    button.setAttribute('aria-label', button.title);
    const clock = document.getElementById('xp-clock-settings');
    clock.title = enabled ? 'Switch between 12-hour and 24-hour time' : 'Clock settings';
    clock.setAttribute('aria-label', clock.title);
    revealTaskbar(false);
    if (enabled) {
      button.blur();
      showCursor();
    } else {
      clearTimeout(cursorTimer);
      root.classList.remove('aquarium-cursor-idle');
    }
    document.dispatchEvent(new Event('aquarium:view'));
  }

  function exit() {
    setActive(false);
    if (document.fullscreenElement === root) document.exitFullscreen?.().catch(() => {});
  }

  button.addEventListener('click', async () => {
    if (active()) {
      exit();
      return;
    }
    setActive(true);
    try {
      await root.requestFullscreen?.();
      if (!active() && document.fullscreenElement === root) await document.exitFullscreen();
    } catch {
      // The aquarium view also fills the browser viewport without native fullscreen.
    }
  });

  taskbar.addEventListener('click', event => {
    // Using the revealed taskbar should open the selected item on the desktop.
    if (active() && event.target.closest('.xp-task-button')) exit();
  }, true);

  document.getElementById('xp-start-menu').addEventListener('click', event => {
    if (active() && event.target.closest('button:not([data-folder-toggle],#xp-all-programs-toggle),a')) exit();
  }, true);

  document.addEventListener('fullscreenchange', () => {
    const wasFullscreen = nativeFullscreen;
    nativeFullscreen = document.fullscreenElement === root;
    if (wasFullscreen && !nativeFullscreen && active()) setActive(false);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active() && !document.querySelector('#xp-start-menu:not([hidden]), #xp-sound-popup:not([hidden]), #xp-time-popup:not([hidden])')) exit();
  });
  document.addEventListener('pointermove', event => {
    if (!active() || event.pointerType === 'touch') return;
    touchInput = false;
    const overTaskbar = taskbar.contains(event.target);
    const atEdge = event.clientY >= innerHeight - 8;
    revealTaskbar(overTaskbar || atEdge);
    showCursor();
  });
  root.addEventListener('pointerleave', event => {
    if (active() && !touchInput && event.pointerType !== 'touch') revealTaskbar(false);
  });
  edge.addEventListener('click', () => {
    if (active()) revealTaskbar(true);
  });
  document.addEventListener('pointerdown', event => {
    if (!active()) return;
    touchInput = event.pointerType === 'touch';
    if (!taskbar.contains(event.target) && event.target !== edge) revealTaskbar(false);
  });
})();
