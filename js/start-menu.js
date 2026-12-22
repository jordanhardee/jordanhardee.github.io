// Windows XP Start menu and on-demand desktop app launching.
(function () {
  const start = document.getElementById('xp-start-button');
  const startLabel = document.getElementById('xp-start-label');
  const menu = document.getElementById('xp-start-menu');
  const fartToggle = document.getElementById('xp-fart-toggle');
  const allProgramsToggle = document.getElementById('xp-all-programs-toggle');
  const allProgramsLabel = document.getElementById('xp-all-programs-label');
  const programList = document.getElementById('xp-program-list');
  const menuHome = document.getElementById('xp-menu-home');
  const menuDismiss = document.getElementById('xp-menu-dismiss');
  const chefFrame = document.getElementById('cyberchef-frame');
  const chefLoading = document.getElementById('cyberchef-loading');
  const skyFrame = document.getElementById('stellarium-frame');
  const skyLoading = document.getElementById('stellarium-loading');
  const hackButton = document.getElementById('xp-hack-planet');
  const hackOverlay = document.getElementById('xp-hack-video-overlay');
  const hackVideo = document.getElementById('xp-hack-video');
  const hackClose = document.getElementById('xp-hack-video-close');
  if (!start || !menu) return;
  let contactScriptRequested = false;
  const onDemandApps = {
    blackjack: new URL('./blackjack.mjs?v=20261105-casino', document.currentScript.src).href,
    'brainrot-slots': new URL('./brainrot-slots.mjs?v=20261119-gong', document.currentScript.src).href,
    solitaire: new URL('./solitaire.mjs?v=20261105-pointer', document.currentScript.src).href,
    chess: new URL('./chess-game.mjs?v=20261105-coach', document.currentScript.src).href,
    'unit-converter': new URL('./unit-converter.mjs?v=20261030-catalog', document.currentScript.src).href,
    'graph-calculator': new URL('./graph-calculator.mjs?v=20261029-1', document.currentScript.src).href,
    'fractal-explorer': new URL('./fractal-explorer.mjs?v=20261030-koch3', document.currentScript.src).href,
    'wikipedia-featured': new URL('./wikipedia-featured.mjs?v=20261103-full-article', document.currentScript.src).href,
    news: new URL('./news.mjs?v=20261030-1', document.currentScript.src).href,
    guestbook: new URL('./guestbook.mjs?v=20261221-selfhosted', document.currentScript.src).href,
  };
  const loadedApps = new Set();
  let kaliSoundActive = false;
  // Inline the 1.2 KB clip so the first open works even if Archive.org is slow.
  // The short "Dry fart" sound from the Archive.org Fart Sounds collection.
  // Playing directly inside the click handler satisfies iOS audio gesture rules.
  const fartAudio = typeof Audio === 'function'
    ? new Audio('data:audio/mpeg;base64,//NAxAATES54A0wwABH77BgYHjmrxIMIjsQwbg3LaQCYVq2FnNvsAMLTYxCHPIEEMe72CZO7uyd+7vtEY5CPd9ssghFQY//l38Hz+DgYlDmf/Oco7//8MYfVoFAoFAoFAoFAoFAoAAb/80LEDhep7wZfmJACVmnfyz6MBzMK7tHujRjLwTepjQF/AMALFEFMeOrD9BSoeuu741RBMoCl1W+ZEEHcOAi//lVy+XT6H//T1MgmpL//9BAwRL5i6a3QPnP/1uDy6PFvjRsyYEfKDM//80DECxcBTtQBmHgA1RlUdpEN6kvk3Chqbw1R7L+ySnaLUj2qNBkebcmZ/N3JviMbg0SImzPBcKXvuBdwf7gM7E9pS1c63aPSaSk8WmXkWFkDocbQfHdPp+9SCXYYgin37lslstms///zQsQKFsInHP+DGALi8ug9Vii86SGev3x5FPTMihU5pNlOqrF+KCjuFDGoaLMuZxKpElN8zeQ7ncdTbnnJ6TLyLhTGZiP3swbLWgY2ODAkWcfvFv0s/WHh3+oJ/5au0q+yXrLioZkye//zQMQLFzji2AGYYAEJCYGp9IFiadbipBLyS1HwJaHYhqVhS1HilxO468xZEls/dZZ5xPz3XZs5SL/yjPZgpa79062vZzUScshs/+ot7lZ4CMZ7GqWVt+q/Ib////y1GC/+MRezHGMC//NCxAkWuVbMBdhAAArBludTheapdZWxStx8WuazqQzVmgrd2LV2UakQJ3lC5lxC6oqkqreXuZlGiht1Q2N4XnHUtS5VVe+chhwfelpA8J0FyKialLAq0PW5fa6PldCAM2wfH2Cs+WGh//NAxAoUEHrQzEvYQbsbAdAWAn56IofHuoiyWH/xLB/AH8DeIrQPDb5u0z29ymUL21PN7L6L2TdTP4t5X9Hd25///XebfJbjRc2kV4U7J/TXCvlqgAAAhJSy/gXRX5V5ylV5aGZQef3/80LEFBSwdtY/SRAAa3K1tBeBZWIp5Z0MrIzrYSlQWah49SB7BQVDsyweIjJIRwE0uq1Itmu9ih7yKA68wjY4VapbRV0+mSpTJd5WLGYA/jnJOwDBVKGKsvy0lAk53IRaEIACD5KVxFH/80DEHRUQ2qABj0gAQiclPo5s+4jS5EkpOc8u4letSiQYJlljXgJBgFD5JxlCV0mxi8ZVRDq4odu0Lt/PaVp2t12/+ioQAcWBikgJcyBj0Zo5EQ2VuFRg1WTlAuBX8oTEUr/hK5w8d//zQsQjFEMyeAmTOAD+PEyBo8TG3/+tDyI6znf//jpqoqmmMSU43////Y6qoVOUw2yOV/////zjUUePTEFNRTMuOTYuMaqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQMQuAAADSAHAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NCxIkAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq')
    : null;
  if (fartAudio) {
    fartAudio.preload = 'auto';
    fartAudio.volume = 0.9;
  }

  function playFart() {
    if (!fartAudio || kaliSoundActive) return;
    try {
      fartAudio.pause();
      fartAudio.currentTime = 0;
      fartAudio.play().catch(error => {
        console.warn('Dry fart sound unavailable:', error);
      });
    } catch (error) {
      console.warn('Dry fart sound unavailable:', error);
    }
  }

  function loadContactOnDemand() {
    if (contactScriptRequested) return;
    contactScriptRequested = true;
    const script = document.createElement('script');
    script.src = 'js/contact.js?v=20261029-pgp-challenge2';
    script.onerror = () => {
      contactScriptRequested = false;
      console.error('Contact image could not load. Please reopen Contact.');
    };
    document.body.appendChild(script);
  }

  // On desktop, All Programs cascades out to the right like XP's; on phones it
  // swaps the left pane so the list has room.
  const flyoutQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(min-width: 651px)') : null;
  const flyout = () => Boolean(flyoutQuery?.matches);
  function showAllPrograms(open) {
    if (!allProgramsToggle || !programList || !menuHome) return;
    programList.hidden = !open;
    menuHome.hidden = open && !flyout();
    allProgramsToggle.setAttribute('aria-expanded', String(open));
    if (allProgramsLabel) allProgramsLabel.textContent = open && !flyout() ? 'Back' : 'All Programs';
    if (open) programList.scrollTop = 0;
    if (!open) closeFolders();
  }
  function closeFolders() {
    menu.querySelectorAll?.('[data-folder-toggle]').forEach(folder => {
      folder.setAttribute('aria-expanded', 'false');
      const contents = document.getElementById(folder.getAttribute('aria-controls'));
      if (contents) contents.hidden = true;
    });
  }

  function showMenu(open) {
    if (open) showAllPrograms(false);
    menu.hidden = !open;
    start.setAttribute('aria-expanded', String(open));
  }
  allProgramsToggle?.addEventListener('click', () => {
    showAllPrograms(allProgramsToggle.getAttribute('aria-expanded') !== 'true');
  });
  // XP opens All Programs (and its folders) on hover, and closes it when the
  // pointer moves back onto the pinned and frequent items.
  allProgramsToggle?.addEventListener('mouseenter', () => { if (flyout()) showAllPrograms(true); });
  menuHome?.addEventListener?.('mouseover', () => {
    if (flyout() && allProgramsToggle?.getAttribute('aria-expanded') === 'true') showAllPrograms(false);
  });
  menuDismiss?.addEventListener('click', () => showMenu(false));
  document.getElementById('xp-clippy-launch')?.addEventListener('click', () => {
    showMenu(false);
    document.dispatchEvent(new CustomEvent('xp:show-clippy'));
  });

  // The prank: after every boot the button says "start", like a normal XP
  // taskbar. The first click lets one rip and only then does it say "fart".
  let pranked = false;
  function updateStartLabel() {
    const enabled = fartToggle?.getAttribute('aria-checked') !== 'false';
    if (!enabled) fartAudio?.pause();
    const farty = enabled && pranked;
    if (startLabel) startLabel.textContent = farty ? 'fart' : 'start';
    menu.setAttribute('aria-label', farty ? 'Fart menu' : 'Start menu');
    return enabled;
  }
  document.addEventListener('xp:fart-mode', updateStartLabel);
  start.addEventListener('click', () => {
    const opening = menu.hidden;
    if (opening && fartToggle?.getAttribute('aria-checked') !== 'false') {
      playFart();
      pranked = true;
    }
    updateStartLabel();
    showMenu(opening);
  });
  const folderButtons = Array.from(menu.querySelectorAll('[data-folder-toggle]'));
  folderButtons.forEach(button => {
    button.addEventListener('mouseenter', () => {
      if (!flyout() || button.getAttribute('aria-expanded') === 'true') return;
      folderButtons.forEach(folder => {
        folder.setAttribute('aria-expanded', String(folder === button));
        const contents = document.getElementById(folder.getAttribute('aria-controls'));
        if (contents) contents.hidden = folder !== button;
      });
    });
    button.addEventListener('click', () => {
      if (flyout() && button.getAttribute('aria-expanded') === 'true') return;
      const opening = button.getAttribute('aria-expanded') !== 'true';
      // Only one folder is expanded at once so the Start menu stays compact
      // on phones and doesn't make the visitor hunt through a long list.
      folderButtons.forEach(folder => {
        folder.setAttribute('aria-expanded', 'false');
        const contents = document.getElementById(folder.getAttribute('aria-controls'));
        if (contents) contents.hidden = true;
      });
      if (opening) {
        button.setAttribute('aria-expanded', 'true');
        const contents = document.getElementById(button.getAttribute('aria-controls'));
        if (contents) contents.hidden = false;
      }
    });
  });
  menu.querySelectorAll('[data-open-window]').forEach(button => {
    button.addEventListener('click', () => {
      showMenu(false);
      document.dispatchEvent(new CustomEvent('xp:open-window', {
        detail: { window: button.dataset.openWindow }
      }));
      if (button.dataset.openWindow === 'contact') loadContactOnDemand();
    });
  });
  // Import games only after the window manager actually opens them. Casino
  // games must pass their acknowledgment gate before any game code is loaded.
  document.addEventListener('xp:window-opened', event => {
    const app = event.detail?.window;
    if (onDemandApps[app] && !loadedApps.has(app)) {
      loadedApps.add(app);
      import(onDemandApps[app]).catch(error => {
        loadedApps.delete(app);
        console.error(`${app} could not start:`, error);
      });
    }
  });
  menu.querySelectorAll('a.xp-external-link').forEach(link => {
    link.addEventListener('click', () => showMenu(false));
  });
  // Start audio on the actual button click, which grants playback on iOS too.
  // The fixed overlay fills the viewport if a browser doesn't support the
  // Fullscreen API for arbitrary elements (notably some Safari versions).
  const hackVideoUrl = new URL('../assets/hack-the-planet.mp4?v=20261030', document.currentScript.src).href;
  let hackOpen = false;
  let enteredFullscreen = false;
  let resumeHackAfterKali = false;
  function closeHackVideo() {
    if (!hackOpen || !hackOverlay || !hackVideo) return;
    hackOpen = false;
    resumeHackAfterKali = false;
    hackVideo.pause();
    hackVideo.removeAttribute('src');
    hackVideo.load();
    hackVideo.controls = false;
    hackOverlay.hidden = true;
    if (document.fullscreenElement === hackOverlay) document.exitFullscreen?.().catch(() => {});
    enteredFullscreen = false;
    document.dispatchEvent(new CustomEvent('xp:hack-playback-stop'));
  }
  hackButton?.addEventListener('click', () => {
    showMenu(false);
    if (!hackOverlay || !hackVideo) return;
    closeHackVideo();
    hackOverlay.hidden = false;
    hackOpen = true;
    hackVideo.src = hackVideoUrl;
    hackVideo.muted = false;
    hackVideo.volume = 1;
    document.dispatchEvent(new CustomEvent('xp:hack-playback-start'));
    // Do not await either promise: both must be initiated within the gesture.
    if (kaliSoundActive) resumeHackAfterKali = true;
    const playback = kaliSoundActive ? null : hackVideo.play();
    playback?.catch(error => {
      console.warn('Hack the Planet autoplay needs a tap:', error);
      if (hackOpen) hackVideo.controls = true;
    });
    if (typeof hackOverlay.requestFullscreen === 'function') {
      const request = hackOverlay.requestFullscreen();
      request?.then(() => {
        enteredFullscreen = true;
      }).catch(() => {});
    } else if (typeof hackVideo.webkitEnterFullscreen === 'function') {
      // iPhone Safari can fullscreen the video even when it cannot fullscreen
      // the surrounding overlay. The overlay remains a fullscreen fallback.
      try { hackVideo.webkitEnterFullscreen(); } catch { /* Use viewport overlay. */ }
    }
  });
  hackVideo?.addEventListener('ended', closeHackVideo);
  hackVideo?.addEventListener('error', closeHackVideo);
  hackVideo?.addEventListener('webkitendfullscreen', closeHackVideo);
  hackClose?.addEventListener('click', closeHackVideo);
  hackOverlay?.addEventListener('click', event => {
    if (event.target === hackOverlay) closeHackVideo();
  });
  document.addEventListener('fullscreenchange', () => {
    if (hackOpen && enteredFullscreen && document.fullscreenElement !== hackOverlay) closeHackVideo();
  });
  document.addEventListener('xp:kali-playback-start', () => {
    kaliSoundActive = true;
    fartAudio?.pause();
    if (hackOpen && !hackVideo.paused) resumeHackAfterKali = true;
    hackVideo?.pause();
  });
  document.addEventListener('xp:kali-playback-stop', () => {
    kaliSoundActive = false;
    if (hackOpen && resumeHackAfterKali) hackVideo.play().catch(() => {});
    resumeHackAfterKali = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && hackOpen) closeHackVideo();
  });
  document.addEventListener('pointerdown', event => {
    if (!menu.hidden && !menu.contains(event.target) && !start.contains(event.target)) showMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) {
      showMenu(false);
      start.focus();
    }
  });

  // CyberChef downloads nothing until someone explicitly opens its window.
  chefFrame?.addEventListener('load', () => {
    if (chefLoading && chefFrame.getAttribute('src')) chefLoading.hidden = true;
  });
  skyFrame?.addEventListener('load', () => {
    if (skyLoading && skyFrame.getAttribute('src')) skyLoading.hidden = true;
  });
  document.addEventListener('xp:closed', event => {
    if (event.detail?.window === 'cyberchef' && chefLoading) chefLoading.hidden = false;
    if (event.detail?.window === 'stellarium' && skyLoading) skyLoading.hidden = false;
  });
})();
