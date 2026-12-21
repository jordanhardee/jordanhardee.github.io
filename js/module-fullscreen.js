// Fullscreen modules use the browser's Fullscreen API where supported.
// iPhone Safari may reject arbitrary-element fullscreen, so provide a
// viewport-filling overlay with the same visible exit control instead.
(function () {
  const modules = [...document.querySelectorAll('[data-window].intel-panel, [data-window].hn-panel, [data-window].apod-panel, [data-window].office-panel, [data-window].xp-app-window')];
  const taskButtons = new Map([...document.querySelectorAll('.xp-task-button')].map(button => [button.dataset.window, button]));
  const casinoApps = new Set(['blackjack', 'brainrot-slots']);
  const casinoGate = document.getElementById('casino-gate');
  const casinoGameName = document.getElementById('casino-gate-game');
  const casinoCheckbox = document.getElementById('casino-gate-checkbox');
  const casinoEnter = document.getElementById('casino-gate-enter');
  const casinoCancel = document.getElementById('casino-gate-cancel');
  const clock = document.getElementById('xp-clock');
  let overlay = null;
  let pendingCasinoModule = null;
  let focusBeforeCasino = null;

  function moduleName(module) {
    const names = {
      'threat-intel': 'Cyber Threat Wire',
      'hacker-news': 'Hacker News',
      'nasa-apod': 'NASA APOD',
      'daily-office': 'Daily Office',
      'cyberchef': 'CyberChef',
      'internet-explorer': 'Internet Explorer',
      biblio: 'Biblio',
      'cursor-phreak': 'CursorPhreak',
      'club-penguin': 'Club Penguin',
      doom: 'DOOM',
      'space-cadet-pinball': '3D Pinball',
      torrent: 'TorrentXP',
      'control-panel': 'Control Panel',
      'qube-manager': 'Qube Manager', 'linux-files': 'Home Folder',
      'media-player': 'Windows Media Player',
      'cmd-terminal': 'Command Prompt',
      'kali-terminal': 'Kali terminal',
      'contact': 'Contact',
      'blackjack': 'Blackjack',
      'brainrot-slots': 'Brainrot Bonanza',
      'todo-folder': 'To Do',
      messenger: 'Sign On',
      'messenger-im': 'Instant Message',
      'solitaire': 'Solitaire',
      'chess': 'Chess',
      'unit-converter': 'Unit Converter',
      'graph-calculator': 'Graphing Calculator',
      'fractal-explorer': 'Fractal Explorer',
      'stellarium': 'Stellarium Web',
      'wikipedia-featured': 'Wikipedia Article of the Day',
      'news': 'News',
      'about': 'About Me',
      'credits': 'Credits',
      'patrick-stewart': 'Patrick Stewart Memorial',
      'release-cats': 'Release the Cats',
      'happy-exe': 'happy.exe',
      'zoom-exe': 'Zoom.exe'
    };
    return names[module.dataset.window] || 'Window';
  }

  function isExpanded(module) {
    return document.fullscreenElement === module || module.classList.contains('module-is-expanded');
  }

  function updateButtons() {
    modules.forEach(module => {
      const button = module.querySelector('.module-fullscreen-button');
      if (!button) return;
      const expanded = isExpanded(module) || module.classList.contains('happy-enlarged');
      const name = moduleName(module);
      if (module.dataset.window === 'happy-exe') {
        button.setAttribute('aria-label', `${expanded ? 'Shrink' : 'Enlarge'} happy.exe`);
        button.title = expanded ? 'Shrink happy.exe' : 'Enlarge happy.exe';
      } else {
        button.setAttribute('aria-label', `${expanded ? 'Exit' : 'Open'} ${name} fullscreen`);
        button.title = expanded ? `Exit fullscreen ${name}` : `Fullscreen ${name}`;
      }
      button.textContent = expanded ? '❐' : '□';
      const task = taskButtons.get(module.dataset.window);
      if (task) {
        const minimized = module.classList.contains('module-minimized');
        const closed = module.classList.contains('module-closed');
        task.classList.toggle('module-task-hidden', closed);
        task.classList.toggle('is-open', !minimized && !closed);
        task.setAttribute('aria-pressed', String(!minimized && !closed));
        task.setAttribute('aria-label', `${minimized || closed ? 'Restore' : 'Minimize'} ${name}`);
        task.title = `${minimized || closed ? 'Restore' : 'Minimize'} ${name}`;
      }
    });
  }

  function closeOverlay() {
    if (!overlay) return;
    overlay.classList.remove('module-is-expanded');
    overlay = null;
    document.body.classList.remove('module-overlay-open');
    updateButtons();
  }

  async function toggle(module) {
    if (module.classList.contains('module-minimized')) restore(module);
    if (module.dataset.window === 'happy-exe') {
      // Zoom the XP window itself; viewport fullscreen would letterbox this
      // portrait video on nearly every desktop display.
      const enlarged = module.classList.toggle('happy-enlarged');
      document.dispatchEvent(new CustomEvent('xp:happy-size-change', { detail: { enlarged } }));
      updateButtons();
      return;
    }
    if (module.classList.contains('module-is-expanded')) {
      closeOverlay();
      return;
    }
    if (document.fullscreenElement === module) {
      try { await document.exitFullscreen(); } catch (error) {
        console.info('Could not exit native fullscreen:', error.message);
      }
      updateButtons();
      return;
    }

    closeOverlay();
    if (document.fullscreenElement && document.exitFullscreen) {
      try { await document.exitFullscreen(); } catch { /* Continue with overlay. */ }
    }
    if (document.fullscreenEnabled && typeof module.requestFullscreen === 'function') {
      try {
        await module.requestFullscreen();
        updateButtons();
        return;
      } catch (error) {
        console.info('Using fullscreen overlay:', error.message);
      }
    }
    overlay = module;
    module.classList.add('module-is-expanded');
    document.body.classList.add('module-overlay-open');
    updateButtons();
  }

  async function minimize(module) {
    if (overlay === module) closeOverlay();
    if (document.fullscreenElement === module && document.exitFullscreen) {
      try { await document.exitFullscreen(); } catch (error) {
        console.info('Could not exit fullscreen before minimizing:', error.message);
      }
    }
    module.classList.add('module-minimized');
    updateButtons();
    document.dispatchEvent(new CustomEvent('xp:minimized', { detail: { window: module.dataset.window } }));
  }

  function restore(module) {
    module.classList.remove('module-minimized');
    updateButtons();
    document.dispatchEvent(new CustomEvent('xp:restored', { detail: { window: module.dataset.window } }));
    document.dispatchEvent(new CustomEvent('xp:bring-to-front', { detail: { window: module.dataset.window } }));
    if (window.matchMedia('(max-width: 1050px)').matches) {
      module.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  function openUnlockedApp(module) {
    // Apps load their scripts and styles the first time they open (js/lazy-apps.js).
    const ready = window.XPLazy?.ensure(module.dataset.window);
    if (ready && !ready.loaded) {
      if (module.dataset.loading) return;
      module.dataset.loading = '1';
      const go = () => { delete module.dataset.loading; openUnlockedApp(module); };
      ready.then(go, error => { console.warn(error); go(); }); // open anyway if it couldn't load
      return;
    }
    module.classList.remove('module-closed', 'module-minimized');
    const iframe = module.querySelector('iframe[data-src]');
    if (iframe && !iframe.getAttribute('src')) iframe.src = iframe.dataset.src;
    updateButtons();
    document.dispatchEvent(new CustomEvent('xp:window-opened', { detail: { window: module.dataset.window } }));
    document.dispatchEvent(new CustomEvent('xp:bring-to-front', { detail: { window: module.dataset.window } }));
  }

  function dismissCasinoGate() {
    if (!casinoGate) return;
    casinoGate.hidden = true;
    pendingCasinoModule = null;
    if (casinoCheckbox) casinoCheckbox.checked = false;
    if (casinoEnter) casinoEnter.disabled = true;
    focusBeforeCasino?.focus?.();
    focusBeforeCasino = null;
  }

  function requestCasinoAccess(module) {
    // Fail closed if the acknowledgment UI is unavailable.
    if (!casinoGate || !casinoCheckbox || !casinoEnter || !casinoCancel || !casinoGameName) return;
    if (casinoGate.hidden) focusBeforeCasino = document.activeElement;
    pendingCasinoModule = module;
    casinoGameName.textContent = moduleName(module);
    casinoCheckbox.checked = false;
    casinoEnter.disabled = true;
    casinoGate.hidden = false;
    casinoCheckbox.focus();
  }

  function openApp(module) {
    if (casinoApps.has(module.dataset.window) && module.classList.contains('module-closed')) {
      requestCasinoAccess(module);
      return;
    }
    openUnlockedApp(module);
  }

  casinoCheckbox?.addEventListener('change', () => {
    casinoEnter.disabled = !casinoCheckbox.checked;
  });
  casinoCancel?.addEventListener('click', dismissCasinoGate);
  casinoEnter?.addEventListener('click', () => {
    if (!casinoCheckbox.checked || !pendingCasinoModule) return;
    const module = pendingCasinoModule;
    dismissCasinoGate();
    openUnlockedApp(module);
  });
  casinoGate?.addEventListener('click', event => {
    if (event.target === casinoGate) dismissCasinoGate();
  });
  casinoGate?.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      dismissCasinoGate();
    } else if (event.key === 'Tab') {
      const focusables = [casinoCheckbox, casinoCancel, casinoEnter].filter(item => !item.disabled);
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  async function closeApp(module) {
    if (overlay === module) closeOverlay();
    if (document.fullscreenElement === module && document.exitFullscreen) {
      try { await document.exitFullscreen(); } catch { /* Continue closing. */ }
    }
    module.classList.remove('module-minimized');
    module.classList.add('module-closed');
    const iframe = module.querySelector('iframe[data-src]');
    if (iframe) iframe.removeAttribute('src');
    if (module.dataset.window === 'daily-office') module.querySelector('iframe')?.removeAttribute('src');
    document.dispatchEvent(new CustomEvent('xp:closed', { detail: { window: module.dataset.window } }));
    updateButtons();
  }

  function refreshClock() {
    if (!clock) return;
    const now = new Date();
    clock.textContent = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    clock.dateTime = now.toISOString();
  }

  modules.forEach(module => {
    module.querySelector('.module-fullscreen-button')?.addEventListener('click', () => toggle(module));
    module.querySelector('.module-minimize-button')?.addEventListener('click', () => minimize(module));
    module.querySelector('.module-close-button')?.addEventListener('click', () => closeApp(module));
    taskButtons.get(module.dataset.window)?.addEventListener('click', () => {
      if (module.classList.contains('module-closed')) openApp(module);
      else if (module.classList.contains('module-minimized')) restore(module);
      else minimize(module);
    });
  });
  document.addEventListener('xp:open-window', event => {
    const module = modules.find(item => item.dataset.window === event.detail?.window);
    if (module) openApp(module);
  });
  document.addEventListener('xp:close-window', event => {
    const module = modules.find(item => item.dataset.window === event.detail?.window);
    if (module && !module.classList.contains('module-closed')) closeApp(module);
  });
  document.addEventListener('fullscreenchange', updateButtons);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && overlay) closeOverlay();
  });
  refreshClock();
  window.setInterval(refreshClock, 30000);
  updateButtons();
})();
