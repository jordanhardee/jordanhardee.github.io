// A viewport-sized, transparent aquarium background. The original star
// wallpaper shows through the alpha of the fish and aquascape artwork.
(function () {
  const canvas = document.getElementById('site-aquarium-canvas');
  const context = canvas?.getContext('2d', { alpha: true });
  if (!canvas || !context) return;

  const plants = new Image();
  const sprites = new Image();
  const catfishSprites = new Image();
  // Solid plants: the stars and the falling kanji sit behind them, not through them.
  plants.src = 'assets/aquascape-solid.webp';
  sprites.src = 'assets/fish-atlas-clean.webp';
  catfishSprites.src = 'assets/catfish-atlas.webp';

  // Each cutout has its own crop, including whole noses, fins, and tails.
  const regions = [
    [45, 55, 500, 294], [555, 55, 485, 292], [1050, 55, 470, 290],
    [12, 360, 551, 278], [565, 345, 470, 295], [1045, 360, 482, 290],
    [35, 645, 520, 340], [563, 645, 481, 295], [1045, 665, 480, 283],
  ];
  const fish = [
    [.13, .21, .018, 0, 1.03], [.68, .14, -.014, 1, .91],
    [.87, .34, -.013, 2, .94], [.32, .62, .024, 3, 1.01],
    [.60, .46, -.019, 4, .96], [.25, .39, .015, 5, .92],
    [.79, .65, -.024, 6, 1.03], [.48, .73, .013, 7, 1.04],
    [.11, .76, .017, 8, .86], [.90, .18, -.020, 0, .71],
    [.40, .28, .016, 5, .76], [.73, .81, -.012, 3, .71],
  ].map(([x, y, vx, sprite, size], index) => ({
    x, y, vx, vy: 0, sprite, size, phase: index * 1.72,
    initial: { x, y, vx }, removed: false, flight: null, restock: null, pose: null,
  }));

  let scene = 'classic';
  document.addEventListener('aquarium:scene', event => {
    scene = event.detail;
    if (scene === 'off') {
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      resize();
      startLoop();
    }
  });

  let width = 1;
  let height = 1;
  let elapsed = 0;
  let previous = performance.now();
  let frame = 0;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stats = canvas.dataset || {};
  let drain = { stage: 0, progress: 0, level: 0, anchor: { x: .8, y: .7 }, outlet: { x: .8, y: .7 } };
  let catfishBlend = 0;
  let catfishTarget = 0;
  const pointer = { active: false, x: 0, y: 0, speed: 0, lastAt: 0 };

  function startLoop() {
    if (scene !== 'off' && !frame && !reducedMotion && !document.hidden && !(drain.stage === 5 && drain.progress >= 1)) {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  const CARRY = .3; // share of the emptying each fish spends being washed out
  // When the falling water reaches the gravel (the level eases in, like the
  // construction script's smoothstep), so every fish can be gone before then.
  function emptiesAt(anchorY) {
    for (let p = 0; p <= 1; p += .01) {
      const s = p * p * (3 - 2 * p);
      if (anchorY + (1.05 - anchorY) * s >= .88) return p;
    }
    return 1;
  }
  function updateSuction(f, dt = .033) {
    if (f.removed || !f.flight) return false;
    const flight = f.flight;
    if (drain.stage === 5) {
      // The whole front pane is gone and the water pours out over the bottom
      // edge, taking the fish with it. Each fish keeps swimming in the falling
      // water until the current catches it (lowest first), then it's swept
      // down and out with the flow: nose turned down by the current, carried
      // faster and faster, off the bottom of the screen while there's still
      // water. Nobody is left stuck on the dry gravel.
      if (drain.progress >= 1) { f.removed = true; f.pose = null; return true; }
      if (drain.progress < flight.delay) return false;
      const c = flight.carry ??= { x: f.x, y: f.y, at: flight.delay, side: (f.facing ?? (f.vx < 0 ? -1 : 1)) < 0 ? -1 : 1, drift: ((f.phase * 7.3) % 1 - .5) * .1 };
      const t = (drain.progress - c.at) / CARRY;
      if (t >= 1) { f.removed = true; f.pose = null; return true; }
      const ease = t * t; // the current speeds up as it pours over the edge
      const x = c.x + (c.side * .05 + c.drift) * t + Math.sin(t * 4 + f.phase) * .012 * (1 - t);
      const y = c.y + ease * (1.32 - c.y);
      // Heading of travel, and how far the current has turned him toward it.
      const heading = Math.atan2(2 * t * (1.32 - c.y) * height + 1, (c.side * .05 + c.drift) * width);
      const turned = Math.min(.8, t * 2.2);
      let toward = c.side > 0 ? heading : heading - Math.PI;
      toward = Math.atan2(Math.sin(toward), Math.cos(toward));
      f.pose = {
        x, y, mirror: c.side,
        rotation: toward * turned + Math.sin(elapsed * 2.6 + f.phase) * .12,
        scale: 1 + t * .18, // tipping out of the open front, toward you
        outflow: true,
      };
      return true;
    }
    const p = Math.max(0, Math.min(1, (drain.progress - flight.delay) / flight.duration));
    if (!p) return false;
    if (p >= 1) { f.removed = true; f.pose = null; return true; }
    if (!flight.start) flight.start = { x: f.x, y: f.y };
    const { x, y } = drain.outlet;
    if (p < .68) {
      const t = p / .68;
      const pull = Math.pow(t, 2.2);
      const swirl = Math.sin(t * 15 + f.phase) * t * (1 - t);
      f.pose = {
        x: flight.start.x + (x - flight.start.x) * pull + swirl * .065,
        y: flight.start.y + (y - flight.start.y) * pull + swirl * .035,
        rotation: Math.atan2((y - flight.start.y) * height, (x - flight.start.x) * width) + Math.sin(t * 10) * t * .7,
        scale: 1 - pull * .73, outflow: false,
      };
    } else {
      const t = (p - .68) / .32;
      f.pose = {
        x: x + Math.sin(t * 16 + f.phase) * .028,
        y: y + Math.pow(t, 1.3) * (1.25 - y),
        rotation: Math.PI / 2 + t * 7, scale: .27 + t * .2, outflow: true,
      };
    }
    return true;
  }

  // ---------- Tapping on the glass ----------
  // A click on the empty desktop is a tap on the aquarium glass. The nearest
  // fish takes it personally: a yellow "!" and a sharp piano ding, and he
  // charges the spot. Keep tapping and he bites the mouse pointer and drags it
  // off the screen while you tug back. (The real pointer is hidden and a
  // stand-in arrow is drawn in his mouth; it comes back a moment later.)
  const mouse = { x: 0, y: 0 };
  const grudge = { fish: null, taps: 0, lastTap: 0, bangAt: -10, target: null, heist: null };
  let audio = null;
  function sound() {
    if (!audio) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return null;
      audio = new Context();
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    return audio;
  }
  function knock() {
    const ac = sound();
    if (!ac) return;
    const now = ac.currentTime;
    const thud = ac.createOscillator();
    const thudGain = ac.createGain();
    thud.frequency.setValueAtTime(240, now);
    thud.frequency.exponentialRampToValueAtTime(90, now + .08);
    thudGain.gain.setValueAtTime(.35, now);
    thudGain.gain.exponentialRampToValueAtTime(.001, now + .12);
    thud.connect(thudGain).connect(ac.destination);
    thud.start(now); thud.stop(now + .13);
    const length = Math.floor(ac.sampleRate * .03);
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
    const click = ac.createBufferSource();
    const band = ac.createBiquadFilter();
    const clickGain = ac.createGain();
    band.type = 'bandpass'; band.frequency.value = 2600; band.Q.value = 2.5;
    clickGain.gain.value = .5;
    click.buffer = buffer;
    click.connect(band).connect(clickGain).connect(ac.destination);
    click.start(now);
  }
  function ding() {
    const ac = sound();
    if (!ac) return;
    const now = ac.currentTime;
    // A high piano key (C7) with a quick hammer attack and a ringing decay.
    for (const [freq, level] of [[2093, .22], [4186, .07], [6279, .03]]) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * (1 + (Math.random() - .5) * .002);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(level, now + .004);
      gain.gain.exponentialRampToValueAtTime(.0008, now + .9);
      osc.connect(gain).connect(ac.destination);
      osc.start(now); osc.stop(now + .95);
    }
  }

  // The stand-in pointer he carries off, made the first time a fish bites.
  let fakeCursor = null;
  function cursorArt() {
    if (fakeCursor) return fakeCursor;
    const style = document.createElement('style');
    // :root outranks the animated-cursor rule (html.cursorphreak-active body *).
    style.textContent = ':root.fish-has-cursor, :root.fish-has-cursor body, :root.fish-has-cursor body * { cursor: none !important; }'
      + '.fish-stolen-cursor { position: fixed; left: 0; top: 0; z-index: 2147483000; width: 22px; height: 32px; pointer-events: none; filter: drop-shadow(1px 1px 1px #0007); }'
      + 'img.fish-flung-cursor { position: fixed; left: 0; top: 0; z-index: 2147483001; width: 32px !important; height: 32px !important; max-width: none; margin: 0; padding: 0; border: 0; pointer-events: none; image-rendering: pixelated; filter: drop-shadow(1px 1px 1px #0007); }';
    document.head.append(style);
    fakeCursor = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    fakeCursor.setAttribute('viewBox', '0 0 22 32');
    fakeCursor.setAttribute('class', 'fish-stolen-cursor');
    fakeCursor.setAttribute('aria-hidden', 'true');
    fakeCursor.innerHTML = '<path d="M1 1v24l6-6 4 10 4-2-4-9h8z" fill="#fff" stroke="#000" stroke-width="1.5" stroke-linejoin="round"/>';
    fakeCursor.style.display = 'none';
    document.body.append(fakeCursor);
    return fakeCursor;
  }

  // The animated cursor (holiday or CursorPhreak pick) rides on top of the plain
  // arrow until he shakes it loose. Read live from the page's cursor variable,
  // so it keeps animating while it's in his mouth and while it falls.
  function animatedCursor() {
    const root = document.documentElement;
    if (!root.classList.contains('cursorphreak-active')) return null;
    const value = getComputedStyle(root).getPropertyValue('--cursorphreak-cursor');
    const match = /url\(\s*["']?([^"')]+)["']?\s*\)\s*(\d+)?\s*(\d+)?/.exec(value);
    return match ? { src: match[1], hx: +(match[2] || 0), hy: +(match[3] || 0) } : null;
  }
  let flung = null;
  function flungArt() {
    if (flung) return flung;
    cursorArt();
    flung = document.createElement('img');
    flung.className = 'fish-flung-cursor';
    flung.alt = '';
    flung.setAttribute('aria-hidden', 'true');
    flung.style.display = 'none';
    document.body.append(flung);
    return flung;
  }
  function placeFlung(cursor, x, y, angle) {
    const img = flungArt();
    if (img.getAttribute('src') !== cursor.src) img.src = cursor.src;
    img.style.display = '';
    img.style.transformOrigin = `${cursor.hx}px ${cursor.hy}px`;
    img.style.transform = `translate(${x - cursor.hx}px, ${y - cursor.hy}px) rotate(${angle}deg)`;
  }
  // Shaken loose: it flies off, tumbling, and falls off the bottom of the screen.
  let fall = null;
  function popOff(x, y, side, angle) {
    knock();
    fall = { x, y, vx: -side * (140 + Math.random() * 120), vy: -420, angle, spin: -side * (540 + Math.random() * 360), last: performance.now() };
    const step = nowMs => {
      if (!fall) return;
      const dt = Math.min(.05, (nowMs - fall.last) / 1000);
      fall.last = nowMs;
      fall.vy += 1700 * dt;
      fall.x += fall.vx * dt; fall.y += fall.vy * dt; fall.angle += fall.spin * dt;
      const cursor = animatedCursor() || fall.cursor;
      if (cursor) { fall.cursor = cursor; placeFlung(cursor, fall.x, fall.y, fall.angle); }
      if (fall.y > height + 80 || !cursor) { fall = null; flungArt().style.display = 'none'; return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Big cartoon jaws drawn over the fish's mouth: open = 0 shut .. 1 wide.
  function drawJaws(x, y, dir, size, open) {
    const L = size;
    const angle = open * .62;
    context.save();
    context.translate(x, y);
    context.scale(dir, 1);
    context.translate(-L * .82, 0); // hinge, behind the lips
    const tip = sgn => [Math.cos(sgn * angle) * L, Math.sin(sgn * angle) * L];
    if (open > .04) {
      const [ux, uy] = tip(-1), [lx, ly] = tip(1);
      context.fillStyle = '#3d0410';
      context.beginPath(); context.moveTo(0, 0); context.lineTo(ux, uy); context.quadraticCurveTo(L * 1.05, 0, lx, ly); context.closePath(); context.fill();
      context.fillStyle = '#b3213f'; // tongue
      context.beginPath(); context.ellipse(L * .45, Math.sin(angle) * L * .45, L * .3, L * .1 * open, 0, 0, Math.PI * 2); context.fill();
    }
    for (const sgn of [-1, 1]) { // upper jaw, then lower
      context.save();
      context.rotate(sgn * angle);
      context.fillStyle = '#d65a6f';
      context.strokeStyle = '#4a0d18';
      context.lineWidth = Math.max(1.5, L * .04);
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(L, 0);
      context.quadraticCurveTo(L * 1.02, sgn * L * .2, L * .8, sgn * L * .24);
      context.lineTo(0, sgn * L * .14);
      context.closePath();
      context.fill(); context.stroke();
      // Teeth: big white triangles along the jaw, pointing into the mouth.
      context.fillStyle = '#fffdf2';
      context.strokeStyle = '#6b6b6b';
      context.lineWidth = Math.max(1, L * .02);
      const count = 5, base = L * .15, height = L * (.2 + .06 * (sgn < 0));
      for (let i = 0; i < count; i++) {
        const x0 = L * .22 + i * (L * .72 / count) + (sgn > 0 ? base * .5 : 0);
        context.beginPath();
        context.moveTo(x0, 0);
        context.lineTo(x0 + base, 0);
        context.lineTo(x0 + base / 2, -sgn * height);
        context.closePath();
        context.fill(); context.stroke();
      }
      context.restore();
    }
    context.restore();
  }

  function fishGeometry(f) {
    const nominalWidth = Math.max(80, Math.min(width * .135, height * .26, 210));
    const [, , cropW, cropH] = regions[f.sprite];
    const w = nominalWidth * f.size;
    return { w, h: w * cropH / cropW };
  }
  function mouthOf(f) {
    const { w } = fishGeometry(f);
    const facing = Math.cos(f.yaw ?? (f.vx < 0 ? Math.PI : 0)) < 0 ? -1 : 1;
    return { x: f.x * width + facing * w * .46, y: f.y * height + Math.sin(elapsed * 1.4 + f.phase) * 7 };
  }

  // Every tap knocks. The third tap in a row (each within 4 s of the last)
  // annoys the nearest fish: "!" and a ding, and he charges the glass. Each
  // tap after that makes him angrier, and the sixth gets the pointer stolen.
  const ANNOYED_AT = 3;
  const STEAL_AT = 6;
  function tapGlass(event) {
    if (scene === 'off' || drain.stage !== 0 || grudge.heist) return;
    knock();
    mouse.x = event.clientX; mouse.y = event.clientY;
    const now = performance.now() / 1000;
    const px = event.clientX / width, py = event.clientY / height;
    if (now - grudge.lastTap > 4) { grudge.taps = 0; grudge.fish = null; }
    grudge.lastTap = now;
    grudge.taps++;
    if (grudge.taps < ANNOYED_AT) return;
    if (!grudge.fish || grudge.fish.removed) {
      grudge.fish = fish.filter(f => !f.removed && !f.pose)
        .sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))[0] || null;
    }
    if (!grudge.fish) return;
    grudge.bangAt = now;
    grudge.target = { x: px, y: py, until: now + 2.4 };
    ding();
    if (grudge.taps >= STEAL_AT && event.pointerType === 'mouse' && !reducedMotion) {
      grudge.heist = { phase: 'charge', started: now, pull: 0, tug: 0, lastX: event.clientX, lastY: event.clientY };
      grudge.taps = 0;
    }
    startLoop();
  }
  // A tap is a quick click on empty desktop without moving the mouse. Dragging
  // a selection box over the desktop isn't a tap.
  const DESKTOP = 'body, html, .page-wrapper, .content, .sidebar-left, .sidebar-right, .desktop-icon-museum, .desktop-app-icons, #site-aquarium-canvas';
  let press = null;
  document.addEventListener('pointerdown', event => {
    press = event.button === 0 && event.isTrusted && event.target.matches?.(DESKTOP)
      ? { id: event.pointerId, x: event.clientX, y: event.clientY, at: performance.now(), moved: false }
      : null;
  });
  document.addEventListener('pointermove', event => {
    if (press && event.pointerId === press.id && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 4) press.moved = true;
  }, { passive: true });
  document.addEventListener('pointerup', event => {
    const tap = press && event.pointerId === press.id && !press.moved && performance.now() - press.at < 500;
    press = null;
    if (tap) tapGlass(event);
  });
  document.addEventListener('pointercancel', () => { press = null; });

  window.addEventListener('pointermove', event => { if (event.pointerType === 'mouse') { mouse.x = event.clientX; mouse.y = event.clientY; } }, { passive: true });
  function endHeist() {
    const heist = grudge.heist;
    grudge.heist = null;
    if (fakeCursor) fakeCursor.style.display = 'none';
    if (flung && !fall) flung.style.display = 'none'; // still in his mouth: gone with him
    document.documentElement.classList.remove('fish-has-cursor');
    if (heist?.fish) {
      // He swims back in from the side he left by, pleased with himself.
      heist.fish.x = heist.side > 0 ? .95 : .05;
      heist.fish.vx = -heist.side * .02;
    }
  }
  window.addEventListener('keydown', event => { if (event.key === 'Escape' && grudge.heist) endHeist(); });
  window.addEventListener('blur', () => { if (grudge.heist) endHeist(); });

  function turn(f, dt) {
    f.facing = f.vx < 0 ? -1 : 1;
    const goal = f.facing < 0 ? Math.PI : 0;
    if (f.yaw === undefined) f.yaw = goal;
    const step = dt * Math.PI / .35;
    f.yaw += Math.max(-step, Math.min(step, goal - f.yaw));
  }
  // Returns true when this fish's movement was handled here.
  function updateGrudge(f, dt) {
    if (f !== grudge.fish) return false;
    if (grudge.heist || grudge.target) turn(f, dt);
    const now = elapsed;
    const heist = grudge.heist;
    if (heist) {
      heist.fish = f;
      const mouth = mouthOf(f);
      if (heist.phase === 'charge') {
        // Dash to the pointer.
        // Aim his mouth, not his middle, at the pointer.
        const facing = mouse.x >= f.x * width ? 1 : -1;
        const tx = (mouse.x - facing * fishGeometry(f).w * .46) / width, ty = mouse.y / height;
        const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx * width, dy * height);
        const step = Math.min(1, (900 * dt) / Math.max(1, d));
        f.x += dx * step; f.y += dy * step;
        f.vx = facing * .03; // always face the pointer, so the mouth leads
        if (Math.hypot(mouth.x - mouse.x, mouth.y - mouse.y) < 70 || (heist.at0 !== undefined && now - heist.at0 > 3)) {
          heist.phase = 'bite';
          heist.biteAt = now;
        }
        heist.at0 ??= now;
      } else if (heist.phase === 'bite') {
        // Face the pointer, open wide, then lunge and clamp down on it.
        const t = now - heist.biteAt;
        const facing = mouse.x >= f.x * width ? 1 : -1;
        f.vx = facing * .03;
        const reach = fishGeometry(f).w * (.46 + (t > .42 ? .05 : -.08));
        const tx = (mouse.x - facing * reach) / width, ty = mouse.y / height;
        f.x += (tx - f.x) * Math.min(1, dt * 10);
        f.y += (ty - f.y) * Math.min(1, dt * 10);
        if (t >= .5) {
          heist.side = f.vx < 0 ? -1 : 1; // straight on, the way he's facing, without letting go
          heist.lastX = mouse.x; heist.lastY = mouse.y;
          // A fancy animated cursor gets shaken off first; the plain arrow is what he keeps.
          heist.phase = animatedCursor() ? 'shake' : 'drag';
          heist.shakeAt = now;
          heist.homeY = f.y;
          document.documentElement.classList.add('fish-has-cursor');
          cursorArt().style.display = '';
          ding();
        }
      } else if (heist.phase === 'shake') {
        // Thrash his head side to side for a second, then the animated cursor flies off.
        const t = now - heist.shakeAt;
        const fury = Math.min(1, t / .15);
        const wobble = Math.sin(t * 52);
        f.y = heist.homeY + (wobble * 16 * fury) / height;
        f.x += (Math.sin(t * 37) * 5 * fury) / width;
        f.vx = heist.side * .03;
        const m = mouthOf(f);
        const angle = heist.side * -20 + wobble * 38 * fury;
        cursorArt().style.transform = `translate(${m.x - 2}px, ${m.y - 4}px) rotate(${angle}deg)`;
        const cursor = animatedCursor();
        if (cursor) placeFlung(cursor, m.x, m.y, angle * 1.3);
        if (t >= 1 || !cursor) {
          if (cursor) popOff(m.x, m.y, heist.side, angle * 1.3);
          heist.phase = 'drag';
          heist.lastX = mouse.x; heist.lastY = mouse.y;
        }
      } else if (heist.phase === 'drag') {
        // He pulls toward the edge; moving the mouse the other way tugs back,
        // but he gets stronger every second and always wins.
        const tug = (mouse.x - heist.lastX) * -heist.side;
        heist.lastX = mouse.x; heist.lastY = mouse.y;
        heist.pull += dt;
        const strength = 160 + heist.pull * 140;
        const resist = Math.max(0, Math.min(tug, 30)) * Math.max(.15, 1 - heist.pull * .25);
        f.x += (heist.side * strength * dt - resist) / width;
        f.y += (Math.sin(now * 9) * 40 * dt) / height;
        f.vx = heist.side * .03;
        const m = mouthOf(f);
        const shake = Math.sin(now * 40) * 3;
        cursorArt().style.transform = `translate(${m.x - 2}px, ${m.y - 4 + shake}px) rotate(${heist.side * -20 + shake * 2}deg)`;
        if ((heist.side > 0 && f.x > 1.15) || (heist.side < 0 && f.x < -.15)) { heist.phase = 'gone'; heist.goneAt = now; cursorArt().style.display = 'none'; }
      } else if (heist.phase === 'gone') {
        if (now - heist.goneAt > 1.3) endHeist();
      }
      if (now - (heist.at0 ?? now) > 14) endHeist(); // never keep the pointer for long
      return true;
    }
    const wall = performance.now() / 1000;
    if (grudge.target && wall < grudge.target.until) {
      const dx = grudge.target.x - f.x, dy = grudge.target.y - f.y;
      f.vx += dx * 3 * dt;
      f.vy += dy * 2 * dt;
      f.vx = Math.max(-.12, Math.min(.12, f.vx));
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy *= Math.max(0, 1 - dt * 1.5);
      f.x = Math.max(.05, Math.min(.95, f.x));
      f.y = Math.max(.1, Math.min(.86, f.y));
      return true;
    }
    if (grudge.target && wall >= grudge.target.until) { grudge.target = null; f.vx = Math.sign(f.vx || 1) * .02; }
    return false;
  }

  function updateRestock(f) {
    if (!f.restock) return false;
    const p = Math.max(0, Math.min(1, (drain.progress - f.restock.delay) / f.restock.duration));
    if (!p) return true;
    f.removed = false;
    if (p >= 1) {
      Object.assign(f, f.initial, { vy: 0, pose: null, restock: null, facing: undefined, yaw: undefined });
      return true;
    }
    // Fish arrive from above the new pane, gently pitching as they enter the
    // refilled water. Nothing appears at its old position until it lands.
    const descent = 1 - Math.pow(1 - p, 2);
    f.pose = {
      x: f.initial.x + Math.sin(f.phase) * .045 * (1 - p),
      y: -.17 + (f.initial.y + .17) * descent,
      rotation: Math.sin(f.phase) * (1 - p) * .32,
      scale: .9 + p * .1,
      outflow: false,
    };
    return true;
  }

  function publishStats() {
    const remaining = fish.filter(f => !f.removed && !f.pose?.outflow).length;
    stats.fishRemaining = String(remaining);
    stats.fishEscaped = String(fish.length - remaining);
    stats.waterLevel = drain.level.toFixed(4);
    stats.swimSpeed = drain.stage === 5 ? drain.progress >= 1 ? '0' : '3' : drain.stage === 4 ? '12' : '1';
    stats.phase = drain.stage === 7 ? 'restocking'
      : drain.stage === 6 ? drain.repair === 'pane' ? 'installing' : 'refilling'
      : drain.stage === 5 ? drain.progress >= 1 ? 'dry' : 'emptying'
      : drain.stage === 4 ? drain.progress >= 1 ? 'low' : 'lowering' : 'full';
  }

  document.addEventListener('xp:aquarium-drain', event => {
    const state = event.detail;
    if (!state || ![0, 3, 4, 5, 6, 7].includes(state.stage)) return;
    const changed = state.stage !== drain.stage;
    const wasSettled = drain.progress >= 1;
    drain = {
      stage: state.stage,
      progress: reducedMotion && state.stage >= 4 ? 1 : Math.max(0, Math.min(1, state.progress || 0)),
      level: Math.max(0, Math.min(1.05, state.level || 0)),
      anchor: state.anchor || drain.anchor, outlet: state.outlet || state.anchor || drain.outlet,
      repair: state.repair || '',
    };
    if (state.stage === 0 || state.stage === 3) {
      for (const f of fish) Object.assign(f, f.initial, { vy: 0, removed: false, flight: null, restock: null, pose: null, facing: undefined, yaw: undefined });
    } else if (state.stage === 6 && changed) {
      // Lock in which fish actually escaped when repair begins. Survivors stay
      // in the pool while the pane descends and the water rises around them.
      for (const f of fish) {
        if (f.flight || f.pose?.outflow) f.removed = true;
        f.flight = null;
        f.pose = null;
      }
    } else if (state.stage === 7 && changed) {
      const missing = fish.filter(f => f.removed);
      missing.forEach((f, i) => {
        f.restock = { delay: i / Math.max(1, missing.length) * .83, duration: .2 };
        Object.assign(f, f.initial, { removed: true, pose: null, flight: null });
      });
    } else if (changed && [4, 5].includes(state.stage)) {
      const survivors = fish.filter(f => !f.removed).sort((a, b) => b.y - a.y);
      // Leave at least three fish in the lower pool, including on short phone layouts.
      const lower = new Set(survivors.filter((f, i) => i < 3 || f.y >= drain.anchor.y - .012));
      // Emptying: the lowest fish are caught by the outflow first, and the last
      // is on its way out before the tank runs dry.
      const lastCatch = Math.max(.04, Math.min(.25, emptiesAt(drain.anchor.y) - CARRY * .55));
      survivors.forEach((f, i) => {
        if (state.stage === 4 && lower.has(f)) return;
        f.flight = {
          delay: state.stage === 4 ? .035 + Math.min(1, f.y / drain.anchor.y) * .28 + i % 3 * .025
            : .02 + lastCatch * i / Math.max(1, survivors.length - 1),
          duration: state.stage === 4 ? .38 + Math.abs(f.x - drain.anchor.x) * .12 : .68,
          start: null,
        };
      });
    }
    for (const f of fish) {
      if (state.stage === 7) updateRestock(f);
      else if ([4, 5].includes(state.stage)) updateSuction(f);
    }
    publishStats();
    if (reducedMotion || drain.stage === 0 || (drain.progress >= 1 && !wasSettled)) draw();
    startLoop();
  });

  function resize() {
    // Measure the actual canvas box (excluding desktop scrollbars) so sprites
    // line up with the visible background instead of stretching sideways.
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    draw();
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    if (scene === 'classic' && plants.naturalWidth) {
      // The aquascape already has a transparent water column. Preserve its
      // alpha instead of filling the starry sky with a solid blue rectangle.
      // Keep the image's proportions on portrait phones, anchoring it to the
      // bottom rather than stretching the plants up the entire screen.
      const imageWidth = width * 1.12;
      const imageHeight = imageWidth * plants.naturalHeight / plants.naturalWidth;
      context.globalAlpha = 1;
      context.drawImage(plants, (width - imageWidth) / 2, height - imageHeight,
        imageWidth, imageHeight);
      context.globalAlpha = 1;
    }

    if (drain.stage >= 4 && drain.level > 0) {
      const surface = Math.min(height + 20, drain.level * height);
      // The exposed part loses its cool water tint and becomes slightly brighter.
      const air = context.createLinearGradient(0, 0, 0, height);
      air.addColorStop(0, 'rgba(194, 226, 230, .13)');
      air.addColorStop(1, 'rgba(255, 230, 181, .12)');
      context.fillStyle = air;
      context.fillRect(0, 0, width, Math.min(height, surface));
      if (surface < height) {
        if (drain.stage === 6) {
          const freshWater = context.createLinearGradient(0, surface, 0, height);
          freshWater.addColorStop(0, 'rgba(71, 180, 213, .19)');
          freshWater.addColorStop(1, 'rgba(20, 115, 180, .11)');
          context.fillStyle = freshWater;
          context.fillRect(0, surface, width, height - surface);
        }
        context.beginPath();
        for (let x = 0; x <= width + 20; x += 20) {
          const y = surface + Math.sin(x * .017 + elapsed * 4) * 3 + Math.sin(x * .035 - elapsed * 3) * 1.5;
          if (!x) context.moveTo(x, y); else context.lineTo(x, y);
        }
        context.lineTo(width, height);
        context.lineTo(0, height);
        context.closePath();
        context.fillStyle = 'rgba(14, 114, 173, .18)';
        context.fill();
        context.beginPath();
        for (let x = 0; x <= width + 20; x += 20) {
          const y = surface + Math.sin(x * .017 + elapsed * 4) * 3 + Math.sin(x * .035 - elapsed * 3) * 1.5;
          if (!x) context.moveTo(x, y); else context.lineTo(x, y);
        }
        context.strokeStyle = 'rgba(213, 251, 255, .82)';
        context.lineWidth = 2;
        context.stroke();
      }
    }

    if (sprites.naturalWidth) {
      const nominalWidth = Math.max(80, Math.min(width * .135, height * .26, 210));
      const showCatfish = catfishSprites.naturalWidth > 0 ? catfishBlend : 0;
      for (const f of fish) {
        if (f.removed) continue;
        const [cropX, cropY, cropW, cropH] = regions[f.sprite];
        const fishWidth = nominalWidth * f.size;
        const fishHeight = fishWidth * cropH / cropW;
        context.save();
        const pose = f.pose;
        context.translate((pose?.x ?? f.x) * width, (pose?.y ?? f.y) * height + (pose ? 0 : Math.sin(elapsed * 1.4 + f.phase) * 7));
        if (pose) { context.rotate(pose.rotation); context.scale(pose.scale * (pose.mirror ?? 1), pose.scale); }
        else {
          const yaw = f.yaw ?? (f.vx < 0 ? Math.PI : 0);
          const side = Math.cos(yaw);
          // Never quite a zero-width line: edge-on, a fish is a thin sliver.
          context.scale((side < 0 ? -1 : 1) * Math.max(.07, Math.abs(side)), 1 + Math.abs(Math.sin(yaw)) * .05);
        }
        context.scale(1 + Math.sin(elapsed * 6.5 + f.phase) * .016, 1);
        if (showCatfish < 1) {
          const sx = sprites.naturalWidth / 1536;
          const sy = sprites.naturalHeight / 1024;
          context.globalAlpha = .92 * (1 - showCatfish);
          context.drawImage(sprites, cropX * sx, cropY * sy, cropW * sx, cropH * sy,
            -fishWidth / 2, -fishHeight / 2, fishWidth, fishHeight);
        }
        if (showCatfish > 0) {
          const sx = catfishSprites.naturalWidth / 1536;
          const sy = catfishSprites.naturalHeight / 1024;
          context.globalAlpha = .92 * showCatfish;
          context.drawImage(catfishSprites, cropX * sx, cropY * sy, cropW * sx, cropH * sy,
            -fishWidth / 2, -fishHeight / 2, fishWidth, fishHeight);
        }
        context.restore();
      }
      const angry = grudge.fish;
      const since = performance.now() / 1000 - grudge.bangAt;
      if (angry && !angry.removed && (since < 1.6 || grudge.heist?.phase === 'charge')) {
        const { h } = fishGeometry(angry);
        const pop = Math.min(1, since / .12);
        const x = angry.x * width;
        const y = angry.y * height + Math.sin(elapsed * 1.4 + angry.phase) * 7 - h * .55 - 26 - Math.sin(Math.min(1, since * 6) * Math.PI) * 8;
        context.save();
        context.translate(x, y);
        context.scale(pop, pop);
        context.font = '900 46px Impact, "Arial Black", sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.lineWidth = 6;
        context.strokeStyle = '#1b1100';
        context.strokeText('!', 0, 0);
        context.fillStyle = '#ffd90f';
        context.fillText('!', 0, 0);
        context.restore();
      }
      const heist = grudge.heist;
      if (angry && heist && (heist.phase === 'bite' || heist.phase === 'shake' || heist.phase === 'drag')) {
        const t = heist.phase === 'bite' ? elapsed - heist.biteAt : 1;
        // Opens over 0.3 s, holds, then snaps shut at 0.42 s and stays clamped.
        const open = heist.phase === 'drag' ? 0 : t < .3 ? t / .3 : t < .42 ? 1 : Math.max(0, 1 - (t - .42) / .06);
        const m = mouthOf(angry);
        const side = Math.cos(angry.yaw ?? (angry.vx < 0 ? Math.PI : 0));
        // The jaws turn with the body (narrow when he's edge-on).
        drawJaws(m.x, m.y, (side < 0 ? -1 : 1) * Math.max(.07, Math.abs(side)), fishGeometry(angry).h * .5, open);
      }
    }

    // Fine glassy bubbles; keep these subtle so the original stars read through.
    context.lineWidth = 1;
    for (let i = 0; i < (drain.level >= 1 ? 0 : 25); i++) {
      const x = (.05 + ((i * 41) % 91) / 100) * width + Math.sin(elapsed + i) * 3;
      const y = drain.level * height + ((i * .137 - elapsed * (.008 + i % 4 * .002)) % 1 + 1) % 1 * height * (1 - drain.level);
      context.beginPath();
      context.arc(x, y, 1.5 + i % 3, 0, Math.PI * 2);
      context.strokeStyle = 'rgba(206,248,255,.24)';
      context.stroke();
    }
    publishStats();
  }

  function tick(now) {
    frame = 0;
    // A gentle 30 fps is enough for fish and saves battery on mobile devices.
    if (now - previous < 30) {
      if (!document.hidden) frame = requestAnimationFrame(tick);
      return;
    }
    const dt = Math.min(.06, Math.max(0, (now - previous) / 1000));
    previous = now;
    elapsed += dt;
    // The second atlas is drawn at the exact same coordinates, so the fish
    // keep swimming uninterrupted while their faces gently transform.
    const target = catfishSprites.naturalWidth ? catfishTarget : 0;
    catfishBlend += Math.sign(target - catfishBlend) * Math.min(Math.abs(target - catfishBlend), dt / .65);

    for (const f of fish) {
      if (f.removed || (drain.stage === 7 && updateRestock(f)) || updateSuction(f, dt)) continue;
      if (drain.stage === 0 && updateGrudge(f, dt)) continue;
      if (pointer.active) {
        const dx = pointer.x - f.x;
        const dy = pointer.y - f.y;
        const distance = Math.max(.03, Math.hypot(dx, dy));
        if (distance < .2) {
          const force = pointer.speed > .001 ? -.014 : .008;
          f.vx += dx / distance * force * dt;
          f.vy += dy / distance * force * dt * .4;
        }
      }
      f.vx = Math.max(-.035, Math.min(.035, f.vx));
      f.vy *= Math.max(0, 1 - dt * 1.4);
      // Frantic while the water's being sucked down the hole; once the front's
      // gone they're just trying to hold their place in the rushing water.
      const panic = drain.stage === 4 ? 12 : drain.stage === 5 ? 3 : 1;
      // Turning: rather than mirroring in one frame, the fish yaws round over
      // about half a second (drawn as a horizontal squeeze through edge-on),
      // easing off while it turns. A small dead zone stops a fish dithering
      // when the pointer holds its speed near zero.
      if (f.facing === undefined) f.facing = f.vx < 0 ? -1 : 1;
      if (f.vx < -.003) f.facing = -1; else if (f.vx > .003) f.facing = 1;
      const goal = f.facing < 0 ? Math.PI : 0;
      if (f.yaw === undefined) f.yaw = goal;
      const step = dt * Math.PI / .55;
      f.yaw += Math.max(-step, Math.min(step, goal - f.yaw));
      const cruising = panic > 1 ? 1 : .3 + .7 * Math.abs(Math.cos(f.yaw));
      f.x += f.vx * dt * panic * cruising;
      f.y += f.vy * dt * panic;
      if (panic > 1 && drain.stage !== 5) f.y += Math.sin(elapsed * 13 + f.phase) * dt * .075;
      if (drain.stage === 5) f.y += dt * .09; // the outflow drags at everyone before it takes them
      const edge = Math.min(.16, Math.max(.075, 60 / width));
      if (f.x < edge || f.x > 1 - edge) f.vx = -f.vx;
      f.x = Math.max(edge, Math.min(1 - edge, f.x));
      const floor = .91;
      const lowWater = [4, 5, 6].includes(drain.stage);
      const waterTop = lowWater ? Math.min(floor - .025, drain.level + .045) : .09;
      f.y = Math.max(waterTop, Math.min(lowWater ? floor : .87, f.y));
    }
    draw();
    if (!reducedMotion && !document.hidden && !(drain.stage === 5 && drain.progress >= 1)) frame = requestAnimationFrame(tick);
  }

  window.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const now = performance.now();
    const x = event.clientX / width;
    const y = event.clientY / height;
    pointer.speed = pointer.lastAt ? Math.hypot(x - pointer.x, y - pointer.y) / Math.max(1, now - pointer.lastAt) : 0;
    Object.assign(pointer, { x, y, active: true, lastAt: now });
  }, { passive: true });
  window.addEventListener('pointerleave', () => { pointer.active = false; });
  window.addEventListener('resize', resize);
  document.addEventListener('xp:cats-state', event => {
    catfishTarget = event.detail?.released ? 1 : 0;
    if (reducedMotion) catfishBlend = catfishSprites.naturalWidth ? catfishTarget : 0;
    draw();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
    else startLoop();
  });
  plants.onload = draw;
  sprites.onload = draw;
  catfishSprites.onload = () => {
    if (reducedMotion) catfishBlend = catfishTarget;
    draw();
  };
  resize();
  if (!reducedMotion) frame = requestAnimationFrame(tick);
})();
