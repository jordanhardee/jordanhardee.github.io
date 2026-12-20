// jPod: the 2010-era touch handheld inside the desktop's iOS folder.
// Everything here is local and fake: no network, no real file system, no shell.
(function () {
  'use strict';

  const device = document.getElementById('jpod');
  const stage = document.getElementById('jpod-stage');
  const screen = document.getElementById('jpod-screen');
  const pages = document.getElementById('jpod-pages');
  const home = document.getElementById('jpod-home');
  const view = document.getElementById('jpod-app-view');
  const homeButton = document.getElementById('jpod-home-button');
  const sleepButton = document.getElementById('jpod-sleep');
  const knob = document.getElementById('jpod-slider-knob');
  const slider = document.getElementById('jpod-slider');
  const respring = document.getElementById('jpod-respring');
  const dim = document.getElementById('jpod-dim');
  if (!device || !stage || !screen || !pages || !home || !view || !homeButton || !knob || !slider) return;

  const dots = [...device.querySelectorAll('.jpod-page-dots button')];
  const pageCount = pages.children.length;
  const storage = {
    get(key, fallback) { try { const v = window.localStorage.getItem(`jordanhardee-jpod-${key}`); return v === null ? fallback : v; } catch { return fallback; } },
    set(key, value) { try { window.localStorage.setItem(`jordanhardee-jpod-${key}`, value); } catch { /* private mode */ } },
  };
  const settings = {
    airplane: storage.get('airplane', 'off') === 'on',
    wifi: storage.get('wifi', 'on') === 'on',
    brightness: Number(storage.get('brightness', '1')) || 1,
    wallpaper: storage.get('wallpaper', 'aurora'),
  };
  let page = 0;
  let currentApp = null;
  let appCleanup = null;
  let wiggleTimer = 0;

  // ---------- Scale the 368 × 676 device to whatever the XP window allows ----------
  function fit() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const scale = Math.min((width - 24) / 368, (height - 24) / 676, 1.35);
    device.style.setProperty('--jpod-scale', String(Math.max(.35, scale)));
  }
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(stage);
  window.addEventListener('resize', fit);
  document.addEventListener('xp:window-opened', event => {
    if (event.detail?.window !== 'ios-device') return;
    requestAnimationFrame(fit);
    if (device.dataset.state === 'asleep') setState('locked');
  });
  document.addEventListener('xp:closed', event => {
    if (event.detail?.window !== 'ios-device') return;
    closeApp(true);
    stopWiggle();
    setState('asleep');
  });

  function scaleNow() {
    return device.getBoundingClientRect().width / 368 || 1;
  }

  // ---------- Clock, status bar and lock screen ----------
  function timeText(date) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  function tick() {
    const now = new Date();
    const status = document.getElementById('jpod-status-time');
    const lockTime = document.getElementById('jpod-lock-time');
    const lockDate = document.getElementById('jpod-lock-date');
    const calDay = document.getElementById('jpod-calendar-day');
    const calDate = document.getElementById('jpod-calendar-date');
    if (status) status.textContent = timeText(now);
    if (lockTime) lockTime.textContent = timeText(now).replace(/\s?[AP]M$/, '');
    if (lockDate) lockDate.textContent = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    if (calDay) calDay.textContent = now.toLocaleDateString('en-US', { weekday: 'long' });
    if (calDate) calDate.textContent = String(now.getDate());
  }
  tick();
  window.setInterval(tick, 15000);

  function applySettings() {
    screen.classList.toggle('is-airplane', settings.airplane);
    screen.classList.toggle('is-wifi-off', !settings.wifi);
    screen.dataset.wallpaper = ['aurora', 'pebbles', 'floppa'].includes(settings.wallpaper) ? settings.wallpaper : 'aurora';
    dim?.style.setProperty('--jpod-dim', String(Math.min(.75, Math.max(0, 1 - settings.brightness))));
  }
  applySettings();

  function setState(state) {
    device.dataset.state = state;
    if (state === 'locked') resetKnob(false);
  }

  // ---------- Slide to open ----------
  let slide = null;
  const maxSlide = () => slider.clientWidth - knob.offsetWidth - 6;
  function resetKnob(animate) {
    knob.classList.toggle('is-returning', animate);
    knob.style.transform = '';
    const text = slider.querySelector('.jpod-slider-text');
    if (text) text.style.opacity = '';
  }
  function unlock() {
    resetKnob(false);
    setState('home');
    device.classList.add('is-arriving');
    window.setTimeout(() => device.classList.remove('is-arriving'), 700);
  }
  knob.addEventListener('pointerdown', event => {
    if (device.dataset.state !== 'locked' || event.button > 0) return;
    event.preventDefault();
    slide = { id: event.pointerId, x: event.clientX, scale: scaleNow() };
    knob.classList.remove('is-returning');
    try { knob.setPointerCapture(event.pointerId); } catch { /* window listeners still work */ }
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
    const state = device.dataset.state;
    if (state === 'asleep') { setState('locked'); return; }
    if (state === 'locked') return;
    if (wiggleTimer || device.classList.contains('is-wiggling')) { stopWiggle(); return; }
    if (currentApp) { closeApp(); return; }
    if (page !== 0) goToPage(0);
  });
  sleepButton?.addEventListener('click', () => {
    if (device.dataset.state === 'asleep') { setState('locked'); return; }
    closeApp(true);
    stopWiggle();
    setState('asleep');
  });
  device.querySelector('.jpod-off')?.addEventListener('click', () => setState('locked'));

  // ---------- Pages ----------
  function goToPage(index) {
    page = Math.max(0, Math.min(pageCount - 1, index));
    pages.style.transform = `translateX(${-page * (100 / pageCount)}%)`;
    dots.forEach((dot, i) => {
      dot.classList.toggle('is-current', i === page);
      dot.setAttribute('aria-selected', String(i === page));
    });
  }
  dots.forEach(dot => dot.addEventListener('click', () => goToPage(Number(dot.dataset.page) || 0)));
  goToPage(0);

  let swipe = null;
  let suppressTap = false;
  pages.addEventListener('pointerdown', event => {
    if (device.dataset.state !== 'home' || event.button > 0) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, moved: false, scale: scaleNow() };
  });
  pages.addEventListener('pointermove', event => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = (event.clientX - swipe.x) / swipe.scale;
    if (!swipe.moved && Math.abs(dx) > 8) {
      swipe.moved = true;
      pages.classList.add('is-tracking');
      try { pages.setPointerCapture(event.pointerId); } catch { /* fine */ }
      cancelWiggleHold();
    }
    if (!swipe.moved) return;
    swipe.dx = dx;
    // Resist past the first and last page, like rubber.
    const edge = (page === 0 && dx > 0) || (page === pageCount - 1 && dx < 0);
    const offset = edge ? dx / 3 : dx;
    pages.style.transform = `translateX(calc(${-page * (100 / pageCount)}% + ${offset}px))`;
  });
  function endSwipe(event) {
    if (!swipe || event.pointerId !== swipe.id) return;
    const { moved, dx } = swipe;
    swipe = null;
    pages.classList.remove('is-tracking');
    if (!moved) return;
    suppressTap = true;
    window.setTimeout(() => { suppressTap = false; }, 0);
    if (dx < -50) goToPage(page + 1);
    else if (dx > 50) goToPage(page - 1);
    else goToPage(page);
  }
  pages.addEventListener('pointerup', endSwipe);
  pages.addEventListener('pointercancel', endSwipe);
  screen.addEventListener('keydown', event => {
    if (device.dataset.state !== 'home' || currentApp) return;
    if (event.key === 'ArrowRight') goToPage(page + 1);
    if (event.key === 'ArrowLeft') goToPage(page - 1);
  });

  // ---------- Hold to wiggle ----------
  let holdTimer = 0;
  function cancelWiggleHold() { window.clearTimeout(holdTimer); holdTimer = 0; }
  function stopWiggle() {
    cancelWiggleHold();
    wiggleTimer = 0;
    device.classList.remove('is-wiggling');
  }
  home.addEventListener('pointerdown', event => {
    const app = event.target.closest('.jpod-app');
    if (!app || device.dataset.state !== 'home') return;
    app.classList.add('is-pressed');
    cancelWiggleHold();
    holdTimer = window.setTimeout(() => {
      holdTimer = 0;
      wiggleTimer = 1;
      device.classList.add('is-wiggling');
      suppressTap = true;
    }, 650);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => home.addEventListener(type, event => {
    if (type !== 'pointerleave' || event.target === home) cancelWiggleHold();
    home.querySelectorAll('.jpod-app.is-pressed').forEach(app => app.classList.remove('is-pressed'));
  }));
  home.addEventListener('contextmenu', event => event.preventDefault());

  // ---------- Launching ----------
  // Capture phase so a swipe, a hold or wiggle mode stops the tap before the
  // OpenSSH shortcut's own XP launcher sees it.
  home.addEventListener('click', event => {
    const app = event.target.closest('.jpod-app');
    if (!app) return;
    if (suppressTap || device.classList.contains('is-wiggling') || device.dataset.state !== 'home') {
      event.stopPropagation();
      event.preventDefault();
      suppressTap = false;
      return;
    }
    if (app.dataset.app) {
      openApp(app.dataset.app, app);
    } else if (app.dataset.xpOpen) {
      // Mail and Web open the real desktop windows behind the device.
      const startItem = document.querySelector(`.xp-start-menu [data-open-window="${app.dataset.xpOpen}"]`);
      if (startItem) startItem.click();
      else document.dispatchEvent(new CustomEvent('xp:open-window', { detail: { window: app.dataset.xpOpen } }));
    } else if (app.dataset.action === 'music') {
      document.getElementById('xp-music-toggle')?.click();
      bounce(app);
    } else if (!app.dataset.launch) {
      // Not every icon opens something. It just blinks, like a dead app would.
      bounce(app);
    }
  }, true);

  function bounce(app) {
    app.classList.add('is-pressed');
    window.setTimeout(() => app.classList.remove('is-pressed'), 180);
  }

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
    try { appCleanup?.(); } catch { /* ignore */ }
    appCleanup = null;
    currentApp = null;
    setState('home');
    if (immediate) {
      view.hidden = true;
      view.replaceChildren();
      return;
    }
    view.classList.add('is-closing');
    window.setTimeout(() => {
      if (currentApp) return;
      view.hidden = true;
      view.classList.remove('is-closing');
      view.replaceChildren();
    }, 260);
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

  // ---------- Apps ----------
  const apps = {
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
      const meta = el('div', { class: 'jpod-notes-meta', text: new Date().toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) });
      area.addEventListener('input', () => storage.set('note', area.value));
      root.append(el('div', { class: 'jpod-notes' },
        nav('Notes', { right: () => { area.value = ''; storage.set('note', ''); area.focus(); }, rightLabel: 'Clear' }),
        meta, area));
    },

    photos(root) {
      const shots = [
        ['floppa.jpeg', 'Floppa, sunglasses on'],
        ['assets/floppa-friday/beanie-floppa.webp', 'Beanie Floppa'],
        ['assets/floppa-friday/fractal-floppas.webp', 'Floppa fractal'],
        ['assets/aquascape.webp', 'The aquarium'],
        ['assets/cats/jump.gif', 'Cat, mid-jump'],
      ];
      const wrap = el('div', { class: 'jpod-photos' });
      const grid = el('div', { class: 'jpod-photo-grid' }, shots.map(([src, label]) => el('button', {
        type: 'button', 'aria-label': label, style: `background-image: url('${src}')`,
        onclick: () => {
          const full = el('div', { class: 'jpod-photo-full', role: 'button', tabindex: '0', 'aria-label': 'Close photo' },
            el('img', { src, alt: label }), el('span', { text: `${label} · tap to go back` }));
          const close = () => full.remove();
          full.addEventListener('click', close);
          full.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') close(); });
          wrap.append(full);
          full.focus();
        },
      })));
      wrap.append(nav('Camera Roll'), el('div', { class: 'jpod-view-scroll' }, grid, el('p', { class: 'jpod-photo-count', text: `${shots.length} Photos` })));
      root.append(wrap);
    },

    calendar(root) {
      const today = new Date();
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
      function switchRow(label, key, onchange) {
        const toggle = el('button', { type: 'button', class: 'jpod-switch', role: 'switch', 'aria-checked': String(settings[key]), 'aria-label': label });
        toggle.addEventListener('click', () => {
          settings[key] = !settings[key];
          toggle.setAttribute('aria-checked', String(settings[key]));
          storage.set(key, settings[key] ? 'on' : 'off');
          onchange?.();
          applySettings();
        });
        return el('div', { class: 'jpod-row' }, el('span', { text: label }), toggle);
      }
      function main() {
        const brightness = el('input', { type: 'range', min: '0.25', max: '1', step: '0.01', 'aria-label': 'Brightness' });
        brightness.value = String(settings.brightness);
        brightness.addEventListener('input', () => {
          settings.brightness = Number(brightness.value);
          storage.set('brightness', brightness.value);
          applySettings();
        });
        const wifiRow = switchRow('Wi-Fi', 'wifi');
        wrap.replaceChildren(nav('Settings'), el('div', { class: 'jpod-view-scroll' },
          el('div', { class: 'jpod-group' },
            switchRow('Airplane Mode', 'airplane', () => {
              if (settings.airplane && settings.wifi) { settings.wifi = false; storage.set('wifi', 'off'); wifiRow.querySelector('.jpod-switch').setAttribute('aria-checked', 'false'); }
            }),
            wifiRow),
          el('div', { class: 'jpod-group' },
            el('div', { class: 'jpod-row' }, el('span', { text: '☀︎' }), brightness, el('span', { text: '☀' })),
            el('button', { type: 'button', class: 'jpod-row', onclick: wallpapers }, 'Wallpaper', el('small', { text: settings.wallpaper[0].toUpperCase() + settings.wallpaper.slice(1) }))),
          el('div', { class: 'jpod-group' },
            el('button', { type: 'button', class: 'jpod-row', onclick: about }, 'About'),
            el('button', { type: 'button', class: 'jpod-row', onclick: () => toast('Up to date', 'Updating would remove your jailbreak. Keeping 4.2.1.') }, 'Software Update'))));
      }
      function wallpapers() {
        const choices = el('div', { class: 'jpod-wallpapers' }, ['aurora', 'pebbles', 'floppa'].map(name => el('button', {
          type: 'button', class: `wp-${name}${settings.wallpaper === name ? ' is-current' : ''}`, 'aria-label': `${name} wallpaper`,
          onclick: event => {
            settings.wallpaper = name;
            storage.set('wallpaper', name);
            applySettings();
            choices.querySelectorAll('button').forEach(b => b.classList.toggle('is-current', b === event.currentTarget));
          },
        })));
        wrap.replaceChildren(nav('Wallpaper', { back: main, backLabel: 'Settings' }), el('div', { class: 'jpod-view-scroll' }, choices));
      }
      function about() {
        const rows = [['Name', "Jordan's jPod"], ['Songs', '1,337'], ['Videos', '42'], ['Photos', '5'], ['Applications', '20'], ['Capacity', '32 GB'], ['Available', '1.3 GB'], ['Version', '4.2.1'], ['Jailbroken', 'Yes ✓']];
        wrap.replaceChildren(nav('About', { back: main, backLabel: 'Settings' }), el('div', { class: 'jpod-view-scroll' },
          el('div', { class: 'jpod-group jpod-about' }, rows.map(([k, v]) => el('div', { class: 'jpod-row' }, el('span', { text: k }), el('small', { text: v }))))));
      }
      main();
      root.append(wrap);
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
      const promptLabel = el('label', { text: 'jPod:~ mobile$' });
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
        uname: arg => (arg === '-a' ? 'Darwin jPod 10.4.0 Darwin Kernel Version 10.4.0 (toy) armv7' : 'Darwin'),
        date: () => new Date().toString(),
        uptime: () => `up ${Math.floor(performance.now() / 60000)} mins, 1 user, load averages: 0.13 0.37 0.42`,
        echo: (_, rest) => rest,
        'apt-get': arg => (arg === 'update' ? 'Hit http://apt.saurik.com ios/675.00 Release\nReading package lists... Done (pretend)' : arg === 'upgrade' ? '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.' : 'Usage: apt-get update | upgrade'),
        respring: () => { window.setTimeout(doRespring, 250); return 'Restarting SpringBoard...'; },
        killall: arg => { if (arg === 'SpringBoard') { window.setTimeout(doRespring, 250); return ''; } return `No matching processes were found`; },
        sudo: () => '-sh: sudo: command not found',
        clear: () => { out.textContent = ''; return null; },
        exit: () => { window.setTimeout(() => closeApp(), 120); return 'logout'; },
      };
      form.addEventListener('submit', event => {
        event.preventDefault();
        const line = input.value.trim().slice(0, 200);
        input.value = '';
        if (!line) return;
        print(`jPod:${cwd} mobile$ ${line}`);
        const [name, ...args] = line.split(/\s+/);
        const command = commands[name];
        const result = command ? command(args[0], args.join(' ')) : `-sh: ${name}: command not found`;
        if (result) print(result);
        promptLabel.textContent = `jPod:${cwd} mobile$`;
      });
      root.append(el('div', { class: 'jpod-term' }, out, form));
      window.setTimeout(() => input.focus({ preventScroll: true }), 320);
    },
  };

  function doRespring() {
    closeApp(true);
    stopWiggle();
    if (!respring) return;
    respring.hidden = false;
    window.setTimeout(() => {
      respring.hidden = true;
      goToPage(0);
      device.classList.add('is-arriving');
      window.setTimeout(() => device.classList.remove('is-arriving'), 700);
    }, 1600);
  }

  setState('asleep');
  fit();
})();
