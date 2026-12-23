// Libreboot boot screen: a 2016 Libreboot ThinkPad boots jordanhardee.com.
//
// Recreated from the sources, not from screenshots:
// * Libreboot r20160907 (libreboot.git): the GRUB payload's grub.cfg menu,
//   gnulove.jpg background, dejavusansmono.pf2 font, and Libreboot's GRUB
//   patches ("FREE AS IN FREEDOM" header; John Lane's cryptomount patches).
// * GRUB 2.02~beta3 at 7f2a856 (the revision Libreboot built): menu geometry
//   from grub-core/normal/menu_text.c, colours from term.h and video_fb.c,
//   cell size and glyph placement from term/gfxterm.c, black-as-transparent
//   over the background, "Booting `...'".
// * Linux v4.7: the VGA 8x16 console font and default console palette.
// * Trisquel 7.0 "Belenos" (trisquelgnulinux/package-helpers, belenos): its
//   GRUB entry names, and the Plymouth "trisquel-logo" splash (script.script,
//   background and triskelion) with Plymouth 0.8.8's password dialog images.
// The head of index.html decides whether to boot (new tab or window, ?boot,
// or Restart); this script draws it on one canvas and then reveals the site.
(function () {
  'use strict';

  // Start > Restart reloads through the boot screen.
  function wireRestart() {
    const restart = document.getElementById('xp-menu-restart');
    restart?.addEventListener('click', () => {
      const url = new URL(window.location.href);
      url.searchParams.set('boot', '1');
      window.location.assign(url.href);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireRestart, { once: true });
  else wireRestart();

  const html = document.documentElement;
  if (!html.classList.contains('libreboot-booting')) return;
  window.__libreBootStarted = true;

  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('boot')) {
      url.searchParams.delete('boot');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
  } catch { /* An old URL API only means ?boot stays in the address bar. */ }

  const SEEN_KEY = 'jordanhardee-libreboot-seen';
  const ASSETS = 'assets/libreboot/';
  const HACKERS_BOOT = 'assets/hackers-boot/';
  const GRUB_GRAY = '#a8a8a8'; // grub_video_fbstd_colors[7], light gray
  const GRUB_BLACK = '#000000';
  const GRUB_WHITE = '#fefefe'; // grub_video_fbstd_colors[15]
  const VGA_GRAY = '#aaaaaa'; // Linux vt default palette, colour 7
  const TRISQUEL = 'assets/trisquel/';
  // The USB search finds a TempleOS stick. Booting it shows TempleOS Tribute
  // (assets/templeos/, MIT, by Alberto del Real) full screen until a refresh.
  const TEMPLEOS = 'assets/templeos/index.html';
  const USB_MENU = [{ title: 'USB drive (usb0): TempleOS', action: 'templeos' }];
  const OS = 'Trisquel GNU/Linux';
  const KERNEL = '3.13.0-95-lowlatency';
  const STOPPED = Symbol('stopped');

  // resources/grub/config/menuentries/common.cfg, Libreboot r20160907.
  const LIBREBOOT_MENU = [
    { title: 'Load Operating System (incl. fully encrypted disks)  [o]', key: 'o', action: 'boot' },
    { title: 'Search ISOLINUX menu (AHCI)  [a]', key: 'a', action: 'search' },
    { title: 'Search ISOLINUX menu (USB)  [u]', key: 'u', action: 'usb' },
    { title: 'Search ISOLINUX menu (CD/DVD)  [d]', key: 'd', action: 'search' },
    { title: 'Load test configuration (grubtest.cfg) inside of CBFS  [t]', key: 't', action: 'grubtest' },
    { title: 'Search for GRUB2 configuration on external media  [s]', key: 's', action: 'search' },
    { title: 'Poweroff  [p]', key: 'p', action: 'poweroff' },
    { title: 'Reboot  [r]', key: 'r', action: 'reboot' },
  ];
  // Trisquel 7's grub-mkconfig output on the encrypted disk. Trisquel's make-grub2
  // renames "with Linux" to "with Linux-Libre"; Ubuntu's 05_debian_theme, which
  // it keeps, sets menu_color_normal=white/black and highlight black/light-gray.
  const OS_MENU = [
    { title: OS, action: 'linux' },
    { title: `Advanced options for ${OS}`, action: 'advanced' },
    { title: 'Memory test (memtest86+)', action: 'memtest' },
    { title: 'Memory test (memtest86+, serial console 115200)', action: 'memtest' },
  ];
  const OS_ADVANCED = [
    { title: `${OS}, with Linux-Libre ${KERNEL}`, action: 'linux' },
    { title: `${OS}, with Linux-Libre ${KERNEL} (recovery mode)`, action: 'linux' },
  ];
  const GRUB_COLORS = { normal: GRUB_GRAY, highlightFg: GRUB_BLACK, highlightBg: GRUB_GRAY };
  const TRISQUEL_COLORS = { normal: GRUB_WHITE, highlightFg: GRUB_BLACK, highlightBg: GRUB_GRAY };
  // grub-core/normal/menu_text.c print_message ().
  const HELP_SELECT = 'Use the \u2191 and \u2193 keys to select which entry is highlighted.';
  const HELP_BOOT = "Press enter to boot the selected OS, `e' to edit the commands before booting or `c' for a command-line.";
  const HELP_BOOT_NESTED = `${HELP_BOOT} ESC to return previous menu.`;
  const BOX = { ul: '\u250c', ur: '\u2510', ll: '\u2514', lr: '\u2518', h: '\u2500', v: '\u2502' };
  const ARROW = { up: '\u2191', down: '\u2193', right: '\u2192', updown: '\u2195' };

  /* ---------- Overlay ---------- */

  const overlay = document.createElement('div');
  overlay.id = 'libreboot-boot';
  overlay.tabIndex = -1;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Libreboot boot screen');
  overlay.innerHTML = '<canvas class="libreboot-screen" aria-hidden="true"></canvas>'
    + '<p class="libreboot-status" role="status">A 2016 Libreboot laptop is booting jordanhardee.com. '
    + 'In the GRUB menu, use the arrow keys and Enter, or choose Skip boot to go straight to the site.</p>'
    + '<button class="libreboot-skip" type="button">Skip boot <span aria-hidden="true">(Esc)</span></button>';
  document.body.appendChild(overlay);
  const canvas = overlay.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const skipButton = overlay.querySelector('.libreboot-skip');
  try { overlay.focus({ preventScroll: true }); } catch { overlay.focus(); }

  let finished = false;
  const pending = new Set();
  const input = { key: null, tap: null, escape: null };
  const screen = { fbW: 0, fbH: 0, phase: null, term: null, image: null, cursor: false };
  let fonts = null;
  let frame = 0;

  function finish(skipped) {
    if (finished) return;
    finished = true;
    for (const job of pending) { clearTimeout(job.timer); clearInterval(job.interval); job.cleanup?.(); job.reject(STOPPED); }
    pending.clear();
    clearInterval(blinkTimer);
    soundPrime?.();
    try { window.sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* Private modes may refuse; it simply boots again. */ }
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', onResize);
    overlay.classList.add('is-done');
    html.classList.remove('libreboot-booting');
    document.dispatchEvent(new CustomEvent('libreboot:booted', { detail: { skipped: !!skipped } }));
    window.setTimeout(() => overlay.remove(), 600);
  }

  // Every wait can be abandoned by Skip: the sequence then stops where it is.
  function cancellable(executor) {
    return new Promise((resolve, reject) => {
      if (finished) { reject(STOPPED); return; }
      const job = { reject };
      pending.add(job);
      executor(value => {
        if (!pending.delete(job)) return;
        clearTimeout(job.timer);
        clearInterval(job.interval);
        job.cleanup?.();
        resolve(value);
      }, job);
    });
  }
  const wait = ms => cancellable((done, job) => { job.timer = setTimeout(done, ms); });

  // Prepare Crash Override during Libreboot. Keep the same media buffer at unlock.
  const hackersVideo = document.createElement('video');
  hackersVideo.playsInline = true;
  hackersVideo.preload = 'auto';
  hackersVideo.src = HACKERS_BOOT + 'crash-override.mp4';
  hackersVideo.load();

  let bootSoundEnabled = true;
  let soundPrime = null;
  function primeBootSound() {
    wakeKeyboard();
    const video = hackersVideo;
    video.muted = false;
    video.volume = 0;
    let timer;
    const settle = () => {
      if (soundPrime !== settle) return;
      soundPrime = null;
      clearTimeout(timer);
      video.pause();
      try { video.currentTime = 0; } catch { /* Metadata may not be loaded. */ }
      video.volume = 1;
    };
    soundPrime = settle;
    timer = setTimeout(settle, 1500);
    video.play().then(settle, settle);
  }

  function chooseBootSound() {
    // Ask only before boot, when audible autoplay isn't known to be allowed.
    try {
      if (navigator.getAutoplayPolicy?.(hackersVideo) === 'allowed' || navigator.userActivation?.hasBeenActive) return Promise.resolve();
    } catch { /* Unknown autoplay policy. */ }
    return cancellable((done, job) => {
      const prompt = document.createElement('div');
      prompt.className = 'libreboot-sound-choice';
      prompt.setAttribute('role', 'group');
      prompt.setAttribute('aria-label', 'Boot sound');
      prompt.innerHTML = '<p>Enable sound for the boot sequence?</p>'
        + '<div><button type="button" data-sound="on">Enable sound</button>'
        + '<button type="button" data-sound="off">Continue without sound</button></div>';
      overlay.insertBefore(prompt, skipButton);
      job.cleanup = () => { prompt.remove(); if (!finished) overlay.focus({ preventScroll: true }); };
      prompt.querySelector('[data-sound="on"]').addEventListener('click', () => {
        bootSoundEnabled = true;
        primeBootSound();
        done();
      });
      prompt.querySelector('[data-sound="off"]').addEventListener('click', () => {
        bootSoundEnabled = false;
        done();
      });
      // If ignored, continue automatically and try audible playback first.
      job.timer = setTimeout(done, 6000);
      prompt.querySelector('[data-sound="on"]').focus({ preventScroll: true });
    });
  }

  // The clip is 4:3. On a wider screen, zoom it until the icons near its top
  // and bottom edges would be cut off, then widen it to cover what's left.
  const CLIP = 1442 / 1080;
  function fillScreen() {
    const spread = (window.innerWidth / window.innerHeight) / CLIP;
    const style = hackersVideo.style;
    if (spread <= 1) { style.objectFit = style.height = style.top = ''; return; } // upright phones: show it whole
    const zoom = Math.max(Math.min(spread, 1.14), spread / 1.25);
    style.objectFit = 'fill';
    style.height = `${zoom * 100}%`;
    style.top = `${-(zoom - 1) * 66}%`; // the bottom icon sits closer to its edge
  }

  function playHackersBoot() {
    return cancellable((done, job) => {
      const video = hackersVideo;
      video.className = 'libreboot-video';
      video.setAttribute('aria-label', 'Crash Override boot animation');
      soundPrime?.();
      video.muted = !bootSoundEnabled;
      video.volume = 1;
      try { video.currentTime = 0; } catch { /* Metadata may not be loaded. */ }
      let active = true;
      let attempt = 0;
      let pendingTimer;
      const listeners = new AbortController();
      const bind = (element, event, handler) => element.addEventListener(event, handler, { signal: listeners.signal });
      fillScreen();
      bind(window, 'resize', fillScreen);
      video.classList.add('is-playing');
      job.cleanup = () => {
        active = false;
        clearTimeout(pendingTimer);
        listeners.abort();
        video.pause();
        video.classList.remove('is-playing');
      };

      // Never interrupt the boot with another sound prompt. Fall back silently if blocked.
      function startPlayback(muted) {
        const id = ++attempt;
        video.muted = muted;
        clearTimeout(pendingTimer);
        if (!muted) {
          pendingTimer = setTimeout(() => {
            if (active && id === attempt && video.paused) startPlayback(true);
          }, 1800);
        }
        video.play().catch(error => {
          if (!active || id !== attempt) return;
          if (!muted && (error.name === 'NotAllowedError' || error.name === 'AbortError')) {
            startPlayback(true);
          } else done(false);
        });
      }
      bind(video, 'playing', () => {
        clearTimeout(pendingTimer);
        clearTimeout(job.timer);
        const duration = Number.isFinite(video.duration) ? video.duration * 1000 : 15000;
        job.timer = setTimeout(() => done(false), Math.min(30000, Math.max(5000, duration + 3000)));
      });
      bind(video, 'ended', () => done(true));
      bind(video, 'error', () => done(false));
      overlay.insertBefore(video, skipButton);
      if (video.error) video.load();
      job.timer = setTimeout(() => done(false), 12000);
      startPlayback(!bootSoundEnabled);
    });
  }

  /* ---------- Fonts and drawing ---------- */

  function bytes(base64) {
    const text = window.atob(base64);
    const out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
    return out;
  }

  // GRUB pf2: cell = widest ASCII advance x max height; glyphs hang from the
  // ascent line (gfxterm.c paint_char / font.c grub_font_draw_glyph).
  function grubFont(data) {
    const glyphs = new Map();
    let advance = 0;
    for (const [code, [w, h, xo, yo, dw, b64]] of Object.entries(data.glyphs)) {
      glyphs.set(Number(code), { w, h, left: xo, top: data.ascent - yo - h, bits: bytes(b64) });
      if (code >= 32 && code < 127) advance = Math.max(advance, dw);
    }
    return finishFont({ cellW: advance || 8, cellH: data.maxHeight || 16, cursorY: data.ascent, cursorH: 2, glyphs });
  }
  // Linux font_8x16: one byte per row, most significant bit on the left.
  function vgaFont(data) {
    const bits = bytes(data.bits);
    const glyphs = new Map();
    for (let code = data.first; code <= data.last; code++) {
      const at = (code - data.first) * 16;
      glyphs.set(code, { w: 8, h: 16, left: 0, top: 0, bits: bits.subarray(at, at + 16) });
    }
    return finishFont({ cellW: 8, cellH: 16, cursorY: 14, cursorH: 2, glyphs }); // fbcon CUR_UNDERLINE
  }
  function finishFont(font) {
    font.index = new Map([...font.glyphs.keys()].map((code, i) => [code, i]));
    font.atlases = new Map();
    return font;
  }

  // One strip of pre-coloured glyphs per colour; each glyph is clipped to its
  // cell, as gfxterm repaints neighbouring cells over any overhang.
  function atlas(font, color) {
    if (font.atlases.has(color)) return font.atlases.get(color);
    const strip = document.createElement('canvas');
    strip.width = font.cellW * font.index.size;
    strip.height = font.cellH;
    const sctx = strip.getContext('2d');
    const image = sctx.createImageData(strip.width, strip.height);
    const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    for (const [code, i] of font.index) {
      const glyph = font.glyphs.get(code);
      for (let y = 0; y < glyph.h; y++) {
        for (let x = 0; x < glyph.w; x++) {
          const bit = y * glyph.w + x;
          if (!((glyph.bits[bit >> 3] >> (7 - (bit & 7))) & 1)) continue;
          const px = glyph.left + x;
          const py = glyph.top + y;
          if (px < 0 || py < 0 || px >= font.cellW || py >= font.cellH) continue;
          const at = (py * strip.width + i * font.cellW + px) * 4;
          image.data[at] = rgb[0];
          image.data[at + 1] = rgb[1];
          image.data[at + 2] = rgb[2];
          image.data[at + 3] = 255;
        }
      }
    }
    sctx.putImageData(image, 0, 0);
    font.atlases.set(color, strip);
    return strip;
  }

  class Terminal {
    constructor(font, cols, rows) {
      this.font = font;
      this.cols = Math.max(1, cols);
      this.rows = Math.max(1, rows);
      this.cells = new Array(this.cols * this.rows).fill(null);
      this.x = 0;
      this.y = 0;
      this.fg = GRUB_GRAY;
      this.bg = null; // null: transparent, as gfxterm draws black over the background
    }
    color(fg, bg = null) { this.fg = fg; this.bg = bg; }
    goto(x, y) { this.x = x; this.y = y; }
    scroll() {
      this.cells.copyWithin(0, this.cols);
      this.cells.fill(null, (this.rows - 1) * this.cols);
      this.y = this.rows - 1;
    }
    newline() {
      this.x = 0;
      if (++this.y >= this.rows) this.scroll();
    }
    put(ch) {
      if (ch === '\n') { this.newline(); return; }
      if (this.x >= this.cols) this.newline();
      if (this.y >= 0 && this.y < this.rows && this.x >= 0) {
        this.cells[this.y * this.cols + this.x] = { code: ch.codePointAt(0), fg: this.fg, bg: this.bg };
      }
      this.x++;
    }
    write(text) { for (const ch of text) this.put(ch); }
  }

  function render() {
    frame = 0;
    const { fbW, fbH, term, phase } = screen;
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, fbW, fbH);
    if (phase && phase.paint) { phase.paint(); return; }
    if (!phase || !term) return;
    if (phase.background && screen.image) drawBackground(screen.image);
    ctx.imageSmoothingEnabled = false;
    const { cellW, cellH } = term.font;
    for (let y = 0; y < term.rows; y++) {
      for (let x = 0; x < term.cols; x++) {
        const cell = term.cells[y * term.cols + x];
        if (!cell) continue;
        if (cell.bg) { ctx.fillStyle = cell.bg; ctx.fillRect(x * cellW, y * cellH, cellW, cellH); }
        const index = term.font.index.get(cell.code);
        if (index === undefined || cell.code === 32) continue;
        ctx.drawImage(atlas(term.font, cell.fg), index * cellW, 0, cellW, cellH, x * cellW, y * cellH, cellW, cellH);
      }
    }
    if (screen.cursor && (!phase.blink || blinkOn) && term.x < term.cols) {
      ctx.fillStyle = term.fg;
      ctx.fillRect(term.x * cellW, term.y * cellH + term.font.cursorY, cellW, term.font.cursorH);
    }
  }
  function invalidate() {
    if (!frame && !finished) frame = window.requestAnimationFrame(render);
  }

  // GRUB stretches its background to the screen; on a very different shape
  // (a phone held upright) crop it instead so Tux and the GNU stay intact.
  function drawBackground(image) {
    const { fbW, fbH } = screen;
    const fit = (fbW / fbH) / (image.width / image.height);
    if (fit > 0.8 && fit < 1.25) { ctx.drawImage(image, 0, 0, fbW, fbH); return; }
    const scale = Math.max(fbW / image.width, fbH / image.height);
    const w = fbW / scale;
    const h = fbH / scale;
    ctx.drawImage(image, (image.width - w) / 2, (image.height - h) / 2, w, h, 0, 0, fbW, fbH);
  }

  let blinkOn = true;
  const blinkTimer = setInterval(() => {
    blinkOn = !blinkOn;
    if (screen.cursor && screen.phase && screen.phase.blink) invalidate();
  }, 200); // fbcon toggles its cursor every HZ/5

  // The canvas is the laptop's framebuffer at CSS-pixel resolution; small
  // screens get a framebuffer at least 640 x 400 wide, scaled down.
  function measure() {
    const vw = Math.max(1, canvas.clientWidth || window.innerWidth);
    const vh = Math.max(1, canvas.clientHeight || window.innerHeight);
    const scale = Math.min(1, vw / 640, vh / 400);
    screen.fbW = Math.round(vw / scale);
    screen.fbH = Math.round(vh / scale);
    canvas.width = screen.fbW;
    canvas.height = screen.fbH;
    canvas.classList.toggle('is-scaled-down', scale < 1);
  }
  function newTerm(font) {
    return new Terminal(font, Math.floor(screen.fbW / font.cellW), Math.floor(screen.fbH / font.cellH));
  }
  function setPhase(phase) {
    screen.phase = phase;
    screen.term = newTerm(phase.font);
    phase.build(screen.term);
    invalidate();
    return phase;
  }
  function onResize() {
    measure();
    if (screen.phase) { screen.term = newTerm(screen.phase.font); screen.phase.build(screen.term); }
    invalidate();
  }

  // A text console that can be rebuilt at a new size by replaying its output.
  function textPhase(font, { background = false, blink = false, fg }) {
    const transcript = [];
    const phase = setPhase({
      font, background, blink,
      build(term) { for (const [text, color] of transcript) { term.color(color); term.write(text); } },
    });
    phase.print = (text, color = fg) => {
      transcript.push([text, color]);
      screen.term.color(color);
      screen.term.write(text);
      invalidate();
    };
    phase.lines = async (lines, pace) => {
      for (const line of lines) {
        if (typeof line === 'number') { await wait(line); continue; }
        if (Array.isArray(line)) { for (const [text, color] of line) phase.print(text, color); phase.print('\n'); } else phase.print(`${line}\n`);
        await wait(pace);
      }
    };
    return phase;
  }

  /* ---------- GRUB menu (grub-core/normal/menu_text.c) ---------- */

  // Greedy word wrap, the way GRUB wraps its indented messages.
  function wrap(text, width) {
    const lines = [];
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if ([...next].length <= width || !line) line = next;
      else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    return lines;
  }

  function menuGeometry(cols, rows, nested) {
    const help = [HELP_SELECT, nested ? HELP_BOOT_NESTED : HELP_BOOT]
      .flatMap(message => wrap(message, Math.max(1, cols - 12))); // STANDARD_MARGIN on both sides
    const g = { border: 1, firstX: 2, entryWidth: cols - 5, firstY: 4, timeoutLines: 2,
      emptyLines: 1, versionMsg: true, bottomMessage: true, help };
    g.num = rows - g.firstY - 1 - 1 - g.timeoutLines - 1;
    const lines = help.length;
    if (g.num - lines < 3 || g.entryWidth < 10) {
      g.num += 4; g.firstY -= 2; g.emptyLines = 0; g.firstX -= 1; g.entryWidth += 1;
    }
    if (g.num - lines < 3 || g.entryWidth < 10) {
      g.num += 2; g.firstY -= 1; g.firstX -= 1; g.entryWidth += 2; g.border = 0;
    }
    if (g.entryWidth <= 0) g.entryWidth = 1;
    if (g.num - lines < 3 && g.timeoutLines === 2) { g.timeoutLines = 1; g.num++; }
    if (g.num - lines < 3) { g.num += 1; g.firstY -= 1; g.versionMsg = false; }
    if (g.num - lines >= 2) g.num -= lines; else g.bottomMessage = false;
    g.num = Math.max(1, g.num);
    g.helpY = g.firstY + g.num + g.border + g.emptyLines;
    g.timeoutY = g.helpY + (g.bottomMessage ? lines : 0);
    g.rightMargin = cols - g.firstX - g.entryWidth - 1;
    return g;
  }

  function drawMenu(term, entries, state, nested, colors = GRUB_COLORS) {
    const g = menuGeometry(term.cols, term.rows, nested);
    state.geometry = g;
    if (state.selected < state.first) state.first = state.selected;
    if (state.selected >= state.first + g.num) state.first = state.selected - g.num + 1;
    term.color(GRUB_GRAY);
    if (g.versionMsg) { // grub_normal_init_page (), with Libreboot's patch
      const header = 'FREE AS IN FREEDOM';
      term.goto(Math.max(0, Math.floor((term.cols - header.length) / 2)), g.emptyLines);
      term.write(header);
    }
    if (g.border) { // drawn in the menu's normal colour
      term.color(colors.normal);
      term.goto(g.firstX - 1, g.firstY - 1);
      term.write(BOX.ul + BOX.h.repeat(g.entryWidth + 1) + BOX.ur);
      for (let i = 0; i < g.num; i++) {
        term.goto(g.firstX - 1, g.firstY + i); term.write(BOX.v);
        term.goto(g.firstX + g.entryWidth + 1, g.firstY + i); term.write(BOX.v);
      }
      term.goto(g.firstX - 1, g.firstY + g.num);
      term.write(BOX.ll + BOX.h.repeat(g.entryWidth + 1) + BOX.lr);
    }
    const end = term.cols - g.rightMargin; // print_entry () fills up to the right margin
    for (let i = 0; i < g.num; i++) {
      const entry = entries[state.first + i];
      const highlight = state.first + i === state.selected;
      term.color(highlight ? colors.highlightFg : colors.normal, highlight ? colors.highlightBg : null);
      term.goto(g.firstX, g.firstY + i);
      if (g.num > 1) term.write(highlight ? '*' : ' ');
      const room = Math.max(0, end - term.x);
      const title = [...(entry ? entry.title : '')];
      const shown = title.length > room ? title.slice(0, Math.max(0, room - 1)).join('') + ARROW.right : title.join('');
      term.write(shown + ' '.repeat(Math.max(0, room - [...shown].length)));
    }
    term.color(GRUB_GRAY);
    const arrowX = g.firstX + g.entryWidth + g.border + 1;
    const below = state.first + g.num < entries.length;
    if (arrowX < term.cols) {
      if (g.num !== 1) {
        term.goto(arrowX, g.firstY); term.write(state.first ? ARROW.up : ' ');
        term.goto(arrowX, g.firstY + g.num - 1); term.write(below ? ARROW.down : ' ');
      } else {
        term.goto(arrowX, g.firstY);
        term.write(state.first && below ? ARROW.updown : state.first ? ARROW.up : below ? ARROW.down : ' ');
      }
    }
    if (g.bottomMessage) g.help.forEach((line, i) => { term.goto(6, g.helpY + i); term.write(line); });
    if (state.timeout > 0) {
      const message = `The highlighted entry will be executed automatically in ${state.timeout}s.`;
      let lines = wrap(message, Math.max(1, term.cols - 4)); // margins 3 and 1
      if (lines.length > g.timeoutLines) lines = [`${state.timeout}s`];
      lines.forEach((line, i) => { if (g.timeoutY + i < term.rows) { term.goto(3, g.timeoutY + i); term.write(line); } });
    }
  }

  // Resolves with { index, auto } once an entry runs, or { back: true } on Esc in a nested menu.
  function runMenu(entries, { timeout = -1, nested = false, hotkeys = false, colors = GRUB_COLORS } = {}) {
    const state = { selected: 0, first: 0, timeout };
    const phase = setPhase({ font: fonts.grub, background: true, build: term => drawMenu(term, entries, state, nested, colors) });
    screen.cursor = false; // menu_text.c hides the cursor while the menu is shown
    const redraw = () => { screen.term = newTerm(phase.font); phase.build(screen.term); invalidate(); };
    return cancellable((done, job) => {
      const release = () => { input.key = null; input.tap = null; input.escape = null; };
      const choose = (index, auto) => { release(); done({ index, auto }); };
      input.escape = nested ? () => { release(); done({ back: true }); } : null;
      const stopTimeout = () => {
        if (state.timeout < 0) return;
        state.timeout = -1;
        clearInterval(job.interval);
        redraw();
      };
      if (timeout > 0) {
        job.interval = setInterval(() => {
          state.timeout -= 1;
          if (state.timeout <= 0) choose(state.selected, true); else redraw();
        }, 1000);
      }
      const move = to => {
        state.selected = Math.min(entries.length - 1, Math.max(0, to));
        redraw();
      };
      input.key = event => {
        const page = state.geometry ? state.geometry.num : 1;
        const key = event.key;
        stopTimeout();
        if (key === 'ArrowUp') move(state.selected - 1);
        else if (key === 'ArrowDown') move(state.selected + 1);
        else if (key === 'Home') move(0);
        else if (key === 'End') move(entries.length - 1);
        else if (key === 'PageUp') move(state.selected - page);
        else if (key === 'PageDown') move(state.selected + page);
        else if (key === 'Enter' || key === 'ArrowRight') choose(state.selected, false);
        else if (hotkeys && key.length === 1) {
          const index = entries.findIndex(entry => entry.key === key.toLowerCase());
          if (index >= 0) { state.selected = index; choose(index, false); }
        }
        return true;
      };
      input.tap = (cx, cy) => {
        const g = state.geometry;
        if (!g || cy < g.firstY || cy >= g.firstY + g.num || cx < g.firstX - 1 || cx > g.firstX + g.entryWidth + 1) return;
        const index = state.first + cy - g.firstY;
        if (index >= entries.length) return;
        state.selected = index;
        stopTimeout();
        redraw();
        choose(index, false);
      };
    });
  }

  /* ---------- The boot ---------- */

  async function powerOn(ms) {
    screen.phase = null;
    screen.cursor = false;
    invalidate();
    await wait(ms); // coreboot's raminit: a lit, black panel
  }

  // GRUB clears the screen when an entry runs; the background stays.
  function grubConsole(entry, auto) {
    const phase = textPhase(fonts.grub, { background: true, fg: GRUB_GRAY });
    screen.cursor = true;
    if (auto) phase.print(`  Booting \`${entry.title}'\n\n`); // notify_booting ()
    return phase;
  }

  async function librebootMenu() {
    let timeout = 5; // Libreboot set 1 second; long enough here to see the menu
    let nested = false;
    for (;;) {
      const choice = await runMenu(LIBREBOOT_MENU, { timeout, nested, hotkeys: true });
      timeout = -1;
      if (choice.back) { nested = false; continue; }
      const entry = LIBREBOOT_MENU[choice.index];
      if (entry.action === 'boot') { if (await loadOperatingSystem(entry, choice.auto)) return; continue; }
      if (entry.action === 'grubtest') { nested = true; continue; } // grubtest.cfg is the same menu, nested
      if (entry.action === 'usb') { await usbDrive(entry); continue; }
      if (entry.action === 'poweroff' || entry.action === 'reboot') {
        await powerOn(entry.action === 'poweroff' ? 2200 : 1100);
        timeout = 5;
        nested = false;
        continue;
      }
      grubConsole(entry, false);
      await wait(700); // searched; found nothing; back to the menu
    }
  }

  // A TempleOS stick is found on usb0. Choosing it asks before booting it.
  async function usbDrive(entry) {
    grubConsole(entry, false);
    await wait(700);
    const choice = await runMenu(USB_MENU, { nested: true });
    if (choice.back) return;
    const grub = grubConsole(USB_MENU[0], false);
    grub.print('Boot TempleOS from (usb0)? [y/n] ');
    const yes = await yesNo();
    grub.print(yes ? 'y\n' : 'n\n');
    await wait(yes ? 600 : 400);
    if (yes) { bootTempleOS(); throw STOPPED; }
  }

  function yesNo() {
    screen.cursor = true;
    invalidate();
    return cancellable(done => {
      const answer = yes => { input.key = null; input.tap = null; input.escape = null; done(yes); };
      input.escape = () => answer(false);
      input.key = event => {
        const key = event.key.toLowerCase();
        if (key === 'y' || key === 'enter') answer(true);
        else if (key === 'n') answer(false);
        return true;
      };
      input.tap = () => answer(true);
    });
  }

  // The boot ends here without revealing the site: TempleOS stays until the
  // page is refreshed, which then opens the site (the boot counts as seen).
  function bootTempleOS() {
    finished = true;
    for (const job of pending) { clearTimeout(job.timer); clearInterval(job.interval); }
    pending.clear();
    clearInterval(blinkTimer);
    try { window.sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* it simply boots again */ }
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', onResize);
    canvas.remove();
    skipButton.remove();
    overlay.querySelector('.libreboot-status').textContent = 'TempleOS is running. Refresh the page to return to jordanhardee.com.';
    overlay.setAttribute('aria-label', 'TempleOS');
    overlay.classList.add('is-templeos');
    const templeos = document.createElement('iframe');
    templeos.className = 'templeos-screen';
    templeos.title = 'TempleOS';
    templeos.src = TEMPLEOS;
    overlay.appendChild(templeos);
    const fit = () => {
      const scale = Math.min(overlay.clientWidth / 960, overlay.clientHeight / 780);
      templeos.style.transform = `translate(-50%, -50%) scale(${scale})`;
    };
    fit();
    window.addEventListener('resize', fit);
    templeos.addEventListener('load', () => { try { templeos.contentWindow.focus(); } catch { /* same origin */ } });
  }

  async function loadOperatingSystem(entry, auto) {
    grubConsole(entry, auto);
    await wait(450); // Load GRUB from /boot. Plymouth handles the only unlock.
    let menu = OS_MENU;
    for (;;) {
      const choice = await runMenu(menu, { timeout: menu === OS_MENU ? 3 : -1, nested: true, colors: TRISQUEL_COLORS });
      if (choice.back) {
        if (menu === OS_MENU) return false;
        menu = OS_MENU;
        continue;
      }
      const picked = menu[choice.index];
      if (picked.action === 'advanced') { menu = OS_ADVANCED; continue; }
      if (picked.action === 'memtest') { grubConsole(picked, false); await wait(700); continue; }
      await bootLinux(picked, choice.auto);
      return true;
    }
  }

  async function bootLinux(entry, auto) {
    const grub = grubConsole(entry, auto);
    grub.print(`Loading Linux ${KERNEL} ...\n`); // util/grub.d/10_linux.in
    await wait(450);
    grub.print('Loading initial ramdisk ...\n');
    await wait(1100); // gfxpayload=keep: GRUB's picture stays up until i915 takes over
    screen.cursor = false;
    screen.phase = null;
    invalidate();
    await wait(380);

    // Written in the style of Trisquel 7's kernel with "quiet" removed, so the
    // log shows until the initramfs starts Plymouth.
    const linux = textPhase(fonts.vga, { blink: true, fg: VGA_GRAY });
    screen.cursor = true;
    const t = (time, text) => `[${time.toFixed(6).padStart(12)}] ${text}`;
    const fb = () => `${screen.term.cols}x${screen.term.rows}`;
    await linux.lines([
      t(0, 'Initializing cgroup subsys cpuset'),
      t(0, 'Initializing cgroup subsys cpu'),
      t(0, 'Initializing cgroup subsys cpuacct'),
      t(0, `Linux version ${KERNEL} (trisquel@builder) (gcc version 4.8.4 (Trisquel 4.8.4-2ubuntu1~14.04.3) ) #142+7.0trisquel1 SMP PREEMPT Fri Aug 12 17:00:09 UTC 2016`),
      t(0, `Command line: BOOT_IMAGE=/boot/vmlinuz-${KERNEL} root=/dev/mapper/matrix-rootvol ro splash`),
      t(0, 'KERNEL supported cpus:'),
      t(0, '  Intel GenuineIntel'),
      t(0, '  AMD AuthenticAMD'),
      t(0, '  Centaur CentaurHauls'),
      t(0, 'e820: BIOS-provided physical RAM map:'),
      t(0, 'BIOS-e820: [mem 0x0000000000000000-0x000000000009ffff] usable'),
      t(0, 'BIOS-e820: [mem 0x0000000000100000-0x00000000bf69ffff] usable'),
      t(0, 'NX (Execute Disable) protection: active'),
      t(0, 'DMI: LENOVO ThinkPad X200/ThinkPad X200, BIOS CBET4000 libreboot 09/07/2016'),
      t(0, 'Memory: 7952012K/8174852K available (7468K kernel code, 1148K rwdata, 3404K rodata, 1356K init, 1440K bss)'),
      t(0.016000, 'Calibrating delay loop (skipped), value calculated using timer frequency.. 4788.09 BogoMIPS (lpj=9576180)'),
      t(0.068412, 'smpboot: CPU0: Intel(R) Core(TM)2 Duo CPU     P8600  @ 2.40GHz (fam: 06, model: 17, stepping: 0a)'),
      t(0.080112, 'x86: Booted up 1 node, 2 CPUs'),
      t(0.108718, 'ACPI: Interpreter enabled'),
      t(0.412113, 'ACPI: AC Adapter [AC] (on-line)'),
      t(0.592950, '[drm] Initialized i915 1.6.0 20080730 for 0000:00:02.0 on minor 0'),
      t(0.721204, 'fbcon: inteldrmfb (fb0) is primary device'),
      t(0.857731, `Console: switching to colour frame buffer device ${fb()}`),
      t(0.881469, 'i915 0000:00:02.0: fb0: inteldrmfb frame buffer device'),
      t(1.024587, 'ahci 0000:00:1f.2: AHCI 0001.0200 32 slots 4 ports 3 Gbps 0x3 impl SATA mode'),
      t(1.338210, 'ata1: SATA link up 3.0 Gbps (SStatus 123 SControl 300)'),
      t(1.356004, 'sd 0:0:0:0: [sda] 976773168 512-byte logical blocks: (500 GB/466 GiB)'),
      t(1.379522, ' sda: sda1'),
      t(1.380134, 'sd 0:0:0:0: [sda] Attached SCSI disk'),
      t(1.524780, 'e1000e 0000:00:19.0 eth0: Intel(R) PRO/1000 Network Connection'),
      t(1.799476, 'ath9k 0000:03:00.0 phy0: Atheros AR9280 Rev:2 mem=0xffffc90000a00000, irq=17'),
      t(1.825330, 'Freeing unused kernel memory: 1356K (ffffffff81d2a000 - ffffffff81e7d000)'),
      260,
      'Loading, please wait...', // initramfs-tools init
    ], 55);
    screen.cursor = false;
    await Promise.race([trisquelArt, wait(4000)]);
    await wait(420);

    // The initramfs starts Plymouth, and cryptroot asks for the disk passphrase
    // through it. Once the disk unlocks, Crash Override plays before the desktop.
    const splash = trisquelSplash();
    await wait(700);
    await splashPassword(splash);
    if (await playHackersBoot()) return;
    // Missing/blocked video: preserve the normal Trisquel splash and completion.
    await wait(5200);
    splash.state.quit = true; // quit_callback (): the logo returns to full opacity
    invalidate();
    await wait(300);
  }

  /* ---------- Trisquel 7 splash: Plymouth's "trisquel-logo" script theme ---------- */

  // helpers/DATA/plymouth/script.script (Trisquel package-helpers, belenos): the
  // background is scaled to the screen; the logo is centred at two thirds of
  // the height; each of Plymouth's 50 refreshes a second advances its opacity
  // along a cosine between 0.3 and 1 (0.25 Hz), except while a password is asked.
  function trisquelSplash() {
    const art = screen.trisquel || {};
    const step = ((2 * 3.14) / 50) * 0.25; // logo.opacity_angle per refresh
    const state = { status: 'normal', angle: 0, bullets: 0, dialog: false, quit: false, clock: performance.now() };
    const draw = (image, x, y) => ctx.drawImage(image, Math.trunc(x), Math.trunc(y));
    const phase = setPhase({
      font: fonts.vga,
      build() {},
      paint() {
        const { fbW, fbH } = screen;
        const refreshes = Math.floor((performance.now() - state.clock) / 20);
        if (refreshes > 0) {
          state.clock += refreshes * 20;
          if (state.status === 'normal' && !state.quit) state.angle += refreshes * step;
        }
        ctx.imageSmoothingEnabled = true;
        if (art.background) {
          // Plymouth stretches it to the screen; on a tall phone that squashes it
          // badly, so keep its proportions and crop the sides instead (cover).
          const bw = art.background.width, bh = art.background.height;
          const k = Math.max(fbW / bw, fbH / bh);
          ctx.drawImage(art.background, (fbW - bw * k) / 2, (fbH - bh * k) / 2, bw * k, bh * k);
        }
        if (art.logo) {
          ctx.globalAlpha = state.quit ? 1 : ((Math.cos(state.angle) + 1) / 2) * (1 - 0.3) + 0.3;
          draw(art.logo, fbW / 2 - art.logo.width / 2, (fbH / 3) * 2 - art.logo.height / 2);
          ctx.globalAlpha = 1;
        }
        const { box, lock, entry, bullet } = art;
        if (state.dialog && box && lock && entry && bullet) { // dialog_setup ()
          const bx = fbW / 2 - box.width / 2;
          const by = fbH / 2 - box.height / 2;
          const lx = bx + box.width / 2 - (lock.width + entry.width) / 2;
          const ex = lx + lock.width;
          const ey = by + box.height / 2 - entry.height / 2;
          draw(box, bx, by);
          draw(lock, lx, by + box.height / 2 - lock.height / 2);
          draw(entry, ex, ey);
          // Only the simulated character count is kept. Fit the whole phrase
          // in the original Plymouth entry and clip any extra manual input.
          const pitch = 6;
          const visible = Math.min(state.bullets, Math.floor((entry.width - 8) / pitch));
          for (let i = 0; i < visible; i++) {
            ctx.drawImage(bullet, Math.trunc(ex + 4 + i * pitch), Math.trunc(ey + entry.height / 2 - 2.5), 5, 5);
          }
        }
        invalidate(); // Plymouth keeps refreshing
      },
    });
    phase.state = state;
    return phase;
  }

  /* ---------- The keyboard ---------- */

  // Recordings of real Cherry MX switches (assets/keyboard/SOURCES.md), one every
  // 0.2 s: five MX Blue presses, a release, then Enter down and up. Browsers only
  // allow sound once the visitor has pressed or clicked something.
  const KEY_SLOT = .2;
  const keyFile = fetch('assets/keyboard/cherry-mx.mp3').then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  let keyAudio = null;
  let keyTape = null;
  let lastKey = -1;
  function wakeKeyboard() {
    if (!bootSoundEnabled) return;
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      if (!keyAudio) {
        keyAudio = new Context();
        keyFile.then(data => data && keyAudio.decodeAudioData(data)).then(tape => { keyTape = tape; }).catch(() => {});
      }
      if (keyAudio.state === 'suspended') keyAudio.resume().catch(() => {});
    } catch { keyAudio = null; }
  }
  function playKey(slot, delay, level, rate) {
    const source = keyAudio.createBufferSource(), gain = keyAudio.createGain();
    source.buffer = keyTape;
    source.playbackRate.value = rate;
    gain.gain.value = level;
    source.connect(gain).connect(keyAudio.destination);
    source.start(keyAudio.currentTime + delay, slot * KEY_SLOT, KEY_SLOT * .9);
  }
  function keyClack(enter = false) {
    // Never queue sounds on a sleeping context: they'd all go off at once later.
    if (!keyTape || !keyAudio || keyAudio.state !== 'running') return;
    if (enter) { playKey(6, 0, .75, 1); playKey(7, .1, .5, 1); return; }
    let slot = Math.floor(Math.random() * 5);
    if (slot === lastKey) slot = (slot + 1) % 5;
    lastKey = slot;
    const rate = .93 + Math.random() * .14; // every key on a board sounds a little different
    playKey(slot, 0, .42 + Math.random() * .18, rate);
    playKey(5, .055 + Math.random() * .03, .4, rate);
  }

  // cryptroot's "Please unlock disk" through Plymouth: one bullet per key, Enter
  // unlocks. Visitors may type; otherwise it is typed for them.
  function splashPassword(splash, length = 32) {
    const state = splash.state;
    state.status = 'password';
    state.dialog = true;
    state.bullets = 0;
    return cancellable((done, job) => {
      let typed = false;
      const submit = () => {
        keyClack(true); // Enter
        input.key = null;
        input.tap = null;
        state.dialog = false; // display_normal_callback (): the dialog fades out
        state.status = 'normal';
        done();
      };
      input.escape = null;
      wakeKeyboard();
      // Someone who has typed this passphrase a thousand times: quick bursts, with the
      // odd hesitation. Any faster than this and the clicks blur into a buzz.
      const type = () => {
        if (state.bullets >= length) { job.timer = setTimeout(submit, 260); return; }
        state.bullets += 1;
        keyClack();
        job.timer = setTimeout(type, 55 + Math.random() * 50 + (Math.random() < .14 ? 70 + Math.random() * 60 : 0));
      };
      job.timer = setTimeout(type, 900);
      input.key = event => {
        if (!typed) { typed = true; clearTimeout(job.timer); state.bullets = 0; }
        wakeKeyboard();
        if (event.key === 'Enter') { submit(); return true; }
        if (event.key === 'Backspace') state.bullets = Math.max(0, state.bullets - 1);
        else if (event.key.length === 1) state.bullets += 1;
        if (event.key === 'Backspace' || event.key.length === 1) keyClack();
        clearTimeout(job.timer);
        job.timer = setTimeout(submit, 6000);
        return true;
      };
      input.tap = submit;
    });
  }

  /* ---------- Input ---------- */

  function onKey(event) {
    if (finished) return;
    if ((event.target === skipButton || event.target?.closest?.('.libreboot-sound-choice button')) && (event.key === 'Enter' || event.key === ' ')) return;
    if (event.key === 'Escape') {
      // Nested GRUB menus go back on Esc, as their help text says; elsewhere Esc skips.
      event.preventDefault();
      event.stopPropagation();
      if (input.escape) input.escape(); else finish(true);
      return;
    }
    if (event.key === 'Tab') return; // keep the Skip button reachable
    wakeKeyboard(); // after Esc: starting audio can stall, and skipping mustn't wait for it
    if (input.key && input.key(event)) { event.preventDefault(); event.stopPropagation(); return; }
    if (event.key.length === 1 || event.key.startsWith('Arrow') || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
    }
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', onResize);
  skipButton.addEventListener('click', () => finish(true));
  canvas.addEventListener('pointerup', event => {
    wakeKeyboard();
    if (!input.tap || !screen.term) return;
    const box = canvas.getBoundingClientRect();
    const fx = (event.clientX - box.left) * (screen.fbW / box.width);
    const fy = (event.clientY - box.top) * (screen.fbH / box.height);
    input.tap(Math.floor(fx / screen.term.font.cellW), Math.floor(fy / screen.term.font.cellH));
  });

  /* ---------- Start ---------- */

  function loadImage(src) {
    return new Promise(resolve => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null); // GRUB simply runs without a background
      image.src = src;
    });
  }

  measure();
  invalidate();
  const trisquelArt = Promise.all(['background.webp', 'trisquel_logo.png', 'box.png', 'lock.png', 'entry.png', 'bullet.png']
    .map(name => loadImage(`${TRISQUEL}${name}`)))
    .then(([background, logo, box, lock, entry, bullet]) => { screen.trisquel = { background, logo, box, lock, entry, bullet }; });
  const assets = Promise.all([
    fetch(`${ASSETS}boot-fonts.json?v=20261220`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    loadImage(`${ASSETS}gnulove.jpg`),
  ]);
  Promise.all([assets, wait(900), chooseBootSound()])
    .then(([[fontData, image]]) => {
      fonts = { grub: grubFont(fontData.grub), vga: vgaFont(fontData.vga) };
      screen.image = image;
      return librebootMenu();
    })
    .then(() => finish(false))
    .catch(error => {
      if (error === STOPPED) return;
      console.warn('Libreboot boot screen stopped:', error);
      finish(true);
    });
})();
