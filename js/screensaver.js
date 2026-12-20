// Screensavers in the spirit of Windows 98 SE / XP: after 5 minutes with no clicks,
// key presses, scrolling or taps, one takes over the screen. Moving the mouse does
// not count as activity and does not dismiss it; a click or a key press does.
// These are original takes on the classic effects (no Windows logos).
// Add ?screensaver (or ?screensaver=plumbing|warp|lines|bounce) to preview one.
(function () {
  'use strict';

  const IDLE_MS = 5 * 60 * 1000;
  const SAVERS = ['plumbing', 'warp', 'lines', 'bounce'];
  let lastActivity = Date.now();
  let overlay = null;
  let frame = 0;
  let dismissTimer = 0;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function busy() {
    if (document.hidden || document.fullscreenElement) return true;
    if (document.documentElement.classList.contains('libreboot-booting')) return true;
    const session = document.getElementById('xp-session-screen');
    if (session && !session.hidden) return true;
    return [...document.querySelectorAll('video')].some(v => !v.paused && !v.ended);
  }

  function activity() {
    lastActivity = Date.now();
  }
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(type => window.addEventListener(type, activity, { capture: true, passive: true }));

  window.setInterval(() => {
    if (!overlay && Date.now() - lastActivity >= IDLE_MS && !busy()) start();
  }, 5000);

  function start(name) {
    if (overlay) return;
    const kind = SAVERS.includes(name) ? name : SAVERS[Math.floor(Math.random() * SAVERS.length)];
    overlay = document.createElement('div');
    overlay.className = 'xp-screensaver';
    overlay.dataset.saver = kind;
    overlay.setAttribute('role', 'presentation');
    overlay.setAttribute('aria-label', 'Screensaver: click or press a key to return');
    const canvas = document.createElement('canvas');
    overlay.append(canvas);
    document.body.append(overlay);
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 1;
    let H = 1;
    function size() {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
    }
    size();
    window.addEventListener('resize', size);
    overlay._cleanup = () => window.removeEventListener('resize', size);
    const step = savers[kind](ctx, () => W, () => H);
    let prev = performance.now();
    function loop(now) {
      const dt = Math.min(.05, (now - prev) / 1000);
      prev = now;
      step(dt * (reducedMotion ? .25 : 1), now / 1000);
      frame = requestAnimationFrame(loop);
    }
    frame = requestAnimationFrame(loop);
    overlay.addEventListener('pointerdown', dismiss, true);
    overlay.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); finish(); }, true);
    document.addEventListener('keydown', onKey, true);
  }

  function onKey(event) {
    if (!overlay) return;
    event.preventDefault();
    event.stopPropagation();
    finish();
  }

  // Keep the overlay until the click completes, so the click that wakes the
  // screen doesn't also press whatever is underneath it.
  function dismiss(event) {
    event.preventDefault();
    event.stopPropagation();
    overlay?.classList.add('is-leaving');
    window.clearTimeout(dismissTimer);
    dismissTimer = window.setTimeout(finish, 450);
  }

  function finish() {
    if (!overlay) return;
    window.clearTimeout(dismissTimer);
    cancelAnimationFrame(frame);
    overlay._cleanup?.();
    overlay.remove();
    overlay = null;
    document.removeEventListener('keydown', onKey, true);
    lastActivity = Date.now();
  }

  // ---------- The savers ----------
  const savers = {
    // Pipes growing through a 3D grid, shaded like plumbing.
    plumbing(ctx, w, h) {
      const N = { x: 14, y: 10, z: 10 };
      const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      let used = new Set();
      let pipe = null;
      let pipes = 0;
      let timer = 0;
      function project(p) {
        const W = w();
        const H = h();
        const cell = Math.min(W / N.x, H / N.y);
        const z = 1 / (1 + (p[2] - N.z / 2) * .06);
        return { x: W / 2 + (p[0] - N.x / 2 + .5) * cell * z, y: H / 2 + (p[1] - N.y / 2 + .5) * cell * z, r: cell * .22 * z };
      }
      function newPipe() {
        const hue = Math.floor(Math.random() * 360);
        const pos = [Math.floor(Math.random() * N.x), Math.floor(Math.random() * N.y), Math.floor(Math.random() * N.z)];
        used.add(pos.join());
        pipe = { pos, dir: dirs[Math.floor(Math.random() * 6)], hue, length: 0 };
        pipes += 1;
        const c = project(pos);
        ball(c, hue);
      }
      function ball(c, hue) {
        const g = ctx.createRadialGradient(c.x - c.r * .4, c.y - c.r * .4, c.r * .1, c.x, c.y, c.r * 1.5);
        g.addColorStop(0, `hsl(${hue}, 90%, 85%)`);
        g.addColorStop(.5, `hsl(${hue}, 85%, 50%)`);
        g.addColorStop(1, `hsl(${hue}, 80%, 18%)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r * 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
      function segment(a, b, hue) {
        ctx.lineCap = 'round';
        const layers = [[2.3, 18], [2, 35], [1.4, 52], [.7, 70], [.25, 90]];
        for (const [width, light] of layers) {
          ctx.strokeStyle = `hsl(${hue}, 85%, ${light}%)`;
          ctx.lineWidth = a.r * width;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      newPipe();
      return dt => {
        timer += dt;
        while (timer > .045) {
          timer -= .045;
          if (pipes > 7) {
            ctx.fillStyle = '#000';
            ctx.fillRect(0, 0, w(), h());
            used = new Set();
            pipes = 0;
            newPipe();
            continue;
          }
          const options = dirs.filter(d => {
            const n = pipe.pos.map((v, i) => v + d[i]);
            return n.every((v, i) => v >= 0 && v < [N.x, N.y, N.z][i]) && !used.has(n.join());
          });
          if (!options.length || pipe.length > 60) { newPipe(); continue; }
          let dir = pipe.dir;
          const canGoStraight = options.some(d => d.join() === dir.join());
          if (!canGoStraight || Math.random() < .25) {
            dir = options[Math.floor(Math.random() * options.length)];
            ball(project(pipe.pos), pipe.hue);
          }
          const next = pipe.pos.map((v, i) => v + dir[i]);
          segment(project(pipe.pos), project(next), pipe.hue);
          used.add(next.join());
          pipe = { ...pipe, pos: next, dir, length: pipe.length + 1 };
        }
      };
    },

    // Flying through a field of stars.
    warp(ctx, w, h) {
      const stars = Array.from({ length: 420 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }));
      return dt => {
        const W = w();
        const H = h();
        ctx.fillStyle = 'rgba(0, 0, 0, .45)';
        ctx.fillRect(0, 0, W, H);
        for (const s of stars) {
          const pz = s.z;
          s.z -= dt * .32;
          if (s.z <= .02) { s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; s.z = 1; continue; }
          const k = W * .5;
          const x1 = W / 2 + s.x / pz * k * .5;
          const y1 = H / 2 + s.y / pz * k * .5;
          const x2 = W / 2 + s.x / s.z * k * .5;
          const y2 = H / 2 + s.y / s.z * k * .5;
          const b = Math.min(1, (1 - s.z) * 1.4);
          ctx.strokeStyle = `rgba(255, 255, 255, ${b})`;
          ctx.lineWidth = .6 + (1 - s.z) * 2.4;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      };
    },

    // Two bouncing four-sided shapes leaving colored trails.
    lines(ctx, w, h) {
      function shape() {
        return {
          pts: Array.from({ length: 4 }, () => ({ x: Math.random() * w(), y: Math.random() * h(), vx: (Math.random() * 2 - 1) * 220, vy: (Math.random() * 2 - 1) * 220 })),
          trail: [], hue: Math.random() * 360,
        };
      }
      const shapes = [shape(), shape()];
      let acc = 0;
      return dt => {
        const W = w();
        const H = h();
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);
        acc += dt;
        for (const s of shapes) {
          for (const p of s.pts) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.x < 0 || p.x > W) { p.vx *= -1; p.x = Math.max(0, Math.min(W, p.x)); }
            if (p.y < 0 || p.y > H) { p.vy *= -1; p.y = Math.max(0, Math.min(H, p.y)); }
          }
          s.hue = (s.hue + dt * 25) % 360;
          if (acc > .035) s.trail.unshift(s.pts.map(p => ({ x: p.x, y: p.y })));
          s.trail.length = Math.min(s.trail.length, 9);
          s.trail.forEach((pts, i) => {
            ctx.strokeStyle = `hsla(${s.hue}, 100%, 60%, ${1 - i / 10})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            ctx.closePath();
            ctx.stroke();
          });
        }
        if (acc > .035) acc = 0;
      };
    },

    // The site's own name bouncing around, changing color on every wall.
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
  if (preview !== null) window.setTimeout(() => start(preview), 800);
})();
