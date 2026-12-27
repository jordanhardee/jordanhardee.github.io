// Display Properties uses the same renderer for the CRT and the idle desktop.
(function () {
  'use strict';
  const IDLE_MS = 5 * 60 * 1000;
  const effect = document.getElementById('cp-effect');
  const monitor = document.getElementById('cp-monitor');
  let lastActivity = Date.now();
  let overlay;
  let stopMonitor;
  let stopFull;
  const frames = {
    plumbing: ['pipes', '__xpApplyPipeSettings'],
    text: ['text3d', '__xpApplyText3DSettings'],
    objects: ['flyingobjects', '__xpApplyFlyingSettings'],
  };
  const logo = new Image();
  logo.src = 'assets/era/logon.png';

  function mount(host, name, options = {}) {
    if (name === 'random') {
      const pool = [...effect.options].map(option => option.value).filter(value => !['random','none','blank'].includes(value));
      name = pool[Math.floor(Math.random() * pool.length)];
    }
    const kind = name.replace(/^98-/, '');
    const settings = { ...options };
    if (name === '98-plumbing') Object.assign(settings, {multiple:true, joint:options.joint || 'mixed'});
    if (name === '98-text' && !settings.text) settings.text = 'Windows 98';
    if (name === '98-flower') settings.cycle = true;
    if (name === '98-warp') settings.density = 90;
    const preview = host === monitor;
    host.replaceChildren();
    host.classList.toggle('dp-wall', name === 'none');
    if (name === 'none' || name === 'blank') return () => {};
    // The original Windows 95/98 visual assets and OpenGL-style behavior are
    // reproduced by ibid-11962's hosted WebGL recreation. Keep the existing
    // local software renderer as a fallback on devices without WebGL.
    if (kind === 'maze' && webglAvailable() && !options.localMaze) {
      const frame = document.createElement('iframe');
      frame.title = 'Windows 95/98 3D Maze';
      frame.tabIndex = -1;
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      frame.setAttribute('referrerpolicy', 'no-referrer');
      frame.setAttribute('aria-hidden', 'true');
      Object.assign(frame.style, { display: 'block', width: '100%', height: '100%', border: '0', pointerEvents: 'none' });
      let fallback = null;
      frame.onerror = () => { if (frame.isConnected) fallback = mount(host, name, { ...options, localMaze: true }); };
      frame.src = 'https://ibid-11962.github.io/Windows-95-3D-Maze-Screensaver/maze.html';
      host.append(frame);
      return () => { frame.onerror = null; frame.remove(); fallback?.(); };
    }
    if (Object.hasOwn(frames,kind) && webglAvailable()) {
      const [folder,apply] = frames[kind];
      const frame = document.createElement('iframe');
      frame.title = effect.selectedOptions[0].text;
      frame.tabIndex = -1;
      frame.onload = () => frame.contentWindow[apply]?.(settings);
      frame.src = 'assets/era/' + folder + '/index.html#%7B%22hideUI%22%3Atrue%7D';
      host.append(frame);
      return () => frame.remove();
    }

    const canvas = document.createElement('canvas');
    host.append(canvas);
    const ctx = canvas.getContext('2d');
    let w, h, step, frame;
    function size() {
      w = canvas.width = preview ? 1024 : host.clientWidth;
      h = canvas.height = preview ? 768 : host.clientHeight;
      const create = window.XPSavers?.[kind];
      if (create) {
        const saver = create(w, h, settings);
        step = dt => saver.frame(ctx, dt);
      } else step = (savers[kind] || savers.xp)(ctx, () => w, () => h);
    }
    size();
    // The era savers load on first use (js/lazy-apps.js); until then the
    // built-in one shows, then it switches over.
    if (!window.XPSavers?.[kind] && !savers[kind] && window.XPLazy) {
      window.XPLazy.ensure('savers')?.then(() => { if (canvas.isConnected) size(); }, () => {});
    }
    const observer = new ResizeObserver(size);
    observer.observe(host);
    let previous = performance.now();
    function tick(now) {
      const dt = (now - previous) / 1000;
      if (!preview || dt >= .032) {
        step(Math.min(.1, dt), now / 1000);
        previous = now;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); canvas.remove(); };
  }
  let webgl;
  function webglAvailable() {
    if (webgl === undefined) {
      const context = document.createElement('canvas').getContext('webgl');
      webgl = !!context;
      context?.getExtension('WEBGL_lose_context')?.loseContext();
    }
    return webgl;
  }
  let current;
  function updateMonitor() {
    stopMonitor?.();
    stopMonitor = current?.active && !overlay ? mount(monitor, current.kind, current.options) : null;
  }
  document.addEventListener('xp:monitor', ({detail}) => { current = detail; updateMonitor(); });
  function finish() {
    if (!overlay) return;
    stopFull?.();
    overlay.close();
    overlay.remove();
    overlay = null;
    document.removeEventListener('keydown', wake, true);
    lastActivity = Date.now();
    updateMonitor();
  }
  function wake(event) {
    event.preventDefault();
    event.stopPropagation();
    finish();
  }
  const aquariumViewActive = () => document.documentElement.classList.contains('aquarium-view');
  document.addEventListener('aquarium:view', () => {
    lastActivity = Date.now();
    if (aquariumViewActive()) finish();
  });
  function start(name, options) {
    if (overlay || aquariumViewActive() || name === 'none') return;
    overlay = document.createElement('dialog');
    overlay.className = 'xp-screensaver';
    overlay.dataset.saver = name;
    overlay.setAttribute('aria-label', 'Screen saver. Click or press a key to return.');
    document.body.append(overlay);
    overlay.showModal();
    updateMonitor();
    stopFull = mount(overlay, name, options);
    overlay.onclick = wake;
    overlay.oncancel = wake;
    document.addEventListener('keydown', wake, true);
  }
  document.addEventListener('xp:preview-saver', ({detail}) => start(effect.value, detail?.options));
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(type => window.addEventListener(type, () => {
    lastActivity = Date.now();
  }, {capture:true,passive:true}));
  window.setInterval(() => {
    const {kind,minutes,options} = window.xpSaverSettings();
    if (overlay || aquariumViewActive() || document.hidden || document.fullscreenElement || document.querySelector('dialog[open],.media-body.is-playing,html.libreboot-booting,#xp-session-screen:not([hidden])')) return;
    if (Date.now() - lastActivity < (minutes * 60000 || IDLE_MS)) return;
    if (![...document.querySelectorAll('video')].some(v => !v.paused && !v.ended)) start(kind,options);
  }, 5000);
  const savers = {
    xp(ctx, w, h) {
      let elapsed = 10;
      return dt => {
        elapsed += dt;
        if (elapsed < 10 || !logo.naturalWidth) return;
        elapsed = 0;
        const width = Math.min(w(), logo.naturalWidth);
        const height = width * logo.naturalHeight / logo.naturalWidth;
        ctx.fillStyle = 'black';
        ctx.fillRect(0,0,w(),h());
        ctx.drawImage(logo,Math.floor(Math.random() * (w()-width)),Math.floor(Math.random() * (h()-height)),width,height);
      };
    },
    flying(ctx, w, h) {
      // The old Flying Windows glyph had a checkered tail and four panes.
      const logos = ['#f33','#38f','#3f4','#ff2','#3ff','#f4f','#fff'].map(color => {
        const tile = document.createElement('canvas');
        tile.width = 48;
        tile.height = 40;
        const c = tile.getContext('2d');
        c.fillStyle = color;
        c.transform(1, 0, -.22, 1, 8, 0);
        for (let x = 0; x < 8; x++) {
          for (let y = 0; y < 7; y++) {
            if (x >= 3 && x !== 3 && x !== 5 && x !== 7 && y !== 0 && y !== 3 && y !== 6) continue;
            c.fillRect(x * 5, 3 + y * 4.5 + 2 * Math.sin(x * .9), Math.min(5, 2 + x), x < 3 ? 3 : 5);
          }
        }
        return tile;
      });
      const stars = Array.from({ length: 100 }, (_, i) => ({
        x: Math.random() - .5, y: Math.random() - .5, z: Math.random(), tile: logos[i % logos.length],
      }));
      return dt => {
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, w(), h());
        for (const star of stars) {
          star.z -= dt * .23;
          const x = w() * (.5 + star.x / star.z);
          const y = h() * (.5 + star.y / star.z);
          const size = 9 / star.z;
          if (star.z < .04 || x < -size || x > w() || y < -size || y > h()) {
            star.x = Math.random() - .5;
            star.y = Math.random() - .5;
            star.z = 1;
          } else ctx.drawImage(star.tile, x, y, size, size * .83);
        }
      };
    },
    bounce(ctx, w, h) {
      const text = 'JordanHardee.com';
      const colors = ['#ff3b3b', '#3b8cff', '#ffd23b', '#38d55b', '#ff62e0', '#4ff0ff'];
      let x = Math.random() * 200 + 40;
      let y = Math.random() * 200 + 60;
      let vx = 150;
      let vy = 110;
      let c = 0;
      return dt => {
        const W = w();
        const H = h();
        const size = Math.max(26, Math.min(64, W / 16));
        ctx.font = `${size}px Mario, Tahoma, sans-serif`;
        const tw = ctx.measureText(text).width;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);
        x += vx * dt;
        y += vy * dt;
        if (x < 0 || x + tw > W) { vx *= -1; x = Math.max(0, Math.min(W - tw, x)); c = (c + 1) % colors.length; }
        if (y - size < 0 || y + size * .25 > H) { vy *= -1; y = Math.max(size, Math.min(H - size * .25, y)); c = (c + 1) % colors.length; }
        ctx.fillStyle = colors[c];
        ctx.shadowColor = colors[c];
        ctx.shadowBlur = 18;
        ctx.fillText(text, x, y);
        ctx.shadowBlur = 0;
      };
    },
  };

  const preview = new URLSearchParams(window.location.search).get('screensaver');
  if ([...effect.options].some(item => item.value === preview)) window.setTimeout(() => start(preview), 800);
})();
