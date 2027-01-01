// The 2010 iPod touch that lives in the desktop's iOS folder. It sits right on
// the desktop (drag its metal edge to move it); Sleep/Wake turns it off and puts
// it away. Everything is local and pretend: no network, no real files, no shell.
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const floating = $('jpod-floating');
  const device = $('jpod');
  const screen = $('jpod-screen');
  const home = $('jpod-home');
  const pagesEl = $('jpod-pages');
  const dotsEl = $('jpod-page-dots');
  const dockEl = $('jpod-dock');
  const folderEl = $('jpod-folder');
  const view = $('jpod-app-view');
  const homeButton = $('jpod-home-button');
  const sleepButton = $('jpod-sleep');
  const knob = $('jpod-slider-knob');
  const slider = $('jpod-slider');
  const respring = $('jpod-respring');
  const dim = $('jpod-dim');
  const alertLayer = $('jpod-alert-layer');
  if (!floating || !device || !screen || !pagesEl || !dockEl || !view || !homeButton || !knob || !slider) return;

  const storage = {
    get(key, fallback) { try { const v = window.localStorage.getItem(`jordanhardee-jpod-${key}`); return v === null ? fallback : v; } catch { return fallback; } },
    set(key, value) { try { window.localStorage.setItem(`jordanhardee-jpod-${key}`, value); } catch { /* private mode */ } },
  };
  const shots = [
    ["assets/jpod/camera-roll/IMG_0556.PNG", "IMG_0556.PNG"],
    ["assets/jpod/camera-roll/IMG_9399.jpg", "IMG_9399.jpg — 2000-07-06"],
    ["assets/jpod/camera-roll/IMG_0485.JPG", "IMG_0485.JPG — 2004-03-24"],
    ["assets/jpod/camera-roll/IMG_0301.jpg", "IMG_0301.jpg — 2008-07-09"],
    ["assets/jpod/camera-roll/IMG_0001.PNG", "IMG_0001.PNG — 2010-07-02"],
    ["assets/jpod/camera-roll/IMG_0004.PNG", "IMG_0004.PNG — 2010-07-02"],
    ["assets/jpod/camera-roll/IMG_0039.PNG", "IMG_0039.PNG — 2010-07-06"],
    ["assets/jpod/camera-roll/IMG_0066.PNG", "IMG_0066.PNG — 2010-07-18"],
    ["assets/jpod/camera-roll/IMG_0067.PNG", "IMG_0067.PNG — 2010-07-18"],
    ["assets/jpod/camera-roll/IMG_0069.PNG", "IMG_0069.PNG — 2010-07-18"],
    ["assets/jpod/camera-roll/IMG_0072.PNG", "IMG_0072.PNG — 2010-07-18"],
    ["assets/jpod/camera-roll/IMG_0075.PNG", "IMG_0075.PNG — 2010-07-20"],
    ["assets/jpod/camera-roll/IMG_0081.PNG", "IMG_0081.PNG — 2010-07-22"],
    ["assets/jpod/camera-roll/IMG_0082.JPG", "IMG_0082.JPG — 2010-07-23"],
    ["assets/jpod/camera-roll/IMG_0134.PNG", "IMG_0134.PNG — 2010-08-04"],
    ["assets/jpod/camera-roll/IMG_0153.PNG", "IMG_0153.PNG — 2010-08-11"],
    ["assets/jpod/camera-roll/IMG_0166.PNG", "IMG_0166.PNG — 2010-08-15"],
    ["assets/jpod/camera-roll/IMG_0216.PNG", "IMG_0216.PNG — 2010-08-20"],
    ["assets/jpod/camera-roll/IMG_0229.PNG", "IMG_0229.PNG — 2010-08-31"],
    ["assets/jpod/camera-roll/IMG_0252.GIF", "IMG_0252.GIF — 2010-09-19"],
    ["assets/jpod/camera-roll/IMG_0257.PNG", "IMG_0257.PNG — 2010-09-19"],
    ["assets/jpod/camera-roll/IMG_0314.JPG", "IMG_0314.JPG — 2010-09-26"],
    ["assets/jpod/camera-roll/IMG_0361.JPG", "IMG_0361.JPG — 2010-10-10"],
    ["assets/jpod/camera-roll/IMG_0374.GIF", "IMG_0374.GIF — 2010-10-10"],
    ["assets/jpod/camera-roll/IMG_0375.GIF", "IMG_0375.GIF — 2010-10-10"],
    ["assets/jpod/camera-roll/IMG_0444.PNG", "IMG_0444.PNG — 2010-11-20"],
    ["assets/jpod/camera-roll/IMG_0448.JPG", "IMG_0448.JPG — 2010-12-05"],
    ["assets/jpod/camera-roll/IMG_0473.JPG", "IMG_0473.JPG — 2010-12-12"],
    ["assets/jpod/camera-roll/IMG_0496.PNG", "IMG_0496.PNG — 2010-12-19"],
    ["assets/jpod/camera-roll/IMG_0534.JPG", "IMG_0534.JPG — 2010-12-23"],
    ["assets/jpod/camera-roll/IMG_0539.PNG", "IMG_0539.PNG — 2010-12-23"],
    ["assets/jpod/camera-roll/IMG_0564.PNG", "IMG_0564.PNG — 2011-10-07"],
    ["assets/jpod/camera-roll/SAM_0052.JPG", "SAM_0052.JPG — 2012-06-30"],
    ["assets/jpod/camera-roll/IMG_6753.JPG", "IMG_6753.JPG — 2012-07-06"],
    ["assets/jpod/camera-roll/IMG_6755.JPG", "IMG_6755.JPG — 2012-07-07"],
    ["assets/jpod/camera-roll/IMG_0101.png", "IMG_0101.png — 2012-11-25"],
    ["assets/jpod/camera-roll/IMG_0103.png", "IMG_0103.png — 2012-11-25"],
    ["assets/jpod/camera-roll/IMG_0642.JPG", "IMG_0642.JPG — 2019-11-02"],
    ["assets/jpod/camera-roll/IMG_5847.JPG", "IMG_5847.JPG — 2022-03-21"],
    ["assets/jpod/camera-roll/IMG_0629.JPG", "IMG_0629.JPG — 2024-10-27"],
    ["assets/jpod/camera-roll/IMG_0628.JPG", "IMG_0628.JPG — 2024-10-27"],
  ];
  const wallpaperChoices = ['futurama', 'galaxy', 'black', 'floppa', 'aurora', 'felt'];
  const settings = {
    airplane: storage.get('airplane', 'off') === 'on',
    sounds: storage.get('sounds', 'on') === 'on',
    bluetooth: storage.get('bluetooth', storage.get('wifi', 'on')) === 'on',
    wifi: storage.get('wifi', 'on') === 'on',
    brightness: Number(storage.get('brightness', '1')) || 1,
    // A new key, so everyone lands on the Futurama wallpaper once.
    wallpaper: storage.get('wallpaper-2010', 'futurama'),
    theme: storage.get('theme', 'stock') === 'theme' ? 'theme' : 'stock',
  };

  // The iPod thinks it is Friday, September 10, 2010. The time of day stays real.
  function ipodNow() {
    const now = new Date();
    now.setFullYear(2010, 8, 10);
    return now;
  }

  // ---------- The apps on Jordan's iPod (icons cropped from his own screenshots) ----------
  const IPOD = 'assets/jpod/ipod/';
  const JB = 'assets/nostalgia/ios/';
  const PBJT = 'assets/jpod/peanut-butter-jelly-time/';
  const both = file => ({ stock: `${IPOD}stock-${file}.png`, theme: `${IPOD}theme-${file}.png` });
  const jb = file => ({ stock: `${JB}${file}.png`, theme: `${JB}${file}.png` });
  const game = file => ({ stock: `${IPOD}game-${file}.png`, theme: `${IPOD}game-${file}.png` });
  const APPS = {
    mail: { label: 'Mail', icon: both('mail'), xp: 'contact' },
    calendar: { label: 'Calendar', icon: both('calendar'), app: 'calendar', calendar: true },
    photos: { label: 'Photos', icon: both('photos'), app: 'photos' },
    contacts: { label: 'Contacts', icon: both('contacts'), app: 'contacts' },
    youtube: { label: 'YouTube', icon: both('youtube') },
    stocks: { label: 'Stocks', icon: both('stocks') },
    maps: { label: 'Maps', icon: both('maps') },
    weather: { label: 'Weather', icon: both('weather') },
    notes: { label: 'Notes', icon: both('notes'), app: 'notes' },
    utilities: { label: 'Utilities', icon: { stock: `${IPOD}stock-utilities.png`, theme: `${IPOD}stock-utilities.png` }, folder: ['clock', 'calculator'] },
    settings: { label: 'Settings', icon: both('settings'), app: 'settings' },
    itunes: { label: 'iTunes', icon: both('itunes') },
    music: { label: 'Music', icon: both('music'), xp: 'media-player' },
    videos: { label: 'Videos', icon: both('videos'), app: 'videos' },
    safari: { label: 'Safari', icon: both('safari'), xp: 'internet-explorer' },
    clock: { label: 'Clock', icon: { stock: `${IPOD}theme-clock.png`, theme: `${IPOD}theme-clock.png` }, app: 'clock' },
    calculator: { label: 'Calculator', icon: { stock: `${IPOD}theme-calculator.png`, theme: `${IPOD}theme-calculator.png` }, app: 'calculator' },
    appstore: { label: 'App Store', icon: both('appstore'), app: 'appstore' },
    cydia: { label: 'Cydia', icon: { stock: `${JB}cydia.png`, theme: `${IPOD}theme-cydia.png` }, badge: { stock: 2, theme: 2 }, app: 'cydia' },
    rock: { label: 'Rock', icon: { stock: `${JB}rock.png`, theme: `${IPOD}theme-rock.png` } },
    icy: { label: 'Icy', icon: { stock: `${JB}icy.png`, theme: `${IPOD}theme-icy.png` } },
    winterboard: { label: 'WinterBoard', icon: jb('winterboard'), app: 'winterboard' },
    installer: { label: 'Installer', icon: jb('installer') },
    redsn0w: { label: 'redsn0w', icon: jb('redsn0w-icon') },
    installous: { label: 'Installous', icon: jb('installous'), badge: { stock: 9, theme: 9 } },
    ifile: { label: 'iFile', icon: jb('ifile'), app: 'ifile' },
    terminal: { label: 'MobileTerminal', icon: jb('mobileterminal'), app: 'terminal' },
    openssh: { label: 'OpenSSH', icon: jb('openssh'), xp: 'kali-terminal' },
    snes4iphone: { label: 'snes4iphone', icon: jb('snes4iphone') },
    checkra1n: { label: 'checkra1n', icon: jb('checkra1n') },
    gpsphone: { label: 'gpSPhone', icon: game('gpsphone') },
    ibug: { label: 'iBug', icon: game('ibug'), deletable: true },
    maxinjury: { label: 'MaxInjury', icon: game('maxinjury'), deletable: true },
    fs5hockey: { label: 'FS5 Hockey', icon: game('fs5hockey'), deletable: true },
    zippo: { label: 'Zippo Lighter', icon: game('zippo'), deletable: true },
    '21pro': { label: '21 Pro', icon: game('21pro'), xp: 'blackjack', deletable: true },
    gameloft: { label: 'Gameloft', icon: game('gameloft') },
    isoda: { label: 'iSoda', icon: game('isoda'), deletable: true },
    imilk: { label: 'iMilk', icon: game('imilk'), deletable: true },
    fragger: { label: 'Fragger', icon: game('fragger'), deletable: true },
    imunchies: { label: 'iMunchies', icon: game('imunchies'), deletable: true },
    insults: { label: 'Insults', icon: game('insults'), deletable: true },
    bankrun: { label: 'Bank Run', icon: game('bankrun'), deletable: true },
    'peanut-butter-jelly-time': {
      label: 'Peanut Butter Jelly Time',
      icon: { stock: `${PBJT}icon.png?v=2`, theme: `${PBJT}icon.png?v=2` },
      app: 'peanut-butter-jelly-time',
    },
    iteleport: { label: 'iTeleport', icon: game('iteleport'), deletable: true },
    parkour: { label: 'Parkour Pro', icon: game('parkour'), deletable: true },
    pockettanks: { label: 'Pocket Tanks', icon: game('pockettanks'), deletable: true },
    freemouse: { label: 'Free Mouse', icon: game('freemouse'), deletable: true },
    onn: { label: 'ONN', icon: game('onn'), deletable: true },
    buzzer: { label: 'Buzzer', icon: game('buzzer'), deletable: true },
    labyrinth: { label: 'Labyrinth', icon: game('labyrinth'), deletable: true },
    redegeneration: { label: 'Resident Evil DE', icon: game('redegeneration'), deletable: true },
    re4: { label: 'ResidentEvil4', icon: game('re4'), deletable: true },
    iemoji: { label: 'iEmoji', icon: game('iemoji'), deletable: true },
    pocketgod: { label: 'Pocket God', icon: game('pocketgod'), deletable: true },
    papijump: { label: 'PapiJump', icon: game('papijump'), deletable: true },
    crazytanks: { label: 'CrazyTanks', icon: game('crazytanks'), deletable: true },
    funnypro: { label: 'Funny Pro', icon: game('funnypro'), deletable: true },
    netflix: { label: 'Netflix', icon: game('netflix'), deletable: true },
    pgcomics: { label: 'PG Comics', icon: game('pgcomics'), deletable: true },
    uno: { label: 'UNO', icon: game('uno'), deletable: true },
    spavatar: { label: 'SP Avatar', icon: game('spavatar'), deletable: true },
    icover: { label: 'iCover', icon: game('icover'), deletable: true },
    crazymouth: { label: 'Crazy Mouth', icon: game('crazymouth'), deletable: true },
    liquid: { label: 'Liquid', icon: game('liquid'), deletable: true },
    mim: { label: 'MIM', icon: game('mim'), deletable: true },
    visiontest: { label: 'Vision Test', icon: game('visiontest'), deletable: true },
    moviequizzle: { label: 'Movie Quizzle', icon: game('moviequizzle'), deletable: true },
    holybible: { label: 'Holy Bible', icon: game('holybible'), xp: 'biblio', deletable: true },
  };
  const JAILBREAK_PAGE = ['winterboard', 'installer', 'redsn0w', 'ifile', 'terminal', 'openssh', 'snes4iphone', 'checkra1n'];
  const GAMES_PAGE = ['gpsphone', 'ibug', 'maxinjury', 'fs5hockey', 'zippo', '21pro', 'gameloft', 'isoda', 'imilk', 'fragger', 'imunchies', 'insults', 'bankrun'];
  const EXTRA_PAGES = [
    ['iteleport', 'installous', 'parkour', 'pockettanks', 'freemouse', 'onn', 'buzzer', 'labyrinth', 'redegeneration', 're4', 'iemoji', 'pocketgod', 'papijump', 'crazytanks', 'funnypro'],
    ['netflix', 'pgcomics', 'uno', 'spavatar', 'icover', 'crazymouth', 'liquid', 'mim', 'visiontest', 'moviequizzle', 'holybible'],
  ];
  // One layout, from his first screenshot. WinterBoard only changes the look
  // (icons, dock, status bar), never where the icons sit. Cydia takes the App
  // Store's place in the dock, so the App Store sits on the first page.
  const LAYOUT = {
    pages: [
      ['mail', 'calendar', 'photos', 'contacts', 'youtube', 'stocks', 'maps', 'weather', 'notes', 'utilities', 'settings', 'itunes', 'appstore', 'peanut-butter-jelly-time'],
      ['rock', 'icy', ...JAILBREAK_PAGE],
      GAMES_PAGE,
      ...EXTRA_PAGES,
    ],
    dock: ['music', 'videos', 'safari', 'cydia'],
  };
  const LAYOUTS = { stock: LAYOUT, theme: LAYOUT };

  const deleted = new Set();
  let page = 1;
  let pageCount = 1;
  let currentApp = null;
  let appCleanup = null;
  let pendingTheme = null;

  // ---------- Drawing the home screen ----------
  function iconFor(id) {
    const spec = APPS[id];
    return spec.icon[settings.theme] || spec.icon.stock;
  }

  function appButton(id) {
    const spec = APPS[id];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'jpod-app';
    button.dataset.id = id;
    if (!spec.app && !spec.xp && !spec.folder) button.title = 'Not every icon opens';
    const icon = document.createElement('span');
    icon.className = 'jpod-icon';
    const img = document.createElement('img');
    img.src = iconFor(id);
    img.alt = '';
    img.draggable = false;
    icon.append(img);
    if (spec.calendar) {
      const now = ipodNow();
      if (settings.theme === 'stock') {
        const weekday = document.createElement('span');
        weekday.className = 'jpod-cal-weekday';
        weekday.textContent = now.toLocaleDateString('en-US', { weekday: 'long' });
        icon.append(weekday);
      }
      const day = document.createElement('span');
      day.className = 'jpod-cal-day';
      day.textContent = String(now.getDate());
      icon.append(day);
    }
    const badge = spec.badge?.[settings.theme];
    if (badge) {
      const b = document.createElement('span');
      b.className = 'jpod-badge';
      b.textContent = String(badge);
      icon.append(b);
    }
    if (spec.deletable) {
      const x = document.createElement('span');
      x.className = 'jpod-delete';
      x.setAttribute('role', 'button');
      x.setAttribute('aria-label', `Delete ${spec.label}`);
      x.textContent = '×';
      icon.append(x);
    }
    const label = document.createElement('span');
    label.className = 'jpod-label';
    label.textContent = spec.label;
    button.append(icon, label);
    return button;
  }

  function render() {
    device.dataset.theme = settings.theme;
    const layout = LAYOUTS[settings.theme];
    const spotlight = buildSpotlight();
    const iconPages = layout.pages.map((ids, index) => {
      const pageEl = document.createElement('div');
      pageEl.className = 'jpod-page';
      pageEl.setAttribute('aria-label', `Page ${index + 1}`);
      ids.filter(id => !deleted.has(id)).forEach(id => pageEl.append(appButton(id)));
      return pageEl;
    });
    pagesEl.replaceChildren(spotlight, ...iconPages);
    pageCount = iconPages.length + 1;
    dockEl.replaceChildren(...layout.dock.map(appButton));
    dotsEl.replaceChildren(...Array.from({ length: pageCount }, (_, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = i === 0 ? 'is-search' : '';
      dot.setAttribute('aria-label', i === 0 ? 'Search' : `Page ${i}`);
      dot.addEventListener('click', () => goToPage(i));
      return dot;
    }));
    goToPage(Math.min(page, pageCount - 1));
  }

  function buildSpotlight() {
    const wrap = document.createElement('div');
    wrap.className = 'jpod-spotlight';
    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = 'Search iPod';
    input.setAttribute('aria-label', 'Search apps');
    const list = document.createElement('ul');
    list.className = 'jpod-spotlight-results';
    const hint = document.createElement('p');
    hint.className = 'jpod-spotlight-hint';
    hint.textContent = 'Type an app name';
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      list.replaceChildren();
      hint.hidden = Boolean(q);
      if (!q) return;
      Object.entries(APPS)
        .filter(([id, spec]) => !deleted.has(id) && spec.label.toLowerCase().includes(q))
        .slice(0, 8)
        .forEach(([id, spec]) => {
          const item = document.createElement('li');
          const button = document.createElement('button');
          button.type = 'button';
          const img = document.createElement('img');
          img.src = iconFor(id);
          img.alt = '';
          button.append(img, spec.label);
          button.addEventListener('click', () => launch(id, null));
          item.append(button);
          list.append(item);
        });
      if (!list.children.length) { hint.hidden = false; hint.textContent = 'No Results'; }
    });
    wrap.append(input, list, hint);
    return wrap;
  }

  function goToPage(index) {
    page = Math.max(0, Math.min(pageCount - 1, index));
    pagesEl.style.transform = `translateX(${-page * 320}px)`;
    [...dotsEl.children].forEach((dot, i) => {
      dot.classList.toggle('is-current', i === page);
      dot.setAttribute('aria-selected', String(i === page));
    });
  }

  // ---------- On the desktop: open, put away, drag around ----------
  const taskbar = () => document.querySelector('.xp-taskbar')?.getBoundingClientRect().height || 38;
  let pos = null;
  try { pos = JSON.parse(storage.get('position', 'null')); } catch { pos = null; }

  // Upright the iPod is 402 × 716; on its side (playing a video) it is 716 × 402.
  let landscape = false;
  const size = () => (landscape ? [716, 402] : [402, 716]);
  function scale() {
    const [w, h] = size();
    return Math.max(.4, Math.min(1, (window.innerHeight - taskbar() - 16) / h, (window.innerWidth - 12) / w));
  }
  function place() {
    const s = scale();
    floating.style.setProperty('--jpod-scale', String(s));
    const w = size()[0] * s;
    const h = size()[1] * s;
    const maxX = Math.max(0, window.innerWidth - w);
    const maxY = Math.max(0, window.innerHeight - taskbar() - h);
    const x = pos && Number.isFinite(pos.x) ? pos.x : (window.innerWidth - w) / 2;
    const y = pos && Number.isFinite(pos.y) ? pos.y : (window.innerHeight - taskbar() - h) / 2;
    floating.style.left = `${Math.round(Math.min(maxX, Math.max(0, x)))}px`;
    floating.style.top = `${Math.round(Math.min(maxY, Math.max(0, y)))}px`;
  }
  window.addEventListener('resize', () => { if (!floating.hidden) place(); });

  // Turn the iPod 90° onto its side (home button on the right) or back upright.
  // It pivots about its own centre: the box and the device move in step.
  let rotateTimer = 0;
  function setLandscape(on, animate = true) {
    if (landscape === on) return;
    const before = floating.hidden ? null : floating.getBoundingClientRect();
    window.clearTimeout(rotateTimer);
    // Arm the transition first and let the browser see it, then turn.
    floating.classList.toggle('is-rotating', Boolean(animate && before));
    if (animate && before) void getComputedStyle(device).transform;
    landscape = on;
    floating.classList.toggle('is-landscape', on);
    if (before && before.width) {
      const s = scale();
      const [w, h] = size();
      pos = { x: before.left + before.width / 2 - (w * s) / 2, y: before.top + before.height / 2 - (h * s) / 2 };
    }
    if (animate && before) rotateTimer = window.setTimeout(() => floating.classList.remove('is-rotating'), 700);
    if (!floating.hidden) place();
  }

  let closeTimer = 0;
  function open() {
    window.clearTimeout(closeTimer);
    floating.classList.remove('is-closing');
    if (!floating.hidden) { raise(); return; }
    floating.hidden = false;
    place();
    raise();
    floating.classList.add('is-opening');
    window.setTimeout(() => floating.classList.remove('is-opening'), 360);
    setState('locked');
    knob.focus({ preventScroll: true });
  }
  function putAway() {
    if (floating.hidden) return;
    closeApp(true);
    closeFolder();
    stopWiggle();
    hideAlert();
    setState('asleep');
    closeTimer = window.setTimeout(() => {
      floating.classList.add('is-closing');
      closeTimer = window.setTimeout(() => {
        floating.hidden = true;
        floating.classList.remove('is-closing');
      }, 340);
    }, 220);
  }
  function raise() { floating.style.zIndex = '9000'; }

  document.addEventListener('xp:open-window', event => { if (event.detail?.window === 'ios-device') open(); });
  document.addEventListener('xp:close-window', event => { if (event.detail?.window === 'ios-device') putAway(); });
  document.getElementById('vlc-shortcut')?.addEventListener('click', () => document.dispatchEvent(new CustomEvent('jpod:play-video')));
  // The desktop's VLC icon: take the iPod out, skip the lock screen and play the video on its side.
  document.addEventListener('jpod:play-video', () => {
    open();
    if (currentApp === 'videos') return;
    closeFolder();
    stopWiggle();
    hideAlert();
    if (device.dataset.state !== 'home' && device.dataset.state !== 'app') setState('home');
    openApp('videos', null);
  });
  // Desktop windows that come forward go in front of the iPod, like papers on a
  // desk: the iPod steps back to just behind that window, never behind the
  // desktop itself (the site title is on layer 50).
  document.addEventListener('xp:bring-to-front', event => {
    const win = document.querySelector(`[data-window="${event.detail?.window}"]`);
    const layer = parseInt(win && getComputedStyle(win).zIndex, 10) || 61;
    floating.style.zIndex = String(Math.max(52, layer - 1));
  });
  floating.addEventListener('pointerdown', raise, true);
  // A swipe can end well outside the device. Suppress the browser's native
  // selection gesture from the first press, while keeping text fields usable.
  floating.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.target.closest('input,textarea,[contenteditable]')) return;
    event.preventDefault();
    document.documentElement.classList.add('ipod-swiping');
  }, true);
  floating.addEventListener('dragstart', event => event.preventDefault());
  function releaseSelection(event) {
    if (event.isPrimary !== false) document.documentElement.classList.remove('ipod-swiping');
  }
  for (const type of ['pointerup','pointercancel','blur']) window.addEventListener(type, releaseSelection, true);

  let move = null;
  device.addEventListener('pointerdown', event => {
    if (event.button > 0 || event.target.closest('.jpod-screen, button')) return;
    event.preventDefault();
    const rect = floating.getBoundingClientRect();
    move = { id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
    device.classList.add('is-moving');
    try { device.setPointerCapture(event.pointerId); } catch { /* window listeners also work */ }
  });
  device.addEventListener('pointermove', event => {
    if (!move || event.pointerId !== move.id) return;
    pos = { x: event.clientX - move.dx, y: event.clientY - move.dy };
    place();
  });
  function endMove(event) {
    if (!move || event.pointerId !== move.id) return;
    move = null;
    device.classList.remove('is-moving');
    const rect = floating.getBoundingClientRect();
    pos = { x: rect.left, y: rect.top };
    if (!landscape) storage.set('position', JSON.stringify(pos));
  }
  device.addEventListener('pointerup', endMove);
  device.addEventListener('pointercancel', endMove);

  // ---------- Status bar, clock and battery ----------
  function tick() {
    const now = ipodNow();
    const lockTime = $('jpod-lock-time');
    const lockDate = $('jpod-lock-date');
    if (lockTime) lockTime.textContent = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/, '');
    if (lockDate) lockDate.textContent = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    device.querySelectorAll('.jpod-cal-day').forEach(n => { n.textContent = String(now.getDate()); });
    device.querySelectorAll('.jpod-cal-weekday').forEach(n => { n.textContent = now.toLocaleDateString('en-US', { weekday: 'long' }); });
  }
  tick();
  window.setInterval(tick, 15000);

  function showBattery(level) {
    const pct = Math.max(1, Math.min(100, Math.round(level * 100)));
    const label = $('jpod-battery-pct');
    if (label) label.textContent = `${pct}%`;
    device.style.setProperty('--jpod-battery', String(pct / 100));
  }
  showBattery(.72); // what it said in 2010
  navigator.getBattery?.().then(battery => {
    showBattery(battery.level);
    battery.addEventListener?.('levelchange', () => showBattery(battery.level));
  }).catch(() => {});

  // Original SpringBoard lock.caf and unlock.caf, converted to PCM WAV.
  // https://ios6.tamasina.com/Sounds_Unconverted/UISounds/
  const sounds = { lock: new Audio('assets/jpod/lock.wav'), unlock: new Audio('assets/jpod/unlock.wav') };
  function playSound(name) {
    if (!settings.sounds) return;
    const clip = sounds[name];
    clip.currentTime = 0;
    clip.play().catch(() => {});
  }

  const statusBar = device.querySelector('.jpod-statusbar');
  const panel = $('sbsettings');
  function showPanel(open) {
    panel.hidden = !open;
    statusBar.setAttribute('aria-expanded', String(open));
  }
  statusBar.addEventListener('click', () => showPanel(panel.hidden));
  panel.addEventListener('click', event => {
    if (event.target === panel || event.target.closest('header button')) showPanel(false);
  });
  device.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      showPanel(false);
      statusBar.focus();
      event.stopPropagation();
    }
  }, true);
  $('sb-power').addEventListener('click', () => sleepButton.click());
  $('sb-respring').addEventListener('click', () => {
    showPanel(false);
    doRespring();
  });
  function toggleSetting(key) {
    settings[key] = !settings[key];
    if (settings.airplane && key === 'airplane') settings.bluetooth = settings.wifi = false;
    if (key === 'wifi' || key === 'bluetooth') settings.airplane = false;
    for (const name of ['airplane', 'wifi', 'bluetooth', 'sounds']) {
      storage.set(name, settings[name] ? 'on' : 'off');
    }
    applySettings();
  }
  function changeBrightness(event) {
    settings.brightness = Number(event.target.value);
    storage.set('brightness', event.target.value);
    applySettings();
  }
  panel.querySelectorAll('[data-setting]').forEach(button => {
    button.addEventListener('click', () => toggleSetting(button.dataset.setting));
  });
  panel.querySelector('input').addEventListener('input', changeBrightness);

  function applySettings() {
    screen.querySelectorAll('[data-setting]').forEach(button => {
      button.setAttribute(button.matches('.jpod-switch') ? 'aria-checked' : 'aria-pressed', String(settings[button.dataset.setting]));
    });
    screen.querySelectorAll('#sbsettings input, .jpod-settings input[type="range"]').forEach(input => {
      input.value = settings.brightness;
    });
    screen.classList.toggle('is-airplane', settings.airplane);
    screen.classList.toggle('is-bt-off', !settings.bluetooth);
    screen.dataset.wallpaper = wallpaperChoices.includes(settings.wallpaper) ? settings.wallpaper : 'futurama';
    dim?.style.setProperty('--jpod-dim', String(Math.min(.75, Math.max(0, 1 - settings.brightness))));
  }
  applySettings();

  function setState(state) {
    showPanel(false);
    device.dataset.state = state;
    if (state === 'locked') resetKnob(false);
  }


  // ---------- Drag scrolling inside apps ----------
  // Use one delegated gesture for every scrollable app list. Wait for a real
  // vertical movement before capturing the pointer, so a tap still opens a row.
  let scrollDrag = null;
  let suppressScrollClick = false;
  window.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return;
    suppressScrollClick = false;
    if (event.button !== 0 || !view.contains(event.target) ||
        event.target.closest('input, textarea, select, [contenteditable]')) return;
    const scroller = event.target.closest('.jpod-view-scroll, .jpod-laps, .jpod-term-output');
    if (!scroller || scroller.scrollHeight <= scroller.clientHeight) return;
    scrollDrag = {
      id: event.pointerId, scroller, x: event.clientX, y: event.clientY,
      top: scroller.scrollTop, scale: scaleNow(), moved: false,
    };
  }, true);
  window.addEventListener('pointermove', event => {
    const drag = scrollDrag;
    if (!drag || event.pointerId !== drag.id) return;
    const dx = (event.clientX - drag.x) / drag.scale;
    const dy = (event.clientY - drag.y) / drag.scale;
    if (!drag.moved) {
      if (Math.abs(dy) <= 6 || Math.abs(dy) < Math.abs(dx)) return;
      drag.moved = true;
      suppressScrollClick = true;
      drag.scroller.classList.add('is-drag-scrolling');
      try { drag.scroller.setPointerCapture(event.pointerId); } catch { /* window listeners also work */ }
    }
    event.preventDefault();
    event.stopPropagation();
    drag.scroller.scrollTop = drag.top - dy;
  }, { capture: true, passive: false });
  function endScrollDrag(event) {
    if (!scrollDrag || (event.type !== 'blur' && event.pointerId !== scrollDrag.id)) return;
    // Touch may transfer implicit capture from the original row to the scroller.
    if (event.type === 'lostpointercapture' && event.target !== scrollDrag.scroller) return;
    scrollDrag.scroller.classList.remove('is-drag-scrolling');
    scrollDrag = null;
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) {
    window.addEventListener(type, endScrollDrag, true);
  }
  window.addEventListener('click', event => {
    if (!suppressScrollClick || event.detail === 0) return;
    suppressScrollClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  // ---------- Slide to open ----------
  let slide = null;
  const maxSlide = () => slider.clientWidth - knob.offsetWidth - 6;
  const scaleNow = () => device.getBoundingClientRect().width / 402 || 1;
  function resetKnob(animate) {
    knob.classList.toggle('is-returning', animate);
    knob.style.transform = '';
    const text = slider.querySelector('.jpod-slider-text');
    if (text) text.style.opacity = '';
  }
  function unlock() {
    if (device.dataset.state !== 'locked') return;
    playSound('unlock');
    resetKnob(false);
    setState('home');
    goToPage(1);
    arrive();
  }
  function arrive() {
    device.classList.add('is-arriving');
    window.setTimeout(() => device.classList.remove('is-arriving'), 700);
  }
  knob.addEventListener('pointerdown', event => {
    if (device.dataset.state !== 'locked' || event.button > 0) return;
    event.preventDefault();
    slide = { id: event.pointerId, x: event.clientX, scale: scaleNow() };
    knob.classList.remove('is-returning');
    try { knob.setPointerCapture(event.pointerId); } catch { /* fine */ }
  });
  knob.addEventListener('pointermove', event => {
    if (!slide || event.pointerId !== slide.id) return;
    const offset = Math.min(maxSlide(), Math.max(0, (event.clientX - slide.x) / slide.scale));
    knob.style.transform = `translateX(${offset}px)`;
    const text = slider.querySelector('.jpod-slider-text');
    if (text) text.style.opacity = String(Math.max(0, 1 - offset / 120));
  });
  function endSlide(event) {
    if (!slide || event.pointerId !== slide.id) return;
    const offset = Math.max(0, (event.clientX - slide.x) / slide.scale);
    slide = null;
    if (offset >= maxSlide() - 4) unlock();
    else resetKnob(true);
  }
  knob.addEventListener('pointerup', endSlide);
  knob.addEventListener('pointercancel', endSlide);
  knob.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') { event.preventDefault(); unlock(); }
  });

  // ---------- Hardware buttons ----------
  homeButton.addEventListener('click', () => {
    if (!panel.hidden) { showPanel(false); return; }
    const state = device.dataset.state;
    if (state === 'asleep') { setState('locked'); return; }
    if (state === 'locked') return;
    if (!alertLayer.hidden) { hideAlert(); return; }
    if (device.classList.contains('is-wiggling')) { stopWiggle(); return; }
    if (!folderEl.hidden) { closeFolder(); return; }
    if (currentApp) { closeApp(); return; }
    // Home on page 1 goes to Spotlight, anywhere else back to page 1 (iOS 4).
    goToPage(page === 1 ? 0 : 1);
  });
  // Sleep/Wake: the screen goes dark and the iPod is put away.
  sleepButton?.addEventListener('click', () => playSound('lock'));
  sleepButton?.addEventListener('click', putAway);
  device.querySelector('.jpod-off')?.addEventListener('click', () => setState('locked'));

  // ---------- Swiping between pages ----------
  let swipe = null;
  let suppressTap = false;
  pagesEl.addEventListener('pointerdown', event => {
    if (device.dataset.state !== 'home' || event.button > 0 || event.target.closest('input')) return;
    event.target.setPointerCapture(event.pointerId);
    swipe = { id: event.pointerId, x: event.clientX, dx: 0, moved: false, scale: scaleNow() };
  });
  pagesEl.addEventListener('pointermove', event => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = (event.clientX - swipe.x) / swipe.scale;
    if (!swipe.moved && Math.abs(dx) > 8) {
      swipe.moved = true;
      pagesEl.classList.add('is-tracking');
      try { pagesEl.setPointerCapture(event.pointerId); } catch { /* fine */ }
      cancelHold();
    }
    if (!swipe.moved) return;
    swipe.dx = dx;
    const edge = (page === 0 && dx > 0) || (page === pageCount - 1 && dx < 0);
    pagesEl.style.transform = `translateX(${-page * 320 + (edge ? dx / 3 : dx)}px)`;
  });
  function endSwipe(event) {
    if (!swipe || event.pointerId !== swipe.id) return;
    const { moved, dx } = swipe;
    swipe = null;
    pagesEl.classList.remove('is-tracking');
    if (!moved) return;
    suppressTap = true;
    window.setTimeout(() => { suppressTap = false; }, 0);
    if (dx < -50) goToPage(page + 1);
    else if (dx > 50) goToPage(page - 1);
    else goToPage(page);
  }
  pagesEl.addEventListener('pointerup', endSwipe);
  pagesEl.addEventListener('pointercancel', endSwipe);
  screen.addEventListener('keydown', event => {
    if (device.dataset.state !== 'home' || currentApp || event.target.closest('input, textarea')) return;
    if (event.key === 'ArrowRight') goToPage(page + 1);
    if (event.key === 'ArrowLeft') goToPage(page - 1);
  });

  // ---------- Hold to wiggle; delete App Store games ----------
  let holdTimer = 0;
  function cancelHold() { window.clearTimeout(holdTimer); holdTimer = 0; }
  function stopWiggle() { cancelHold(); device.classList.remove('is-wiggling'); }
  home.addEventListener('pointerdown', event => {
    const app = event.target.closest('.jpod-app');
    if (!app || device.dataset.state !== 'home') return;
    app.classList.add('is-pressed');
    cancelHold();
    holdTimer = window.setTimeout(() => {
      holdTimer = 0;
      device.classList.add('is-wiggling');
      suppressTap = true;
      app.classList.remove('is-pressed');
    }, 650);
  });
  ['pointerup', 'pointercancel'].forEach(type => home.addEventListener(type, () => {
    cancelHold();
    home.querySelectorAll('.jpod-app.is-pressed').forEach(app => app.classList.remove('is-pressed'));
  }));
  home.addEventListener('pointerleave', () => {
    cancelHold();
    home.querySelectorAll('.jpod-app.is-pressed').forEach(app => app.classList.remove('is-pressed'));
  });
  home.addEventListener('contextmenu', event => event.preventDefault());

  home.addEventListener('click', event => {
    const x = event.target.closest('.jpod-delete');
    if (x && device.classList.contains('is-wiggling')) {
      event.stopPropagation();
      const id = x.closest('.jpod-app')?.dataset.id;
      const spec = APPS[id];
      if (!spec) return;
      showAlert(`Delete “${spec.label}”?`, 'Deleting this app will also delete all of its data.', [
        { label: 'Cancel' },
        { label: 'Delete', destructive: true, run: () => { deleted.add(id); render(); } },
      ]);
      return;
    }
    const app = event.target.closest('.jpod-app');
    if (!app) return;
    if (suppressTap || device.classList.contains('is-wiggling') || device.dataset.state !== 'home') {
      suppressTap = false;
      return;
    }
    launch(app.dataset.id, app);
  });

  // ---------- Launching ----------
  function launch(id, iconEl) {
    const spec = APPS[id];
    if (!spec) return;
    if (spec.folder) { openFolder(id, iconEl); return; }
    if (spec.app) { closeFolder(); openApp(spec.app, iconEl); return; }
    if (spec.xp) {
      // These hand off to real windows on the desktop behind the iPod.
      const startItem = document.querySelector(`.xp-start-menu [data-open-window="${spec.xp}"]`);
      if (startItem) startItem.click();
      else document.dispatchEvent(new CustomEvent('xp:open-window', { detail: { window: spec.xp } }));
      bounce(iconEl);
      return;
    }
    // Not every icon opens something. It just blinks.
    bounce(iconEl);
  }
  function bounce(app) {
    if (!app) return;
    app.classList.add('is-pressed');
    window.setTimeout(() => app.classList.remove('is-pressed'), 180);
  }

  // ---------- Folders ----------
  function openFolder(id, iconEl) {
    const spec = APPS[id];
    const homeRect = home.getBoundingClientRect();
    const s = homeRect.width / 320 || 1;
    const iconRect = (iconEl || home).getBoundingClientRect();
    const top = Math.min(330, (iconRect.bottom - homeRect.top) / s + 4);
    const tipX = (iconRect.left + iconRect.width / 2 - homeRect.left) / s;
    const shade = document.createElement('div');
    shade.className = 'jpod-folder-shade';
    shade.addEventListener('click', closeFolder);
    const panel = document.createElement('div');
    panel.className = 'jpod-folder-panel';
    panel.style.top = `${top}px`;
    const tip = document.createElement('span');
    tip.className = 'jpod-folder-tip';
    tip.style.left = `${tipX - 9}px`;
    const title = document.createElement('h4');
    title.textContent = spec.label;
    const grid = document.createElement('div');
    grid.className = 'jpod-page';
    spec.folder.forEach(child => grid.append(appButton(child)));
    grid.addEventListener('click', event => {
      const app = event.target.closest('.jpod-app');
      if (app) { event.stopPropagation(); launch(app.dataset.id, app); }
    });
    panel.append(tip, title, grid);
    folderEl.replaceChildren(shade, panel);
    folderEl.hidden = false;
  }
  function closeFolder() {
    folderEl.hidden = true;
    folderEl.replaceChildren();
  }

  // ---------- Alerts ----------
  function showAlert(title, message, buttons) {
    const box = document.createElement('div');
    box.className = 'jpod-alert';
    box.setAttribute('role', 'alertdialog');
    const strong = document.createElement('strong');
    strong.textContent = title;
    const row = document.createElement('div');
    row.className = 'jpod-alert-buttons';
    buttons.forEach(spec => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = spec.label;
      if (spec.destructive) b.className = 'is-destructive';
      b.addEventListener('click', () => { hideAlert(); spec.run?.(); });
      row.append(b);
    });
    box.append(strong, message, row);
    alertLayer.replaceChildren(box);
    alertLayer.hidden = false;
    row.firstElementChild?.focus();
  }
  function hideAlert() {
    alertLayer.hidden = true;
    alertLayer.replaceChildren();
  }

  // ---------- Apps open and close ----------
  function openApp(name, icon) {
    const build = apps[name];
    if (!build) return;
    closeApp(true);
    const screenRect = screen.getBoundingClientRect();
    const iconRect = icon?.querySelector('.jpod-icon')?.getBoundingClientRect();
    if (iconRect && screenRect.width) {
      const s = screenRect.width / 320;
      view.style.setProperty('--jpod-origin-x', `${(iconRect.left + iconRect.width / 2 - screenRect.left) / s}px`);
      view.style.setProperty('--jpod-origin-y', `${(iconRect.top + iconRect.height / 2 - screenRect.top) / s - 20}px`);
    }
    view.replaceChildren();
    view.classList.remove('is-closing');
    view.hidden = false;
    view.dataset.app = name;
    currentApp = name;
    setState('app');
    appCleanup = build(view) || null;
  }

  function closeApp(immediate = false) {
    if (!currentApp) return;
    const leaving = currentApp;
    try { appCleanup?.(immediate); } catch { /* ignore */ }
    appCleanup = null;
    currentApp = null;
    setState('home');
    if (immediate) {
      view.hidden = true;
      view.replaceChildren();
    } else {
      view.classList.add('is-closing');
      window.setTimeout(() => {
        if (currentApp) return;
        view.hidden = true;
        view.classList.remove('is-closing');
        view.replaceChildren();
      }, 260);
    }
    // Leaving WinterBoard with a different theme selected resprings into it.
    if (leaving === 'winterboard' && pendingTheme && pendingTheme !== settings.theme && !floating.hidden && device.dataset.state !== 'asleep') {
      const next = pendingTheme;
      pendingTheme = null;
      doRespring(() => {
        settings.theme = next;
        storage.set('theme', next);
        render();
      });
    } else if (leaving === 'winterboard') {
      pendingTheme = null;
    }
  }

  // ---------- Small DOM helper ----------
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else node.setAttribute(key, value);
    }
    for (const child of children.flat()) if (child != null) node.append(child);
    return node;
  }
  function nav(title, { back, backLabel = 'Back', right, rightLabel } = {}) {
    return el('div', { class: 'jpod-nav' },
      back ? el('button', { class: 'jpod-nav-button is-back', type: 'button', onclick: back }, backLabel) : null,
      el('h3', { text: title }),
      right ? el('button', { class: 'jpod-nav-button is-right', type: 'button', onclick: right }, rightLabel) : null);
  }
  function toast(title, message) {
    view.querySelector('.jpod-toast')?.remove();
    const box = el('div', { class: 'jpod-toast', role: 'alert' },
      el('strong', { text: title }), message,
      el('button', { type: 'button', onclick: () => box.remove() }, 'OK'));
    view.append(box);
    box.querySelector('button').focus();
  }

  // ---------- The film the Videos app and the desktop's VLC icon play ----------
  const VIDEO_ID = '--aRAQ-NM30';
  const PLAY = 'M7 4.5v15L19.5 12z';
  const PAUSE = 'M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z';
  function svgIcon(d) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.append(path);
    return svg;
  }
  let youTubeApi = null;
  function loadYouTube() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (!youTubeApi) {
      youTubeApi = new Promise((resolve, reject) => {
        const before = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => { try { before?.(); } finally { resolve(window.YT); } };
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        script.onerror = () => { youTubeApi = null; script.remove(); reject(new Error('YouTube unavailable')); };
        document.head.append(script);
      });
    }
    return youTubeApi;
  }

  // Tab bar glyphs for the App Store and Cydia, drawn like iOS 4's.
  function tabGlyph(paths) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of paths) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill-rule', 'evenodd');
      svg.append(path);
    }
    return svg;
  }

  // ---------- Apps ----------
  const apps = {
    'peanut-butter-jelly-time'(root) {
      const heading = el('h3', { text: 'It’s Peanut Butter Jelly Time!' });
      const banana = el('img', {
        src: `${PBJT}dancing-banana.gif?v=2`,
        alt: 'The pixel-art Dancing Banana',
        width: '500',
        height: '500',
      });
      const info = el('button', {
        class: 'jpod-banana-info',
        type: 'button',
        'aria-label': 'About Peanut Butter Jelly Time',
        text: 'ⓘ',
        onclick: () => toast('Peanut Butter Jelly Time', 'Dancing Banana by Trym Stene. Original iPhone app by Monkey Prism.'),
      });
      const audio = el('audio', { src: `${PBJT}peanut-butter-jelly-time.mp3` });
      const play = el('button', { type: 'button', text: 'Play' });
      const seek = el('input', { type: 'range', min: '0', max: '0', step: '0.1', value: '0', disabled: '', 'aria-label': 'Playback position' });
      const start = () => audio.play().catch(() => {});

      play.addEventListener('click', () => {
        if (audio.paused) start();
        else audio.pause();
      });
      seek.addEventListener('input', () => { audio.currentTime = seek.valueAsNumber; });
      audio.addEventListener('durationchange', () => {
        seek.disabled = !Number.isFinite(audio.duration);
        if (!seek.disabled) seek.max = String(audio.duration);
      });
      audio.addEventListener('timeupdate', () => { seek.value = String(audio.currentTime); });
      const updatePlay = () => { play.textContent = audio.paused ? 'Play' : 'Pause'; };
      ['play', 'pause', 'ended'].forEach(event => audio.addEventListener(event, updatePlay));
      root.append(el('section', { class: 'jpod-banana' }, info,
        el('div', { class: 'jpod-banana-stage' }, banana), heading,
        el('footer', {}, play, seek, audio)));
      start();
      return () => audio.pause();
    },
    // ---------- App Store, as it looked on iOS 4 ----------
    // A museum piece: Apple's own iTunes Rewind 2010 year-end charts for
    // iPhone and iPod touch (US store, published December 9, 2010). Apple
    // published the top 10 of each list. Rows are look-only: nothing opens.
    appstore(root) {
      const CHARTS = {
        paid: [
          ['Angry Birds', 'Rovio Mobile Ltd.', '$0.99', '#d6342a', '#8f1a14'],
          ['Doodle Jump - BE WARNED: Insanely Addictive!', 'Lima Sky', '$0.99', '#8bc34a', '#3f7d1f'],
          ['Skee-Ball', 'Freeverse, Inc.', '$0.99', '#f2b134', '#b0661b'],
          ['Bejeweled 2 + Blitz', 'PopCap Games, Inc.', '$2.99', '#7a46c9', '#3d1f78'],
          ['Fruit Ninja', 'Halfbrick Studios', '$0.99', '#ffb03a', '#c2401f'],
          ['Cut the Rope', 'Chillingo Ltd', '$0.99', '#58b047', '#2a6b25'],
          ['ALL-IN-1 GAMEBOX', 'Triniti Interactive Limited', '$0.99', '#2f8de4', '#174f8f'],
          ['The Moron Test', 'DistinctDev, Inc.', '$0.99', '#5e5e5e', '#262626'],
          ['Plants vs. Zombies', 'PopCap Games, Inc.', '$2.99', '#7fc243', '#3b6e1a'],
          ['Pocket God', 'Bolt Creative', '$0.99', '#3ab0d8', '#13607c'],
        ],
        free: [
          ['Facebook', 'Facebook, Inc.', 'FREE', '#4a6eb5', '#2a4580'],
          ['Angry Birds Lite', 'Rovio Mobile Ltd.', 'FREE', '#e0493b', '#962015'],
          ['Words With Friends Free', 'Newtoy, Inc.', 'FREE', '#f08a24', '#a94f0c'],
          ['Skype', 'Skype Software S.a.r.l', 'FREE', '#26a9e8', '#0c6aa3'],
          ['Tap Tap Revenge 3', 'Tapulous, Inc.', 'FREE', '#262c3c', '#090b12'],
          ['The Weather Channel®', 'The Weather Channel Interactive', 'FREE', '#2a6fc9', '#123c7a'],
          ['Paper Toss', 'Backflip Studios', 'FREE', '#c9c9c0', '#7e7e76'],
          ['Bing', 'Microsoft Corporation', 'FREE', '#f5a623', '#c66b0c'],
          ['ROCK BAND FREE', 'Electronic Arts', 'FREE', '#3d3d3d', '#111111'],
          ['Talking Tom Cat', 'Outfit7', 'FREE', '#8a9aa7', '#4b5b67'],
        ],
      };
      const initials = name => name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
      // Each app's real 2010 icon lives at assets/jpod/appstore/<slug>.png
      // (see the README there) and is listed in ART once added. Until then a
      // lettered tile in its colors stands in.
      // Found on each game's fan wiki, on Logopedia, and on 2010 App Store pages
      // saved by the Wayback Machine; Rock Band Free still keeps a tile.
      const ART = new Set(['skee-ball', 'all-in-1-gamebox', 'the-moron-test', 'words-with-friends-free', 'tap-tap-revenge-3', 'paper-toss',
        'angry-birds', 'angry-birds-lite', 'plants-vs-zombies', 'doodle-jump-be-warned-insanely-addictive',
        'fruit-ninja', 'cut-the-rope', 'pocket-god', 'the-weather-channel', 'bing', 'bejeweled-2-blitz', 'skype', 'facebook', 'talking-tom-cat']);
      const slug = name => name.toLowerCase().replace(/®/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const icon = (name, top, bottom) => {
        const tile = el('span', { class: 'jpod-as-icon', style: `--as-top:${top};--as-bottom:${bottom}`, 'aria-hidden': 'true', text: initials(name) });
        if (!ART.has(slug(name))) return tile;
        const img = el('img', { class: 'jpod-as-art', alt: '', src: `assets/jpod/appstore/${slug(name)}.png`, loading: 'lazy' });
        img.addEventListener('load', () => tile.classList.add('has-art'));
        img.addEventListener('error', () => img.remove());
        tile.append(img);
        return tile;
      };
      const list = el('ol', { class: 'jpod-as-list', 'aria-label': 'Top apps' });
      const note = el('p', { class: 'jpod-as-note' });
      const segments = el('div', { class: 'jpod-as-segments', role: 'tablist', 'aria-label': 'Chart' });
      const scroller = el('div', { class: 'jpod-view-scroll jpod-as-scroll' }, list, note);
      function show(which) {
        segments.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.chart === which)));
        list.replaceChildren(...CHARTS[which].map(([name, maker, price, top, bottom], i) => el('li', { class: 'jpod-as-row' },
          icon(name, top, bottom),
          el('span', { class: 'jpod-as-text' },
            el('b', { text: `${i + 1}. ${name}` }),
            el('small', { text: maker })),
          el('span', { class: `jpod-as-price${price === 'FREE' ? ' is-free' : ''}`, text: price }))));
        note.textContent = `Top ${which === 'paid' ? 'Paid' : 'Free'} iPhone Apps of 2010, from Apple's iTunes Rewind 2010 (US store). Apple only ever published the top 10.`;
        scroller.scrollTop = 0;
      }
      [['paid', 'Top Paid'], ['free', 'Top Free']].forEach(([key, label]) => segments.append(el('button', {
        type: 'button', role: 'tab', dataset: { chart: key }, onclick: () => show(key),
      }, label)));
      const tab = (label, d, current) => el('button', current
        ? { type: 'button', class: 'is-current' }
        : { type: 'button', 'aria-disabled': 'true', tabindex: '-1' }, tabGlyph(d), label);
      root.append(el('div', { class: 'jpod-as' },
        el('div', { class: 'jpod-nav jpod-as-nav' }, segments),
        scroller,
        el('div', { class: 'jpod-tabbar jpod-ios-tabs' },
          tab('Featured', ['M12 2.5l2.9 6.2 6.8.7-5.1 4.6 1.5 6.7L12 17.3l-5.9 3.4 1.5-6.7-5.1-4.6 6.8-.7z']),
          tab('Categories', ['M3 4.5h18v4.2H3zM4.5 10.4h15v4.2h-15zM6 16.3h12v4.2H6z']),
          tab('Top 25', ['M3 4.5h4v4H3zM9 5h12v3H9zM3 10h4v4H3zM9 10.5h12v3H9zM3 15.5h4v4H3zM9 16h12v3H9z'], true),
          tab('Search', ['M10 2.5a7.5 7.5 0 1 0 4.4 13.6l5.3 5.3 1.8-1.8-5.3-5.3A7.5 7.5 0 0 0 10 2.5zm0 2.6a4.9 4.9 0 1 1 0 9.8 4.9 4.9 0 0 1 0-9.8z']),
          tab('Updates', ['M11 2.5h2v9.2l3.3-3.3 1.4 1.4L12 15.5 6.3 9.8l1.4-1.4 3.3 3.3zM3.5 17h17v3.5h-17z']))));
      show('paid');
    },

    // ---------- Cydia, as it looked in 2010 ----------
    // Five tabs like the real one. Nothing installs; the two pending changes
    // match the 2 on the icon's badge.
    cydia(root) {
      const pane = el('div', { class: 'jpod-cy-pane' });
      const group = (title, rows, footer) => [
        title ? el('p', { class: 'jpod-cy-title', text: title }) : null,
        el('ul', { class: 'jpod-cy-group' }, rows.map(row => el('li', {}, row, el('i', { 'aria-hidden': 'true', text: '›' })))),
        footer ? el('p', { class: 'jpod-cy-footer', text: footer }) : null,
      ];
      const pkg = (name, from, about) => el('span', { class: 'jpod-cy-package' }, el('b', { text: name }), el('small', { text: from }), el('span', { text: about }));
      const screens = {
        home: () => [nav('Cydia'), el('div', { class: 'jpod-view-scroll jpod-cy-scroll' },
          el('div', { class: 'jpod-cy-welcome' }, el('img', { src: `${JB}cydia.png`, alt: '' }), el('span', {}, el('b', { text: 'Welcome to Cydia™' }), el('small', { text: 'by Jay Freeman (saurik)' }))),
          group(null, ['Manage Account', 'Upgrading & Jailbreaking Help', 'TSS Center (SHSH)', 'More Package Sources']),
          group('User Guides', ['Frequently Asked Questions', 'Copying Files to/from Device', 'OpenSSH Access How-To', 'Root Password How-To', 'Storage Information']),
          group('Developers Only', ['Useful Developer Resources', 'Credits / Thank You', 'Privacy Policy']),
          el('p', { class: 'jpod-cy-footer is-center', text: 'iPod3,1, iOS 4.2.1' }))],
        sections: () => [nav('Sections'), el('div', { class: 'jpod-view-scroll jpod-cy-scroll' },
          group(null, ['All Packages', 'Addons', 'Administration', 'Archiving', 'Data Storage', 'Development', 'Dictionaries', 'Games', 'Keyboards', 'Messaging', 'Multimedia', 'Networking', 'Packaging', 'Ringtones', 'Scripting', 'Security', 'Social', 'System', 'Terminal Support', 'Text Editors', 'Themes', 'Toys', 'Tweaks', 'Utilities', 'Wallpaper', 'WinterBoard']))],
        changes: () => [nav('Changes', { right: () => toast('Upgrade', 'Nothing really installs here. This iPod stays in 2010.'), rightLabel: 'Upgrade (2)' }), el('div', { class: 'jpod-view-scroll jpod-cy-scroll' },
          group(ipodNow().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), [
            pkg('WinterBoard', 'from saurik • System', 'Themes for SpringBoard and apps'),
            pkg('SBSettings', 'from BigBoss • System', 'Toggles that slide down from the status bar'),
          ]))],
        manage: () => [nav('Manage'), el('div', { class: 'jpod-view-scroll jpod-cy-scroll' },
          group(null, ['Packages', 'Sources', 'Storage']))],
        search: () => [nav('Search'), el('div', { class: 'jpod-cy-search' },
          el('input', { type: 'search', placeholder: 'Package Names & Descriptions', 'aria-label': 'Search packages', autocomplete: 'off' })),
          el('div', { class: 'jpod-view-scroll jpod-cy-scroll' })],
      };
      const tabs = el('div', { class: 'jpod-tabbar jpod-ios-tabs' });
      const TABS = [
        ['home', 'Cydia', ['M12 2.8l9 4.1v10.2l-9 4.1-9-4.1V6.9zm0 2.2L5.6 7.9 12 10.8l6.4-2.9zM5 9.6v6.2l6 2.7v-6.2zm14 0l-6 2.7v6.2l6-2.7z']],
        ['sections', 'Sections', ['M3 4h18v4H3zM3 10h18v4H3zM3 16h18v4H3z']],
        ['changes', 'Changes', ['M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm0 2.3a7.2 7.2 0 1 1 0 14.4 7.2 7.2 0 0 1 0-14.4zM11 6.5h2v5l3.6 2.1-1 1.7L11 12.7z'], 2],
        ['manage', 'Manage', ['M2.5 5.2C5.6 4 8.7 4.2 11.2 6v13.3c-2.6-1.7-5.6-1.9-8.7-.8zm19 0c-3.1-1.2-6.2-1-8.7.8v13.3c2.6-1.7 5.6-1.9 8.7-.8z']],
        ['search', 'Search', ['M10 2.5a7.5 7.5 0 1 0 4.4 13.6l5.3 5.3 1.8-1.8-5.3-5.3A7.5 7.5 0 0 0 10 2.5zm0 2.6a4.9 4.9 0 1 1 0 9.8 4.9 4.9 0 0 1 0-9.8z']],
      ];
      function show(key) {
        pane.replaceChildren(...screens[key]().flat());
        tabs.querySelectorAll('button').forEach(b => b.classList.toggle('is-current', b.dataset.tab === key));
      }
      for (const [key, label, d, badge] of TABS) {
        tabs.append(el('button', { type: 'button', dataset: { tab: key }, onclick: () => show(key) },
          tabGlyph(d), label, badge ? el('em', { class: 'jpod-tab-badge', text: String(badge) }) : null));
      }
      root.append(el('div', { class: 'jpod-cy' }, pane, tabs));
      show('home');
    },

    calculator(root) {
      let display = '0';
      let stored = null;
      let operator = null;
      let fresh = true;
      const out = el('div', { class: 'jpod-calc-display', 'aria-live': 'polite' }, '0');
      const ops = { '÷': (a, b) => a / b, '×': (a, b) => a * b, '−': (a, b) => a - b, '+': (a, b) => a + b };
      function format(n) {
        if (!Number.isFinite(n)) return 'Error';
        const text = String(Number.parseFloat(n.toPrecision(10)));
        return text.length > 11 ? n.toExponential(5) : text;
      }
      function show() { out.textContent = display; }
      function compute() {
        if (operator === null || stored === null) return Number(display);
        return ops[operator](stored, Number(display));
      }
      function press(key) {
        if (/^[0-9]$/.test(key)) {
          display = fresh || display === '0' ? key : (display.length < 11 ? display + key : display);
          fresh = false;
        } else if (key === '.') {
          if (fresh) { display = '0.'; fresh = false; } else if (!display.includes('.')) display += '.';
        } else if (key === 'C') {
          display = '0'; stored = null; operator = null; fresh = true;
        } else if (key === '±') {
          if (display !== '0') display = display.startsWith('-') ? display.slice(1) : `-${display}`;
        } else if (key === '%') {
          display = format(Number(display) / 100);
        } else if (key in ops) {
          if (!fresh) { stored = operator ? compute() : Number(display); display = format(stored); }
          operator = key; fresh = true;
        } else if (key === '=') {
          if (operator !== null) { display = format(compute()); stored = null; operator = null; fresh = true; }
        }
        keys.querySelectorAll('.is-op').forEach(b => b.classList.toggle('is-armed', b.dataset.key === operator && fresh));
        show();
      }
      const layout = ['C', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '='];
      const keys = el('div', { class: 'jpod-calc-keys' }, layout.map(key => el('button', {
        type: 'button',
        class: [key in ops || ['C', '±', '%'].includes(key) ? 'is-op' : '', key === '=' ? 'is-equals' : '', key === '0' ? 'is-zero' : ''].join(' ').trim(),
        dataset: { key },
        onclick: () => press(key),
      }, key)));
      root.append(el('div', { class: 'jpod-calc' }, out, keys));
      function onKey(event) {
        const map = { '/': '÷', '*': '×', '-': '−', '+': '+', Enter: '=', '=': '=', Escape: 'C', Backspace: 'C', '.': '.', '%': '%' };
        const key = /^[0-9]$/.test(event.key) ? event.key : map[event.key];
        if (!key || !stage.contains(document.activeElement)) return;
        event.preventDefault();
        press(key);
      }
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    },

    clock(root) {
      const dial = el('div', { class: 'jpod-dial', 'aria-hidden': 'true' });
      for (let i = 0; i < 12; i++) dial.append(el('i', { class: 'tick', style: `transform: rotate(${i * 30}deg)` }));
      const hour = el('i', { class: 'hand-h' });
      const minute = el('i', { class: 'hand-m' });
      const second = el('i', { class: 'hand-s' });
      dial.append(hour, minute, second, el('i', { class: 'pin' }));
      const digital = el('div', { class: 'jpod-clock-digital' });
      const zone = el('div', { class: 'jpod-clock-zone' });
      try { zone.textContent = Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' '); } catch { zone.textContent = 'Local time'; }
      const clockPane = el('div', { class: 'jpod-clock-pane is-current' }, dial, digital, zone);

      let running = false;
      let startedAt = 0;
      let elapsed = 0;
      let lapCount = 0;
      const readout = el('div', { class: 'jpod-stopwatch-time' }, '00:00.0');
      const laps = el('ol', { class: 'jpod-laps' });
      const left = el('button', { type: 'button' }, 'Reset');
      const right = el('button', { type: 'button', class: 'is-go' }, 'Start');
      const watchPane = el('div', { class: 'jpod-clock-pane' }, readout, el('div', { class: 'jpod-stopwatch-buttons' }, left, right), laps);
      function stopwatchMs() { return elapsed + (running ? performance.now() - startedAt : 0); }
      function fmt(ms) {
        const m = Math.floor(ms / 60000);
        const s = Math.floor(ms / 1000) % 60;
        const t = Math.floor(ms / 100) % 10;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${t}`;
      }
      right.addEventListener('click', () => {
        if (running) { elapsed = stopwatchMs(); running = false; } else { startedAt = performance.now(); running = true; }
        right.textContent = running ? 'Stop' : 'Start';
        right.className = running ? 'is-stop' : 'is-go';
        left.textContent = running ? 'Lap' : 'Reset';
      });
      left.addEventListener('click', () => {
        if (running) {
          lapCount += 1;
          laps.prepend(el('li', {}, el('span', { text: `Lap ${lapCount}` }), el('span', { text: fmt(stopwatchMs()) })));
        } else {
          elapsed = 0; lapCount = 0; laps.replaceChildren(); readout.textContent = fmt(0);
        }
      });

      const tabs = el('div', { class: 'jpod-tabbar' });
      [['World Clock', '◷', clockPane], ['Stopwatch', '◔', watchPane]].forEach(([label, glyph, pane], i) => {
        tabs.append(el('button', {
          type: 'button', class: i === 0 ? 'is-current' : '',
          onclick: event => {
            tabs.querySelectorAll('button').forEach(b => b.classList.toggle('is-current', b === event.currentTarget));
            [clockPane, watchPane].forEach(p => p.classList.toggle('is-current', p === pane));
          },
        }, el('span', { text: glyph }), label));
      });
      root.append(el('div', { class: 'jpod-clock' }, nav('Clock'), clockPane, watchPane, tabs));
      let frame = 0;
      function draw() {
        const now = new Date();
        const s = now.getSeconds() + now.getMilliseconds() / 1000;
        const m = now.getMinutes() + s / 60;
        const h = (now.getHours() % 12) + m / 60;
        hour.style.transform = `rotate(${h * 30}deg)`;
        minute.style.transform = `rotate(${m * 6}deg)`;
        second.style.transform = `rotate(${Math.floor(s) * 6}deg)`;
        digital.textContent = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
        if (running) readout.textContent = fmt(stopwatchMs());
        frame = requestAnimationFrame(draw);
      }
      draw();
      return () => cancelAnimationFrame(frame);
    },

    notes(root) {
      const area = el('textarea', { 'aria-label': 'Note', spellcheck: 'true' });
      area.value = storage.get('note', 'Things to do:\n- jailbreak with redsn0w\n- install WinterBoard theme\n- beat Space Cadet high score\n- feed Floppa');
      const meta = el('div', { class: 'jpod-notes-meta', text: ipodNow().toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) });
      area.addEventListener('input', () => storage.set('note', area.value));
      root.append(el('div', { class: 'jpod-notes' },
        nav('Notes', { right: () => { area.value = ''; storage.set('note', ''); area.focus(); }, rightLabel: 'Clear' }),
        meta, area));
    },

    // iOS 4's movie player, on its side: Done, scrubber and full-screen up top,
    // a translucent ⏮ ▶ ⏭ and volume panel below. The film streams from YouTube.
    videos(root) {
      setLandscape(true);
      const icon = (d, label, onclick, cls = '') => el('button', { type: 'button', class: cls, 'aria-label': label, title: label, onclick },
        svgIcon(d));
      const frameHost = el('div', { class: 'jpod-video-frame' }, el('div', { id: `jpod-yt-${Date.now()}` }));
      const tap = el('button', { class: 'jpod-video-tap', type: 'button', 'aria-label': 'Show or hide the video controls' });
      const elapsed = el('span', { class: 'jpod-video-time', text: '0:00' });
      const remaining = el('span', { class: 'jpod-video-time', text: '-0:00' });
      const scrub = el('input', { class: 'jpod-video-scrub', type: 'range', min: '0', max: '1000', value: '0', step: '1', 'aria-label': 'Playback position' });
      const done = el('button', { class: 'jpod-video-done', type: 'button', onclick: () => closeApp() }, 'Done');
      const full = icon('M3 9V3h6M3 3l6 6M21 15v6h-6M21 21l-6-6', 'Full screen', () => toggleFullscreen(), 'jpod-video-full');
      const top = el('div', { class: 'jpod-video-top' }, done, elapsed, scrub, remaining, full);
      const prev = icon('M6 5h2.5v14H6zM20 5v14L9.5 12z', 'Back to the beginning', () => { player?.seekTo(0, true); poke(); });
      const play = icon(PLAY, 'Play', () => toggle(), 'jpod-video-play');
      const next = icon('M15.5 5H18v14h-2.5zM4 5l10.5 7L4 19z', 'Skip ahead 30 seconds', () => { if (player) player.seekTo(Math.min(player.getCurrentTime() + 30, Math.max(0, player.getDuration() - 1)), true); poke(); });
      const volume = el('input', { class: 'jpod-video-volume', type: 'range', min: '0', max: '100', value: '100', step: '1', 'aria-label': 'Volume' });
      const hud = el('div', { class: 'jpod-video-hud' },
        el('div', { class: 'jpod-video-buttons' }, prev, play, next),
        el('div', { class: 'jpod-video-vol' }, svgIcon('M3 9h4l5-4v14l-5-4H3z'), volume, svgIcon('M3 9h4l5-4v14l-5-4H3zM15 8.5a5 5 0 0 1 0 7M17.5 6a8.5 8.5 0 0 1 0 12')));
      const loading = el('div', { class: 'jpod-video-loading', role: 'status' }, el('span', { class: 'jpod-spinner', 'aria-hidden': 'true' }), 'Loading…');
      const stage = el('div', { class: 'jpod-video is-showing-controls', role: 'region', 'aria-label': 'Video' }, frameHost, tap, loading, top, hud);
      root.append(stage);

      let player = null;
      let gone = false;
      let hideTimer = 0;
      let seeking = false;
      const ticker = window.setInterval(update, 250);
      const fmt = t => { t = Math.max(0, Math.floor(t || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

      function playing() { return player?.getPlayerState?.() === 1; }
      function showControls(on) {
        stage.classList.toggle('is-showing-controls', on);
        window.clearTimeout(hideTimer);
        if (on && playing()) hideTimer = window.setTimeout(() => showControls(false), 4000);
      }
      function poke() { showControls(true); }
      function toggle() {
        if (!player?.playVideo) return;
        if (playing()) player.pauseVideo(); else player.playVideo();
        poke();
      }
      function update() {
        if (!player?.getDuration) return;
        const duration = player.getDuration() || 0;
        const now = player.getCurrentTime() || 0;
        if (!seeking && duration) scrub.value = String(Math.round((now / duration) * 1000));
        elapsed.textContent = fmt(now);
        remaining.textContent = `-${fmt(duration - now)}`;
        scrub.style.setProperty('--fill', `${(Number(scrub.value) / 10).toFixed(1)}%`);
      }
      function setPlayIcon() {
        const on = playing();
        play.replaceChildren(svgIcon(on ? PAUSE : PLAY));
        play.setAttribute('aria-label', on ? 'Pause' : 'Play');
        play.title = on ? 'Pause' : 'Play';
      }
      function fail(text) {
        loading.replaceChildren(el('strong', { text: 'Cannot Play Video' }), text,
          el('a', { href: `https://www.youtube.com/watch?v=${VIDEO_ID}`, target: '_blank', rel: 'noopener noreferrer' }, 'Watch on YouTube'));
        loading.classList.add('is-error');
        loading.hidden = false;
      }

      scrub.addEventListener('input', () => {
        seeking = true;
        const duration = player?.getDuration?.() || 0;
        scrub.style.setProperty('--fill', `${Number(scrub.value) / 10}%`);
        elapsed.textContent = fmt((Number(scrub.value) / 1000) * duration);
        poke();
      });
      scrub.addEventListener('change', () => {
        const duration = player?.getDuration?.() || 0;
        if (duration) player.seekTo((Number(scrub.value) / 1000) * duration, true);
        seeking = false;
      });
      volume.addEventListener('input', () => {
        if (!player?.setVolume) return;
        player.setVolume(Number(volume.value));
        if (Number(volume.value) > 0) player.unMute();
        volume.style.setProperty('--fill', `${volume.value}%`);
        poke();
      });
      volume.style.setProperty('--fill', '100%');
      tap.addEventListener('click', () => showControls(!stage.classList.contains('is-showing-controls')));
      for (const node of [top, hud]) node.addEventListener('pointerdown', poke);

      // Full screen: the Fullscreen API where there is one, otherwise fill the window.
      function isFull() { return (document.fullscreenElement || document.webkitFullscreenElement) === stage || stage.classList.contains('is-expanded'); }
      function toggleFullscreen() {
        if (isFull()) {
          if (stage.classList.contains('is-expanded')) stage.classList.remove('is-expanded');
          else (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
        } else {
          const request = stage.requestFullscreen || stage.webkitRequestFullscreen;
          const done = request ? request.call(stage) : null;
          if (!request) stage.classList.add('is-expanded');
          else done?.catch?.(() => stage.classList.add('is-expanded'));
        }
        poke();
      }
      function onFullscreen() {
        const on = isFull();
        full.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
        full.title = full.getAttribute('aria-label');
        full.replaceChildren(svgIcon(on ? 'M9 3v6H3M9 9 3 3M15 21v-6h6M15 15l6 6' : 'M3 9V3h6M3 3l6 6M21 15v6h-6M21 21l-6-6'));
      }
      document.addEventListener('fullscreenchange', onFullscreen);
      document.addEventListener('webkitfullscreenchange', onFullscreen);
      function onKey(event) {
        if (event.key === 'Escape' && stage.classList.contains('is-expanded')) { stage.classList.remove('is-expanded'); onFullscreen(); }
        // Space plays and pauses the film, full screen or not, unless you are
        // typing somewhere or pressing a button in another window.
        if (event.key === ' ' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const target = event.target instanceof Element ? event.target : null;
          const typing = target?.closest('textarea, select, [contenteditable=""], [contenteditable="true"]')
            || (target?.matches('input') && !['range', 'button', 'checkbox'].includes(target.type));
          if (typing || (target?.closest('button, a, input') && !stage.contains(target))) return;
          event.preventDefault();
          toggle();
        }
      }
      document.addEventListener('keydown', onKey);

      // Load the film in the background while the iPod turns, then start it.
      loadYouTube().then(YT => {
        if (gone) return;
        player = new YT.Player(frameHost.firstElementChild, {
          host: 'https://www.youtube-nocookie.com',
          videoId: VIDEO_ID,
          width: '100%',
          height: '100%',
          playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, playsinline: 1, rel: 0 },
          events: {
            onReady: event => {
              if (gone) return;
              event.target.setVolume(100);
              event.target.playVideo();
              // A browser that blocks sound without a fresh click still gets a playing film, muted.
              window.setTimeout(() => {
                if (gone || playing() || player.getPlayerState() === 2) return;
                player.mute();
                volume.value = '0';
                volume.style.setProperty('--fill', '0%');
                player.playVideo();
              }, 1500);
            },
            onStateChange: event => {
              if (gone) return;
              if (event.data === 1 || event.data === 2) loading.hidden = true;
              setPlayIcon();
              if (event.data === 1) showControls(true);
              if (event.data === 0) showControls(true);
            },
            onError: () => { if (!gone) fail('This video could not be played here.'); },
          },
        });
      }).catch(() => { if (!gone) fail('The video player could not be loaded.'); });

      return immediate => {
        gone = true;
        window.clearInterval(ticker);
        window.clearTimeout(hideTimer);
        document.removeEventListener('fullscreenchange', onFullscreen);
        document.removeEventListener('webkitfullscreenchange', onFullscreen);
        document.removeEventListener('keydown', onKey);
        if ((document.fullscreenElement || document.webkitFullscreenElement) === stage) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
        try { player?.destroy?.(); } catch { /* already gone */ }
        player = null;
        setLandscape(false, !immediate && !floating.hidden);
      };
    },

    photos(root) {
      const wrap = el('div', { class: 'jpod-photos' });
      let timer;
      function stop() {
        window.clearInterval(timer);
        timer = null;
      }

      function openPhoto(index) {
        const strip = el('div', { class: 'jpod-photo-strip' }, shots.map(([src, alt]) =>
          el('img', { src, alt, draggable: 'false' })));
        const stage = el('button', { class: 'jpod-photo-stage', type: 'button', 'aria-label': 'Show or hide photo controls' }, strip);
        const header = nav('', { back: close, backLabel: 'Camera Roll' });
        const title = header.querySelector('h3');
        title.setAttribute('aria-live', 'polite');
        const control = (label, symbol, onclick) => el('button', {
          type: 'button', 'aria-label': label, text: symbol, onclick,
        });
        const prev = control('Previous photo', '◀', () => show(index - 1));
        const next = control('Next photo', '▶', () => show(index + 1));
        const play = control('Play slideshow', '▶', () => {
          if (timer) pause();
          else {
            play.textContent = 'Ⅱ';
            play.setAttribute('aria-label', 'Pause slideshow');
            timer = window.setInterval(() => show((index + 1) % shots.length), 3000);
          }
        });
        const toolbar = el('div', { class: 'jpod-photo-tools' }, prev, play, next);
        const viewer = el('div', { class: 'jpod-photo-full' }, stage, header, toolbar);
        function pause() {
          stop();
          play.textContent = '▶';
          play.setAttribute('aria-label', 'Play slideshow');
        }
        function close() {
          stop();
          viewer.remove();
          grid.children[index].focus({ preventScroll: true });
        }
        function position(offset = 0) {
          strip.style.transform = `translateX(${-index * 320 + offset}px)`;
        }
        function show(i) {
          index = Math.max(0, Math.min(shots.length - 1, i));
          title.textContent = `${index + 1} of ${shots.length}`;
          prev.disabled = index === 0;
          next.disabled = index === shots.length - 1;
          position();
        }

        let start;
        let dragged = false;
        stage.onpointerdown = event => {
          if (!event.isPrimary || event.button !== 0) return;
          start = event.clientX;
          dragged = false;
          stage.setPointerCapture(event.pointerId);
          strip.classList.add('is-tracking');
        };
        stage.onpointermove = event => {
          if (!event.isPrimary || start == null) return;
          const dx = (event.clientX - start) / scaleNow();
          if (Math.abs(dx) > 6) dragged = true;
          position(dx);
        };
        stage.onpointerup = stage.onpointercancel = event => {
          if (!event.isPrimary || start == null) return;
          const dx = (event.clientX - start) / scaleNow();
          start = null;
          strip.classList.remove('is-tracking');
          if (event.type === 'pointerup' && Math.abs(dx) > 45) {
            dragged = true;
            pause();
            show(index - Math.sign(dx));
          } else position();
        };
        stage.onclick = event => {
          if (event.detail && dragged) return;
          viewer.classList.toggle('is-immersive');
        };
        viewer.onkeydown = event => {
          if (event.key === 'Escape') close();
          else if (event.key === 'ArrowRight') show(index + 1);
          else if (event.key === 'ArrowLeft') show(index - 1);
          else return;
          event.preventDefault();
          event.stopPropagation();
        };
        show(index);
        wrap.append(viewer);
        stage.focus({ preventScroll: true });
      }
      const grid = el('div', { class: 'jpod-photo-grid' }, shots.map(([src, label], i) =>
        el('button', { type: 'button', 'aria-label': label, style: `background-image: url('${src}')`, onclick: () => openPhoto(i) })));
      wrap.append(nav('Camera Roll'), el('div', { class: 'jpod-view-scroll' }, grid, el('p', { class: 'jpod-photo-count', text: `${shots.length} Photos` })));
      root.append(wrap);
      return stop;
    },

    calendar(root) {
      const today = ipodNow();
      let shown = new Date(today.getFullYear(), today.getMonth(), 1);
      const title = el('span');
      const grid = el('div', { class: 'jpod-cal-grid' });
      const events = el('div', { class: 'jpod-cal-events' });
      function describe(date) {
        const label = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
        const special = { '12-25': 'Christmas Day', '1-1': "New Year's Day", '10-31': 'Halloween', '7-4': 'Independence Day' }[`${date.getMonth() + 1}-${date.getDate()}`];
        const friday = date.getDay() === 5 ? 'Floppa Friday 🐈' : '';
        events.replaceChildren(el('strong', { text: label }), special || friday || 'No Events');
      }
      function render() {
        title.textContent = shown.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        grid.replaceChildren();
        const first = new Date(shown);
        first.setDate(1 - first.getDay());
        for (let i = 0; i < 42; i++) {
          const day = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
          const isToday = day.toDateString() === today.toDateString();
          grid.append(el('button', {
            type: 'button',
            class: [day.getMonth() !== shown.getMonth() ? 'is-other' : '', isToday ? 'is-today' : ''].join(' ').trim(),
            onclick: event => { grid.querySelectorAll('.is-picked').forEach(b => b.classList.remove('is-picked')); event.currentTarget.classList.add('is-picked'); describe(day); },
          }, String(day.getDate())));
        }
      }
      const head = el('div', { class: 'jpod-cal-head' },
        el('button', { type: 'button', 'aria-label': 'Previous month', onclick: () => { shown = new Date(shown.getFullYear(), shown.getMonth() - 1, 1); render(); } }, '◀'),
        title,
        el('button', { type: 'button', 'aria-label': 'Next month', onclick: () => { shown = new Date(shown.getFullYear(), shown.getMonth() + 1, 1); render(); } }, '▶'));
      const week = el('div', { class: 'jpod-cal-week' }, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => el('span', { text: d })));
      render();
      describe(today);
      root.append(el('div', { class: 'jpod-cal' }, nav('Calendar', { right: () => { shown = new Date(today.getFullYear(), today.getMonth(), 1); render(); describe(today); }, rightLabel: 'Today' }), head, week, grid, events));
    },

    settings(root) {
      const wrap = el('div', { class: 'jpod-settings' });
      function switchRow(label, key) {
        const toggle = el('button', { type: 'button', class: 'jpod-switch', role: 'switch', 'aria-checked': String(settings[key]), 'aria-label': label });
        toggle.dataset.setting = key;
        toggle.addEventListener('click', () => toggleSetting(key));
        return el('div', { class: 'jpod-row' }, el('span', { text: label }), toggle);
      }
      function main() {
        const brightness = el('input', { type: 'range', min: '0.25', max: '1', step: '0.01', 'aria-label': 'Brightness' });
        brightness.value = String(settings.brightness);
        brightness.addEventListener('input', changeBrightness);
        wrap.replaceChildren(nav('Settings'), el('div', { class: 'jpod-view-scroll' },
          el('div', { class: 'jpod-group' },
            switchRow('Airplane Mode', 'airplane'),
            switchRow('Wi-Fi', 'wifi'),
            switchRow('Bluetooth', 'bluetooth'),
            switchRow('Lock Sounds', 'sounds'),
            el('button', { type: 'button', class: 'jpod-row', onclick: () => openApp('winterboard') }, 'WinterBoard', el('small', { text: settings.theme === 'theme' ? 'Theme on' : 'Off' }))),
          el('div', { class: 'jpod-group' },
            el('div', { class: 'jpod-row' }, el('span', { text: '☀︎' }), brightness, el('span', { text: '☀' })),
            el('button', { type: 'button', class: 'jpod-row', onclick: wallpapers }, 'Wallpaper', el('small', { text: settings.wallpaper[0].toUpperCase() + settings.wallpaper.slice(1) }))),
          el('div', { class: 'jpod-group' },
            el('button', { type: 'button', class: 'jpod-row', onclick: about }, 'About'),
            el('button', { type: 'button', class: 'jpod-row', onclick: () => toast('Up to date', 'Updating would remove your jailbreak. Keeping 4.2.1.') }, 'Software Update'))));
      }
      function wallpapers() {
        const choices = el('div', { class: 'jpod-wallpapers' }, wallpaperChoices.map(name => el('button', {
          type: 'button', class: `wp-${name}${settings.wallpaper === name ? ' is-current' : ''}`, 'aria-label': `${name} wallpaper`,
          onclick: event => {
            settings.wallpaper = name;
            storage.set('wallpaper-2010', name);
            applySettings();
            choices.querySelectorAll('button').forEach(b => b.classList.toggle('is-current', b === event.currentTarget));
          },
        })));
        wrap.replaceChildren(nav('Wallpaper', { back: main, backLabel: 'Settings' }), el('div', { class: 'jpod-view-scroll' }, choices));
      }
      function about() {
        const rows = [['Name', 'Jordan Hardee'], ['Songs', '1,337'], ['Videos', '42'], ['Photos', String(shots.length)], ['Applications', String(Object.keys(APPS).length - deleted.size)], ['Capacity', '32 GB'], ['Available', '1.3 GB'], ['Version', '4.2.1 (8C148)'], ['Jailbroken', 'Yes ✓']];
        wrap.replaceChildren(nav('About', { back: main, backLabel: 'Settings' }), el('div', { class: 'jpod-view-scroll' },
          el('div', { class: 'jpod-group jpod-about' }, rows.map(([k, v]) => el('div', { class: 'jpod-row' }, el('span', { text: k }), el('small', { text: v }))))));
      }
      main();
      root.append(wrap);
    },

    winterboard(root) {
      if (pendingTheme === null) pendingTheme = settings.theme;
      const row = el('button', { type: 'button', class: 'jpod-wb-row', role: 'menuitemcheckbox', 'aria-checked': String(pendingTheme === 'theme') },
        el('img', { src: `${IPOD}theme-settings.png`, alt: '' }),
        el('span', {}, 'Charcoal Gloss', el('small', { text: 'The 2010 theme: glossy icons, felt wallpaper' })),
        el('span', { class: 'jpod-wb-check', text: '✓' }));
      row.addEventListener('click', () => {
        pendingTheme = pendingTheme === 'theme' ? 'stock' : 'theme';
        row.setAttribute('aria-checked', String(pendingTheme === 'theme'));
        note.textContent = pendingTheme === settings.theme ? 'Tap the theme to switch it on or off.' : 'Press Home (or Respring) to apply.';
      });
      const note = el('p', { class: 'jpod-wb-note', text: 'Tap the theme to switch it on or off.' });
      root.append(el('div', { class: 'jpod-wb' },
        nav('WinterBoard', { right: () => closeApp(), rightLabel: 'Respring' }),
        el('div', { class: 'jpod-view-scroll' },
          el('p', { class: 'jpod-group-title', text: 'Select Themes' }),
          el('div', { class: 'jpod-group' }, row),
          note)));
    },

    contacts(root) {
      root.append(el('div', { class: 'jpod-contact' },
        nav('Info'),
        el('div', { class: 'jpod-view-scroll' },
          el('div', { class: 'jpod-contact-head' }, el('img', { src: 'floppa.jpeg', alt: '' }), el('strong', { text: 'Jordan Hardee' })),
          el('div', { class: 'jpod-group' },
            el('a', { class: 'jpod-row', href: 'https://jordanhardee.com/', target: '_blank', rel: 'noopener noreferrer' }, el('b', { text: 'home page' }), el('span', { text: 'jordanhardee.com' })),
            el('a', { class: 'jpod-row', href: 'https://github.com/jordanhardee', target: '_blank', rel: 'noopener noreferrer' }, el('b', { text: 'GitHub' }), el('span', { text: 'github.com/jordanhardee' }))),
          el('div', { class: 'jpod-group' },
            el('button', { type: 'button', class: 'jpod-row', onclick: () => document.querySelector('.xp-start-menu [data-open-window="contact"]')?.click() }, 'Send Message')))));
    },

    ifile(root) {
      const fs = {
        name: '/', kids: [
          { name: 'Applications', kids: [{ name: 'Cydia.app' }, { name: 'iFile.app' }, { name: 'MobileTerminal.app' }, { name: 'WinterBoard.app' }] },
          { name: 'Library', kids: [{ name: 'Themes', kids: [{ name: 'Glass Dock.theme' }, { name: 'Floppa Icons.theme' }] }, { name: 'MobileSubstrate', kids: [{ name: 'DynamicLibraries', kids: [{ name: 'SBSettings.dylib', size: '212 KB' }] }] }] },
          { name: 'bin', kids: [{ name: 'bash', size: '1.2 MB' }, { name: 'ls', size: '61 KB' }] },
          { name: 'private', kids: [{ name: 'var', kids: [{ name: 'mobile', kids: [
            { name: 'Media', kids: [{ name: 'DCIM', kids: [{ name: 'IMG_0001.JPG', size: '1.1 MB' }, { name: 'IMG_0002.JPG', size: '980 KB' }] }] },
            { name: 'Documents', kids: [{ name: 'homework.doc', size: '24 KB' }, { name: 'definitely-not-a-virus.exe', size: '666 KB' }, { name: 'floppa.png', size: '2.3 MB' }] },
            { name: 'Library', kids: [{ name: 'SMS', kids: [{ name: 'sms.db', size: '3.4 MB' }] }] },
          ] }] }] },
          { name: 'System', kids: [{ name: 'Library', kids: [{ name: 'CoreServices', kids: [{ name: 'SpringBoard.app' }] }] }] },
          { name: 'usr', kids: [{ name: 'bin', kids: [{ name: 'apt-get', size: '180 KB' }, { name: 'dpkg', size: '420 KB' }] }] },
        ],
      };
      const trail = [fs];
      const wrap = el('div', { class: 'jpod-ifile' });
      function path() { return trail.length === 1 ? '/' : `/${trail.slice(1).map(n => n.name).join('/')}`; }
      function render() {
        const here = trail[trail.length - 1];
        const list = el('div', { class: 'jpod-view-scroll' }, here.kids.map(item => el('button', {
          type: 'button', class: 'jpod-file',
          onclick: () => {
            if (item.kids) { trail.push(item); render(); }
            else toast(item.name, item.name.endsWith('.exe') ? "iFile can't run Windows programs. Nice try." : "iFile can't open this file here.");
          },
        }, el('span', { class: 'jpod-file-icon', text: item.kids ? (item.name.endsWith('.app') ? '▣' : '📁') : item.name.endsWith('.app') ? '▣' : '📄' }),
          el('span', {}, item.name, el('small', { text: item.kids ? `${item.kids.length} item${item.kids.length === 1 ? '' : 's'}` : item.size || 'Application' })),
          item.kids ? el('span', { class: 'jpod-file-arrow', text: '›' }) : null)));
        wrap.replaceChildren(nav(path(), trail.length > 1 ? { back: () => { trail.pop(); render(); }, backLabel: trail[trail.length - 2].name === '/' ? '/' : trail[trail.length - 2].name } : {}), list);
      }
      render();
      root.append(wrap);
    },

    terminal(root) {
      const out = el('pre', { class: 'jpod-term-output', 'aria-live': 'polite' });
      const input = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Terminal command' });
      const promptLabel = el('label', { text: 'iTouch:~ mobile$' });
      const form = el('form', {}, promptLabel, input);
      let cwd = '~';
      function print(text) { out.textContent += `${text}\n`; out.scrollTop = out.scrollHeight; }
      print('MobileTerminal (toy edition)\nNothing here runs a real command. Type help.\n');
      const commands = {
        help: () => 'help ls pwd cd whoami uname date uptime echo apt-get respring clear exit',
        ls: () => (cwd === '~' ? 'Documents  Library  Media' : cwd.endsWith('Documents') ? 'homework.doc  definitely-not-a-virus.exe  floppa.png' : 'nothing here'),
        pwd: () => (cwd === '~' ? '/var/mobile' : `/var/mobile/${cwd.slice(2)}`),
        cd: arg => { if (!arg || arg === '~') cwd = '~'; else if (['Documents', 'Library', 'Media'].includes(arg.replace(/\/$/, ''))) cwd = `~/${arg.replace(/\/$/, '')}`; else if (arg === '..') cwd = '~'; else return `cd: ${arg}: No such file or directory`; return ''; },
        whoami: () => 'mobile',
        uname: arg => (arg === '-a' ? 'Darwin iTouch 10.4.0 Darwin Kernel Version 10.4.0 (toy) armv6' : 'Darwin'),
        date: () => ipodNow().toString(),
        uptime: () => `up ${Math.floor(performance.now() / 60000)} mins, 1 user, load averages: 0.13 0.37 0.42`,
        echo: (_, rest) => rest,
        'apt-get': arg => (arg === 'update' ? 'Hit http://apt.saurik.com ios/675.00 Release\nReading package lists... Done (pretend)' : arg === 'upgrade' ? '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.' : 'Usage: apt-get update | upgrade'),
        respring: () => { window.setTimeout(() => doRespring(), 250); return 'Restarting SpringBoard...'; },
        killall: arg => { if (arg === 'SpringBoard') { window.setTimeout(() => doRespring(), 250); return ''; } return `No matching processes were found`; },
        sudo: () => '-sh: sudo: command not found',
        clear: () => { out.textContent = ''; return null; },
        exit: () => { window.setTimeout(() => closeApp(), 120); return 'logout'; },
      };
      form.addEventListener('submit', event => {
        event.preventDefault();
        const line = input.value.trim().slice(0, 200);
        input.value = '';
        if (!line) return;
        print(`iTouch:${cwd} mobile$ ${line}`);
        const [name, ...args] = line.split(/\s+/);
        const command = commands[name];
        const result = command ? command(args[0], args.join(' ')) : `-sh: ${name}: command not found`;
        if (result) print(result);
        promptLabel.textContent = `iTouch:${cwd} mobile$`;
      });
      root.append(el('div', { class: 'jpod-term' }, out, form));
      window.setTimeout(() => input.focus({ preventScroll: true }), 320);
    },
  };

  function doRespring(beforeReturn) {
    closeApp(true);
    closeFolder();
    stopWiggle();
    if (!respring) { beforeReturn?.(); return; }
    respring.hidden = false;
    window.setTimeout(() => {
      beforeReturn?.();
      respring.hidden = true;
      goToPage(1);
      arrive();
    }, 1600);
  }

  render();
  setState('asleep');
})();
