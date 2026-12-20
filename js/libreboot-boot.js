// Libreboot boot screen: a 2016 Libreboot ThinkPad boots jordanhardee.com.
//
// Recreated from the sources, not from screenshots:
// * Libreboot r20160907 (libreboot.git): the GRUB payload's grub.cfg menu,
//   gnulove.jpg background, dejavusansmono.pf2 font, and Libreboot's GRUB
//   patches ("FREE AS IN FREEDOM" header; John Lane's cryptomount patches).
// * GRUB 2.02~beta3 at 7f2a856 (the revision Libreboot built): menu geometry
//   from grub-core/normal/menu_text.c, colours from term.h and video_fb.c,
//   cell size and glyph placement from term/gfxterm.c, black-as-transparent
//   over the background, "Booting `...'" and the LUKS passphrase strings.
// * Linux v4.7: the VGA 8x16 console font and default console palette.
// The head of index.html decides whether to boot (first visit, ?boot, or
// Restart); this script draws it on one canvas and then reveals the site.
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
  const GRUB_GRAY = '#a8a8a8'; // grub_video_fbstd_colors[7], light gray
  const GRUB_BLACK = '#000000';
  const VGA = { gray: '#aaaaaa', green: '#55ff55', magenta: '#ff55ff', white: '#ffffff' }; // Linux vt palette
  const OS = 'JordanHardee.com GNU/Linux-libre';
  const LUKS_UUID = '5b1e9d42-7c3a-4f6e-9a2d-c08e71f4b3a6';
  const STOPPED = Symbol('stopped');

  // resources/grub/config/menuentries/common.cfg, Libreboot r20160907.
  const LIBREBOOT_MENU = [
    { title: 'Load Operating System (incl. fully encrypted disks)  [o]', key: 'o', action: 'boot' },
    { title: 'Search ISOLINUX menu (AHCI)  [a]', key: 'a', action: 'search' },
    { title: 'Search ISOLINUX menu (USB)  [u]', key: 'u', action: 'search' },
    { title: 'Search ISOLINUX menu (CD/DVD)  [d]', key: 'd', action: 'search' },
    { title: 'Load test configuration (grubtest.cfg) inside of CBFS  [t]', key: 't', action: 'grubtest' },
    { title: 'Search for GRUB2 configuration on external media  [s]', key: 's', action: 'search' },
    { title: 'Poweroff  [p]', key: 'p', action: 'poweroff' },
    { title: 'Reboot  [r]', key: 'r', action: 'reboot' },
  ];
  // What grub-mkconfig 2.02 writes to the encrypted disk's /boot/grub/grub.cfg.
  const OS_MENU = [
    { title: OS, action: 'linux' },
    { title: `Advanced options for ${OS}`, action: 'advanced' },
  ];
  const OS_ADVANCED = [
    { title: `${OS}, with Linux linux-libre`, action: 'linux' },
    { title: `${OS}, with Linux linux-libre (fallback initramfs)`, action: 'linux' },
  ];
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
    for (const job of pending) { clearTimeout(job.timer); clearInterval(job.interval); job.reject(STOPPED); }
    pending.clear();
    clearInterval(blinkTimer);
    try { window.localStorage.setItem(SEEN_KEY, '1'); } catch { /* Private modes may refuse; it simply boots again. */ }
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
        resolve(value);
      }, job);
    });
  }
  const wait = ms => cancellable((done, job) => { job.timer = setTimeout(done, ms); });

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

  function drawMenu(term, entries, state, nested) {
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
    if (g.border) {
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
      term.color(highlight ? GRUB_BLACK : GRUB_GRAY, highlight ? GRUB_GRAY : null);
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
  function runMenu(entries, { timeout = -1, nested = false, hotkeys = false } = {}) {
    const state = { selected: 0, first: 0, timeout };
    const phase = setPhase({ font: fonts.grub, background: true, build: term => drawMenu(term, entries, state, nested) });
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

  // grub_password_get (): nothing is echoed. Visitors may type their own;
  // otherwise the passphrase is "typed" for them after a moment.
  function passphrase(auto = 1900) {
    screen.cursor = true;
    invalidate();
    return cancellable((done, job) => {
      const submit = () => { input.key = null; input.tap = null; done(); };
      input.escape = null;
      job.timer = setTimeout(submit, auto);
      input.key = event => {
        if (event.key === 'Enter') { submit(); return true; }
        if (event.key.length === 1 || event.key === 'Backspace') {
          clearTimeout(job.timer);
          job.timer = setTimeout(submit, 6000);
        }
        return true;
      };
      input.tap = submit;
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

  async function loadOperatingSystem(entry, auto) {
    const grub = grubConsole(entry, auto);
    await wait(900); // no grub.cfg on unencrypted ahci/ata devices
    grub.print('Attempting to decrypt master key...\n');
    grub.print(`Enter passphrase for ahci0,msdos1 (${LUKS_UUID}): `);
    await passphrase();
    grub.print('\n');
    await wait(1500); // PBKDF2 on a Core 2 Duo
    grub.print('Slot 0 opened\n');
    await wait(450);

    // search_grub crypto finds the distribution's grub.cfg and runs it with configfile.
    let menu = OS_MENU;
    for (;;) {
      const choice = await runMenu(menu, { timeout: menu === OS_MENU ? 3 : -1, nested: true });
      if (choice.back) {
        if (menu === OS_MENU) return false;
        menu = OS_MENU;
        continue;
      }
      const picked = menu[choice.index];
      if (picked.action === 'advanced') { menu = OS_ADVANCED; continue; }
      await bootLinux(picked, choice.auto);
      return true;
    }
  }

  async function bootLinux(entry, auto) {
    const grub = grubConsole(entry, auto);
    grub.print('Loading Linux linux-libre ...\n'); // util/grub.d/10_linux.in
    await wait(450);
    grub.print('Loading initial ramdisk ...\n');
    await wait(1100); // gfxpayload=keep: GRUB's picture stays up until i915 takes over
    screen.cursor = false;
    screen.phase = null;
    invalidate();
    await wait(380);

    const linux = textPhase(fonts.vga, { blink: true, fg: VGA.gray });
    screen.cursor = true;
    const t = (time, text) => `[${time.toFixed(6).padStart(12)}] ${text}`;
    const fb = () => `${screen.term.cols}x${screen.term.rows}`;
    await linux.lines([
      t(0, 'Linux version 4.7.2-gnu-1 (builduser@parabola) (gcc version 6.1.1 20160802 (GCC) ) #1 SMP PREEMPT Tue Aug 23 18:23:04 UTC 2016'),
      t(0, 'Command line: BOOT_IMAGE=/boot/vmlinuz-linux-libre root=/dev/mapper/cryptroot rw cryptdevice=/dev/sda1:cryptroot'),
      t(0, 'x86/fpu: Legacy x87 FPU detected.'),
      t(0, 'e820: BIOS-provided physical RAM map:'),
      t(0, 'BIOS-e820: [mem 0x0000000000000000-0x000000000009ffff] usable'),
      t(0, 'BIOS-e820: [mem 0x0000000000100000-0x00000000bf69ffff] usable'),
      t(0, 'NX (Execute Disable) protection: active'),
      t(0, 'DMI: LENOVO ThinkPad X200/ThinkPad X200, BIOS CBET4000 libreboot 09/07/2016'),
      t(0, 'Memory: 7954220K/8174852K available (5976K kernel code, 1014K rwdata, 1828K rodata)'),
      t(0.012000, 'Calibrating delay loop (skipped), value calculated using timer frequency.. 4788.09 BogoMIPS'),
      t(0.064512, 'smpboot: CPU0: Intel(R) Core(TM)2 Duo CPU     P8600  @ 2.40GHz (family: 0x6, model: 0x17)'),
      t(0.071339, 'x86: Booted up 1 node, 2 CPUs'),
      t(0.102718, 'ACPI: Interpreter enabled'),
      t(0.402113, 'ACPI: AC Adapter [AC] (on-line)'),
      t(0.461278, 'Serial: 8250/16550 driver, 32 ports, IRQ sharing disabled'),
      t(0.582950, '[drm] Initialized i915 1.6.0 20160425 for 0000:00:02.0 on minor 0'),
      t(0.711204, 'fbcon: inteldrmfb (fb0) is primary device'),
      t(0.857731, `Console: switching to colour frame buffer device ${fb()}`),
      t(0.881469, 'i915 0000:00:02.0: fb0: inteldrmfb frame buffer device'),
      t(1.024587, 'ahci 0000:00:1f.2: AHCI 0001.0200 32 slots 4 ports 3 Gbps 0x3 impl SATA mode'),
      t(1.338210, 'ata1: SATA link up 3.0 Gbps (SStatus 123 SControl 300)'),
      t(1.341127, 'ata1.00: ATA-8: ST9500325AS, 0002SDM1, max UDMA/133'),
      t(1.356004, 'sd 0:0:0:0: [sda] 976773168 512-byte logical blocks: (500 GB/466 GiB)'),
      t(1.379522, ' sda: sda1'),
      t(1.380134, 'sd 0:0:0:0: [sda] Attached SCSI disk'),
      t(1.524780, 'e1000e 0000:00:19.0 eth0: Intel(R) PRO/1000 Network Connection'),
      t(1.743118, 'thinkpad_acpi: ThinkPad ACPI Extras v0.25'),
      t(1.799476, 'ath9k 0000:03:00.0 phy0: Atheros AR9280 Rev:2 mem=0xffffc90000a00000, irq=17'),
      t(1.825330, 'Freeing unused kernel memory: 1244K (ffffffff81907000 - ffffffff81a3e000)'),
      260,
      ':: running early hook [udev]',
      'starting version 231',
      ':: running hook [udev]',
      ':: Triggering uevents...',
      ':: running hook [encrypt]',
      'A password is required to access the cryptroot volume:',
    ], 55);
    linux.print('Enter passphrase for /dev/sda1: ');
    await passphrase(1700);
    linux.print('\n');
    await wait(900);
    await linux.lines([
      ":: performing fsck on '/dev/mapper/cryptroot'",
      '/dev/mapper/cryptroot: clean, 312455/7798784 files, 6014388/31190016 blocks',
      ":: mounting '/dev/mapper/cryptroot' on real root",
      t(6.912345, 'EXT4-fs (dm-0): mounted filesystem with ordered data mode. Opts: (null)'),
      ':: running cleanup hook [udev]',
      '',
      [['Welcome to ', VGA.gray], [OS, VGA.magenta], ['!', VGA.gray]],
      '',
    ], 130);
    const ok = text => [['[', VGA.gray], ['  OK  ', VGA.green], [`] ${text}`, VGA.gray]];
    await linux.lines([
      ok('Reached target Encrypted Volumes.'),
      ok('Created slice System Slice.'),
      ok('Listening on Journal Socket.'),
      '         Mounting Temporary Directory...',
      ok('Started Remount Root and Kernel File Systems.'),
      ok('Mounted Temporary Directory.'),
      ok('Started Journal Service.'),
      ok('Reached target Local File Systems.'),
      ok('Started udev Kernel Device Manager.'),
      ok('Found device ST9500325AS 1.'),
      ok('Started Network Manager.'),
      ok('Reached target Network.'),
      ok('Reached target Multi-User System.'),
      '         Starting XP Desktop for jordanhardee.com...',
      320,
      ok('Started XP Desktop for jordanhardee.com.'),
    ], 95);
    screen.cursor = false;
    await wait(650);
  }

  /* ---------- Input ---------- */

  function onKey(event) {
    if (finished) return;
    if (event.target === skipButton && (event.key === 'Enter' || event.key === ' ')) return;
    if (event.key === 'Escape') {
      // Nested GRUB menus go back on Esc, as their help text says; elsewhere Esc skips.
      event.preventDefault();
      event.stopPropagation();
      if (input.escape) input.escape(); else finish(true);
      return;
    }
    if (event.key === 'Tab') return; // keep the Skip button reachable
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
  const assets = Promise.all([
    fetch(`${ASSETS}boot-fonts.json?v=20261220`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    loadImage(`${ASSETS}gnulove.jpg`),
  ]);
  Promise.all([assets, wait(900)])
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
