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
  let glassTap = null; // One brief, local response; repeated taps never stack.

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
  // Fish ignore cursor movement. A tap gives only nearby fish a small,
  // rapidly fading nudge away from the fixed point on the glass.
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
  function tapGlass(event) {
    if (scene === 'off' || drain.stage !== 0) return;
    try { knock(); } catch { /* Audio must not interrupt the aquarium. */ }
    glassTap = { x: event.clientX, y: event.clientY, at: performance.now() };
    startLoop();
  }

  function tapAvoidance(f, now) {
    if (!glassTap || drain.stage !== 0) return { x: 0, y: 0 };
    const age = (now - glassTap.at) / 1000;
    if (age >= .85) return { x: 0, y: 0 };
    const dx = f.x * width - glassTap.x;
    const dy = f.y * height - glassTap.y;
    const distance = Math.hypot(dx, dy);
    const radius = Math.min(220, Math.max(95, width * .19));
    if (distance >= radius) return { x: 0, y: 0 };
    const strength = 36 * (1 - distance / radius) * Math.pow(1 - Math.max(0, age) / .85, 2);
    return {
      x: (distance < 1 ? Math.sign(f.vx || 1) : dx / distance) * strength / width,
      y: (distance < 1 ? 0 : dy / distance) * strength / height,
    };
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
    if (changed) glassTap = null;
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
      const avoidance = tapAvoidance(f, now);
      f.vx = Math.max(-.035, Math.min(.035, f.vx));
      f.vy *= Math.max(0, 1 - dt * 1.4);
      // Frantic while the water's being sucked down the hole; once the front's
      // gone they're just trying to hold their place in the rushing water.
      const panic = drain.stage === 4 ? 12 : drain.stage === 5 ? 3 : 1;
      // Turning: rather than mirroring in one frame, the fish yaws round over
      // about half a second (drawn as a horizontal squeeze through edge-on),
      // easing off while it turns. A small dead zone stops dithering.
      if (f.facing === undefined) f.facing = f.vx < 0 ? -1 : 1;
      if (f.vx < -.003) f.facing = -1; else if (f.vx > .003) f.facing = 1;
      const goal = f.facing < 0 ? Math.PI : 0;
      if (f.yaw === undefined) f.yaw = goal;
      const step = dt * Math.PI / .55;
      f.yaw += Math.max(-step, Math.min(step, goal - f.yaw));
      const cruising = panic > 1 ? 1 : .3 + .7 * Math.abs(Math.cos(f.yaw));
      f.x += (f.vx * panic * cruising + avoidance.x) * dt;
      f.y += (f.vy * panic + avoidance.y) * dt;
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
