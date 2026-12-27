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
  // Leave the sky clear during ordinary swimming.
  function cruisingDepth(f) {
    return scene === 'starlight' ? .355 + f.initial.y * .60 : f.initial.y;
  }
  function baseWidth() {
    return Math.max(80, Math.min(width * .135, height * .26, 210)) * (scene === 'starlight' ? .79 : 1);
  }
  document.addEventListener('aquarium:scene', event => {
    const changeDepth = (scene === 'starlight') !== (event.detail === 'starlight');
    scene = event.detail;
    if (changeDepth && !drain.stage) fish.forEach(f => { f.y = cruisingDepth(f); });
    if (scene === 'off') {
      fadeWarning();
      if (grudge.heist) endHeist();
      glassTap = null;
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
  let cursorShield = null, inputLocked = false, suppressClickUntil = -1;
  const blockedPointers = new Set();
  let glassTap = null; // A small, capped avoidance response that builds over a few taps.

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
  // fish takes it personally: one yellow "!" with a suspicious sting, and he
  // swims past the pointer. All other nearby fish gently move away from the tap.
  // Tap three more times and he bites the mouse pointer and drags it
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
  // A knuckle on aquarium glass. A hard, very short contact sets the pane
  // ringing at unevenly spaced pitches (a plate, not a string), and the water
  // behind it swallows the ring within a few hundredths of a second. The pitch
  // stays put: a falling pitch is what makes a knock sound like a drum.
  // [frequency in Hz, loudness, decay time in seconds]
  const PANE = [
    [318, .34, .017], [874, .42, .024], [1535, .72, .030], [2390, 1, .034],
    [3475, .80, .028], [4730, .52, .021], [6390, .32, .014], [8240, .17, .009],
  ];
  function renderKnock(rate) {
    const samples = new Float32Array(Math.floor(rate * .22));
    // No two taps land on quite the same spot: vary which pitches speak up.
    const size = 1 + (Math.random() - .5) * .05;
    for (const [hz, level, decay] of PANE) {
      if (hz * size > rate * .45) continue;
      const loud = level * (.7 + Math.random() * .6);
      const turn = 2 * Math.PI * hz * size * (1 + (Math.random() - .5) * .012) / rate;
      for (let i = 0; i < samples.length; i++) samples[i] += loud * Math.sin(turn * i) * Math.exp(-i / rate / decay);
    }
    // The contact itself: under two milliseconds of bright scratch.
    let last = 0;
    for (let i = 0; i < rate * .006 && i < samples.length; i++) {
      const white = Math.random() * 2 - 1;
      samples[i] += (white - last) * 1.1 * Math.exp(-i / rate / .0009);
      last = white;
    }
    let peak = 0;
    for (const value of samples) peak = Math.max(peak, Math.abs(value));
    for (let i = 0; i < samples.length; i++) samples[i] *= Math.min(1, i / (rate * .0002)) / (peak || 1);
    return samples;
  }
  const knocks = []; // a few different taps, made once each and reused
  let lastKnock = -1;
  function knock() {
    const ac = sound();
    if (!ac) return;
    prepareWarning(ac);
    let pick = Math.floor(Math.random() * 5);
    if (pick === lastKnock) pick = (pick + 1) % 5;
    lastKnock = pick;
    if (!knocks[pick]) {
      const samples = renderKnock(ac.sampleRate);
      knocks[pick] = ac.createBuffer(1, samples.length, ac.sampleRate);
      knocks[pick].getChannelData(0).set(samples);
    }
    const source = ac.createBufferSource();
    const gain = ac.createGain();
    gain.gain.value = .021 + Math.random() * .004; // barely there, on purpose
    source.buffer = knocks[pick];
    source.connect(gain).connect(ac.destination);
    source.start(ac.currentTime);
  }
  // The animated cursor popping loose from his teeth.
  function pop() {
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
  // Decode once on the first knock, using the same unlocked audio context.
  let warningBuffer, warningVoice;
  const WARNING_OFFSET = .32;
  const WARNING_LENGTH = 3.83;
  function prepareWarning(ac) {
    if (!warningBuffer) {
      warningBuffer = fetch('assets/aquarium/sus.mp3')
        .then(response => {
          if (!response.ok) throw new Error('Warning audio unavailable');
          return response.arrayBuffer();
        })
        .then(bytes => ac.decodeAudioData(bytes))
        .catch(() => { warningBuffer = null; return null; });
    }
    return warningBuffer;
  }
  function fadeWarning() {
    if (!warningVoice) return;
    const { source, gain, ac } = warningVoice;
    warningVoice = null;
    gain.gain.setTargetAtTime(0, ac.currentTime, .012);
    source.stop(ac.currentTime + .06);
  }
  async function warningSting(target) {
    const ac = sound();
    if (!ac) return;
    const buffer = await prepareWarning(ac);
    if (!buffer || target !== grudge.target || document.hidden || scene === 'off') return;
    // Skip the quiet lead-in, keeping the audio aligned even on a cold load.
    const age = Math.max(0, performance.now() / 1000 - grudge.bangAt);
    if (age >= WARNING_LENGTH) return;
    fadeWarning();
    const source = ac.createBufferSource();
    const gain = ac.createGain();
    source.buffer = buffer;
    source.connect(gain).connect(ac.destination);
    source.onended = () => { if (warningVoice?.source === source) warningVoice = null; };
    source.start(0, WARNING_OFFSET + age, WARNING_LENGTH - age);
    warningVoice = { source, gain, ac };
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

  // The bite itself: a wet thump of jaws meeting, a crunch of teeth, and a
  // tiny click as they lock.
  function chomp() {
    const ac = sound();
    if (!ac) return;
    const now = ac.currentTime;
    const thump = ac.createOscillator();
    const thumpGain = ac.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(170, now);
    thump.frequency.exponentialRampToValueAtTime(55, now + .1);
    thumpGain.gain.setValueAtTime(.55, now);
    thumpGain.gain.exponentialRampToValueAtTime(.001, now + .16);
    thump.connect(thumpGain).connect(ac.destination);
    thump.start(now); thump.stop(now + .17);
    const length = Math.floor(ac.sampleRate * .11);
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      // Crunch: noise in a few gritty bursts, fading fast.
      const grit = Math.sin(i / length * Math.PI * 7) > -.2 ? 1 : .25;
      data[i] = (Math.random() * 2 - 1) * grit * Math.pow(1 - i / length, 2.2);
    }
    const crunch = ac.createBufferSource();
    const low = ac.createBiquadFilter();
    const crunchGain = ac.createGain();
    low.type = 'lowpass'; low.frequency.value = 2200; low.Q.value = 1.2;
    crunchGain.gain.value = .7;
    crunch.buffer = buffer;
    crunch.connect(low).connect(crunchGain).connect(ac.destination);
    crunch.start(now + .008);
    const click = ac.createOscillator();
    const clickGain = ac.createGain();
    click.type = 'square';
    click.frequency.value = 3400;
    clickGain.gain.setValueAtTime(.06, now + .03);
    clickGain.gain.exponentialRampToValueAtTime(.0005, now + .055);
    click.connect(clickGain).connect(ac.destination);
    click.start(now + .03); click.stop(now + .06);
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
    pop();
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

  // Lip color for each fish, sampled once from the front of its own picture
  // and pushed a little toward flesh, so the lips belong to that fish.
  const lipTones = [];
  function lipTone(f) {
    const i = f.sprite;
    if (lipTones[i]) return lipTones[i];
    let rgb = [190, 120, 105];
    try {
      const [cx, cy, cw, ch] = regions[i];
      const sx = sprites.naturalWidth / 1536, sy = sprites.naturalHeight / 1024;
      const probe = document.createElement('canvas');
      probe.width = probe.height = 24;
      const g = probe.getContext('2d', { willReadFrequently: true });
      g.drawImage(sprites, (cx + cw * .8) * sx, (cy + ch * .35) * sy, cw * .18 * sx, ch * .3 * sy, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data;
      let r = 0, gg = 0, b = 0, n = 0;
      for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; n++; }
      if (n > 20) rgb = [r / n, gg / n, b / n];
    } catch { /* no canvas here: keep the default */ }
    const mix = (a, t, w) => Math.round(a * (1 - w) + t * w);
    return (lipTones[i] = [mix(rgb[0], 214, .4), mix(rgb[1], 128, .35), mix(rgb[2], 122, .35)]);
  }
  const shade = ([r, g, b], k, a = 1) => `rgba(${Math.min(255, Math.round(r * k))},${Math.min(255, Math.round(g * k))},${Math.min(255, Math.round(b * k))},${a})`;
  function tooth(x0, base, length, pointing, L) {
    // A conical, slightly curved ivory tooth.
    const tip = pointing * length;
    const g = context.createLinearGradient(x0, 0, x0 + base, 0);
    g.addColorStop(0, '#d9cfae'); g.addColorStop(.45, '#fffbea'); g.addColorStop(1, '#cbbf98');
    context.fillStyle = g;
    context.beginPath();
    context.moveTo(x0, 0);
    context.quadraticCurveTo(x0 + base * .15, tip * .6, x0 + base * .58, tip);
    context.quadraticCurveTo(x0 + base * .85, tip * .5, x0 + base, 0);
    context.closePath();
    context.fill();
    context.strokeStyle = 'rgba(90,70,40,.45)';
    context.lineWidth = Math.max(.6, L * .012);
    context.stroke();
  }

  // The fish's jaws, side on, over his mouth: open = 0 shut .. 1 wide.
  // Fleshy lips in his own color, shaded and wet, with teeth set behind them.
  function drawJaws(x, y, dir, size, open, tone = [196, 122, 110], pitch = 0) {
    const L = size;
    const angle = open * .58;
    context.save();
    context.translate(x, y);
    context.scale(dir, 1);
    context.rotate(pitch);
    context.translate(-L * .82, 0); // hinge, behind the lips
    const tip = sgn => [Math.cos(sgn * angle) * L, Math.sin(sgn * angle) * L];
    if (open > .04) {
      const [ux, uy] = tip(-1), [lx, ly] = tip(1);
      const throat = context.createRadialGradient(L * .3, 0, 0, L * .3, 0, L * .8);
      throat.addColorStop(0, '#120203'); throat.addColorStop(.6, '#3b0910'); throat.addColorStop(1, '#6e1a22');
      context.fillStyle = throat;
      context.beginPath(); context.moveTo(0, 0); context.lineTo(ux, uy); context.quadraticCurveTo(L * 1.02, 0, lx, ly); context.closePath(); context.fill();
      const tongue = context.createLinearGradient(0, Math.sin(angle) * L * .3, 0, Math.sin(angle) * L * .6);
      tongue.addColorStop(0, '#c4566a'); tongue.addColorStop(1, '#7d2335');
      context.fillStyle = tongue;
      context.beginPath(); context.ellipse(L * .42, Math.sin(angle) * L * .42, L * .3, L * .09 * open, 0, 0, Math.PI * 2); context.fill();
    }
    for (const sgn of [-1, 1]) { // upper jaw, then lower
      context.save();
      context.rotate(sgn * angle);
      // The jaw's flesh, fading into the body toward the hinge.
      const flesh = context.createLinearGradient(0, 0, L * .4, 0);
      flesh.addColorStop(0, shade(tone, .8, 0)); flesh.addColorStop(1, shade(tone, .8, 1));
      context.fillStyle = flesh;
      context.beginPath();
      context.moveTo(0, 0); context.lineTo(L * .3, sgn * L * .02); context.lineTo(L * .3, sgn * L * .2); context.lineTo(0, sgn * L * .12);
      context.closePath(); context.fill();
      // Teeth, rooted just inside the lip, pointing into the mouth.
      const count = 6;
      for (let i = 0; i < count; i++) {
        const k = i / (count - 1);
        const base = L * (.09 + .04 * k);
        const length = L * (.1 + .09 * k) * (sgn < 0 ? 1.1 : 1);
        context.save();
        context.translate(0, sgn * L * .045);
        tooth(L * .32 + k * L * .5 + (sgn > 0 ? base * .45 : 0), base, length, -sgn, L);
        context.restore();
      }
      // The lip: a thick, rounded roll of flesh along the jaw's edge.
      const lip = context.createLinearGradient(0, sgn * L * .22, 0, -sgn * L * .02);
      lip.addColorStop(0, shade(tone, .62)); lip.addColorStop(.55, shade(tone, 1.02)); lip.addColorStop(1, shade(tone, 1.18));
      context.fillStyle = lip;
      context.beginPath();
      context.moveTo(L * .22, sgn * L * .12);
      context.quadraticCurveTo(L * .62, sgn * L * .23, L * .93, sgn * L * .19);
      context.bezierCurveTo(L * 1.1, sgn * L * .16, L * 1.11, -sgn * L * .035, L * .96, -sgn * L * .03);
      context.quadraticCurveTo(L * .6, sgn * L * .035, L * .22, sgn * L * .07);
      context.closePath();
      context.fill();
      context.strokeStyle = shade(tone, .45, .7);
      context.lineWidth = Math.max(1, L * .018);
      context.stroke();
      // Wet shine along the lip's crest.
      context.strokeStyle = 'rgba(255,255,255,.38)';
      context.lineWidth = Math.max(1, L * .025);
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(L * .42, sgn * L * (sgn < 0 ? .14 : .07));
      context.quadraticCurveTo(L * .75, sgn * L * (sgn < 0 ? .17 : .085), L * .95, sgn * L * (sgn < 0 ? .1 : .02));
      context.stroke();
      context.restore();
    }
    context.restore();
  }

  // Head-on mouth, for biting a finger through the glass (touch screens).
  function drawFrontMouth(x, y, r, open, tone) {
    context.save();
    context.translate(x, y);
    const gape = r * .5 * open;
    if (open > .03) {
      const throat = context.createRadialGradient(0, 0, 0, 0, 0, r * .7);
      throat.addColorStop(0, '#0d0102'); throat.addColorStop(.7, '#3a0910'); throat.addColorStop(1, '#6b1a22');
      context.fillStyle = throat;
      context.beginPath(); context.ellipse(0, 0, r * .62, gape + r * .02, 0, 0, Math.PI * 2); context.fill();
      const tongue = context.createLinearGradient(0, gape * .3, 0, gape);
      tongue.addColorStop(0, '#c4566a'); tongue.addColorStop(1, '#7d2335');
      context.fillStyle = tongue;
      context.beginPath(); context.ellipse(0, gape * .62, r * .34, gape * .3, 0, 0, Math.PI * 2); context.fill();
      for (const sgn of [-1, 1]) { // upper teeth point down, lower point up
        for (let i = 0; i < 7; i++) {
          const k = i / 6 - .5;
          const along = Math.sqrt(Math.max(0, 1 - (k * 1.7) ** 2));
          const big = 1 - Math.abs(k) * .7;
          context.save();
          context.translate(k * r * 1.05, sgn * gape * along * .95);
          tooth(-r * .06 * big, r * .12 * big, r * .2 * big * Math.min(1, open * 1.6), -sgn, r);
          context.restore();
        }
      }
    }
    // Lips: a thick fleshy ring, lit from above, that purses shut.
    const ring = context.createLinearGradient(0, -gape - r * .25, 0, gape + r * .25);
    ring.addColorStop(0, shade(tone, 1.18)); ring.addColorStop(.45, shade(tone, .95)); ring.addColorStop(1, shade(tone, .6));
    context.strokeStyle = ring;
    context.lineWidth = r * .26;
    context.beginPath(); context.ellipse(0, 0, r * .66, gape + r * .1, 0, 0, Math.PI * 2); context.stroke();
    if (open < .15) { // shut: the seam between the lips
      context.strokeStyle = shade(tone, .35, .9);
      context.lineWidth = Math.max(1.5, r * .035);
      context.beginPath(); context.moveTo(-r * .6, 0); context.quadraticCurveTo(0, r * .05, r * .6, 0); context.stroke();
    }
    context.strokeStyle = 'rgba(255,255,255,.4)';
    context.lineWidth = Math.max(1, r * .045);
    context.lineCap = 'round';
    context.beginPath(); context.ellipse(0, -r * .03, r * .58, gape + r * .1, 0, Math.PI * 1.18, Math.PI * 1.82); context.stroke();
    context.restore();
  }

  // ---------- The surface ----------
  // The lagoon has air above it. A fish can leap out for a pointer up there,
  // but he can't stay: gravity brings him back down with a splash.
  const waterline = () => scene === 'starlight' ? .33 : -1;
  const shallowest = () => scene === 'starlight' ? .42 : .1; // a whole fish under water
  let splashes = [];
  function splash(x, force = 1) {
    const drops = Array.from({ length: 22 }, () => {
      const lean = (Math.random() - .5) * 2;
      return { vx: lean * 190 * force, vy: -(130 + Math.random() * 330) * force * (1 - Math.abs(lean) * .4), r: 1.2 + Math.random() * 2.8 };
    });
    splashes.push({ x, at: elapsed, drops });
    try { splashSound(force); } catch { /* Audio is optional. */ }
  }
  function splashSound(force) {
    const ac = sound();
    if (!ac) return;
    const now = ac.currentTime, length = Math.floor(ac.sampleRate * .5);
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.min(1, i / 300) * Math.pow(1 - i / length, 2.6);
    const source = ac.createBufferSource(), low = ac.createBiquadFilter(), gain = ac.createGain();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(3600, now);
    low.frequency.exponentialRampToValueAtTime(420, now + .4);
    gain.gain.value = .34 * force;
    source.buffer = buffer;
    source.connect(low).connect(gain).connect(ac.destination);
    source.start(now);
  }
  function drawSplashes() {
    const line = waterline() * height;
    splashes = splashes.filter(s => elapsed - s.at < 1.1);
    for (const s of splashes) {
      const t = elapsed - s.at, fade = 1 - t / 1.1;
      context.lineWidth = 2;
      for (const lag of [0, .16]) { // rings spreading on the surface
        if (t < lag) continue;
        context.strokeStyle = `rgba(235,252,255,${.6 * fade})`;
        context.beginPath();
        context.ellipse(s.x, line, 14 + (t - lag) * 130, 2 + (t - lag) * 11, 0, 0, Math.PI * 2);
        context.stroke();
      }
      context.fillStyle = `rgba(232,250,255,${.85 * fade})`;
      for (const d of s.drops) {
        const y = line + d.vy * t + 480 * t * t;
        if (y > line + 4) continue;
        context.beginPath();
        context.arc(s.x + d.vx * t, y, d.r, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function fishGeometry(f) {
    const nominalWidth = baseWidth();
    const [, , cropW, cropH] = regions[f.sprite];
    const w = nominalWidth * f.size;
    return { w, h: w * cropH / cropW };
  }
  function mouthOf(f) {
    const { w } = fishGeometry(f);
    const facing = Math.cos(f.yaw ?? (f.vx < 0 ? Math.PI : 0)) < 0 ? -1 : 1;
    const pitch = f.pitch || 0; // nose up (negative) or down
    return {
      x: f.x * width + facing * w * .46 * Math.cos(pitch),
      y: f.y * height + Math.sin(elapsed * 1.4 + f.phase) * 7 + w * .46 * Math.sin(pitch),
    };
  }

  // Three rapid taps give a warning. Every further tap counts and makes the
  // other fish react, but a fresh tap after the full sting arms the bite.
  const ANNOYED_AT = 3;
  const STEAL_AT = ANNOYED_AT + 3;
  const PASS_SECONDS = 1;
  const RAPID = .7;
  function swimBy(f, wall, dt) {
    const pass = grudge.target;
    const t = (wall - grudge.bangAt) / PASS_SECONDS;
    // Meet the pointer just below it, then keep swimming in the same direction.
    // Blend into a horizontal glide so the fish never stops at the pointer.
    const u = Math.min(1, t / .72);
    const ease = u * u * (3 - 2 * u);
    const glide = pass.direction * Math.min(150 / width, .22);
    const approach = Math.min(Math.abs(glide), Math.abs(pass.x - pass.startX) / .72);
    const nextX = pass.startX + (pass.x - pass.startX) * ease
      + pass.direction * approach * (Math.min(.72, t) - .72 * ease)
      + glide * Math.max(0, t - .72);
    const nextY = pass.startY + (pass.y - pass.startY) * ease;
    const dy = (nextY - f.y) * height;
    const dx = (nextX - f.x) * width;
    f.pitch = Math.max(-.65, Math.min(.65, Math.atan2(dy, Math.max(.1, Math.abs(dx)))));
    f.vx = pass.direction * .035;
    f.vy = 0;
    f.x = Math.max(.035, Math.min(.965, nextX));
    f.y = nextY;
    turn(f, dt);
  }
  function tapGlass(event) {
    if (scene === 'off' || drain.stage !== 0) return;
    const at = performance.now();
    const intensity = glassTap && at - glassTap.at < 1250
      ? Math.min(3, glassTap.intensity + 1) : 1;
    glassTap = { x: event.clientX, y: event.clientY, at, intensity };
    startLoop();
    if (grudge.heist) return; // Other fish still react; never interrupt the cursor bite.
    try { knock(); } catch { /* Audio failure must not interrupt swimming. */ }
    mouse.x = event.clientX; mouse.y = event.clientY;
    const now = performance.now() / 1000;
    const px = event.clientX / width, py = event.clientY / height;
    const glaring = grudge.target && now < grudge.target.until;
    if (!glaring && (grudge.target || now - grudge.lastTap > RAPID)) {
      grudge.taps = 0; grudge.fish = null; grudge.target = null;
    }
    grudge.lastTap = now;
    grudge.taps++;
    if (grudge.taps < ANNOYED_AT) return;
    if (!grudge.fish || grudge.fish.removed) {
      grudge.fish = fish.filter(f => !f.removed && !f.pose && f.x >= 0 && f.x <= 1 && f.y >= 0 && f.y <= 1)
        .sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))[0] || null;
    }
    if (!grudge.fish) { grudge.taps = 0; return; }
    if (grudge.taps === ANNOYED_AT) {
      grudge.bangAt = now;
      const f = grudge.fish;
      const direction = Math.sign(px - f.x) || Math.sign(f.vx) || 1;
      const offset = Math.min(32, fishGeometry(f).h * .45 + 8) / height;
      grudge.target = {
        startX: f.x, startY: f.y, direction, x: px,
        y: Math.max(shallowest(), Math.min(.9, py + (py > .84 ? -offset : offset))),
        until: now + WARNING_LENGTH + 2.4
      };
      warningSting(grudge.target).catch(() => {});
    }
    if (grudge.target && now - grudge.bangAt >= WARNING_LENGTH) {
      // Keep the opportunity open as long as the visitor keeps tapping.
      grudge.target.until = now + 2.4;
      if (grudge.taps >= STEAL_AT && !reducedMotion) {
        grudge.target.bite = { lastX: event.clientX, lastY: event.clientY, front: event.pointerType !== 'mouse' };
      }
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
  function lockCursorInput() {
    if (inputLocked) return;
    inputLocked = true;
    press = null;
    cursorShield = document.createElement('div');
    cursorShield.id = 'fish-cursor-input-shield';
    cursorShield.setAttribute('aria-hidden', 'true');
    Object.assign(cursorShield.style, {
      position: 'fixed', inset: '0', zIndex: '2147482999',
      background: 'transparent', cursor: 'none', touchAction: 'none',
      userSelect: 'none', pointerEvents: 'auto'
    });
    document.body.append(cursorShield);
    document.dispatchEvent(new CustomEvent('aquarium:cursor-locked'));
  }
  function unlockCursorInput() {
    inputLocked = false;
    cursorShield?.remove();
    cursorShield = null;
  }
  function blockCursorAction(event) {
    const id = event.pointerId;
    if (inputLocked && event.type === 'pointerdown') blockedPointers.add(id);
    const blockedRelease = ['pointerup', 'pointercancel'].includes(event.type) && blockedPointers.has(id);
    if (blockedRelease) {
      blockedPointers.delete(id);
      suppressClickUntil = performance.now() + 400;
    }
    if (!inputLocked && !blockedRelease &&
        !(event.type === 'click' && performance.now() < suppressClickUntil)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  // Capture before app controls. Leave pointermove free for tugging.
  for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup',
    'click', 'dblclick', 'auxclick', 'contextmenu', 'dragstart', 'selectstart', 'wheel', 'touchstart', 'touchend']) {
    window.addEventListener(type, blockCursorAction, { capture: true, passive: false });
  }
  function endHeist() {
    const heist = grudge.heist;
    grudge.heist = null;
    unlockCursorInput();
    window.sparkleHeld = false;
    if (heist?.fish) { heist.fish.zoom = 1; heist.fish.frontal = 0; heist.fish.pitch = 0; }
    if (heist?.front) return; // the finger biter just swims on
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
  function tapAvoidance(f, now, dt) {
    if (!glassTap || drain.stage !== 0) return { x: 0, y: 0 };
    const level = glassTap.intensity;
    const age = (now - glassTap.at) / 1000;
    const duration = 1.65 + .55 * (level - 1);
    if (age >= duration) return { x: 0, y: 0 };
    const dx = f.x * width - glassTap.x;
    const dy = f.y * height - glassTap.y;
    const distance = Math.hypot(dx, dy);
    const radius = Math.hypot(width, height) * (.34 + .09 * (level - 1));
    if (distance >= radius) return { x: 0, y: 0 };
    const proximity = Math.sqrt(1 - distance / radius);
    const fade = Math.min(1, (duration - age) / .8);
    let nx = distance < 1 ? Math.sign(f.vx || 1) : dx / distance;
    let ny = distance < 1 ? 0 : dy / distance;
    const edge = Math.min(.16, Math.max(.075, 60 / width));
    const hasRoom = nx < 0 ? f.x > edge + .02 : f.x < 1 - edge - .02;
    if (!hasRoom) { nx = 0; ny = Math.sign(ny || (.5 - f.y)); }
    if (Math.abs(nx) > .16) {
      const desired = Math.sign(nx) * Math.abs(f.initial.vx);
      const steer = Math.min(1, dt * (5 + level) * proximity * fade);
      f.vx += (desired - f.vx) * steer;
    }
    const strength = Math.min(98, 48 + 19 * (level - 1)) * proximity * fade;
    return { x: nx * strength / width, y: ny * strength / height };
  }
  // Returns true when this fish's movement was handled here.
  function updateGrudge(f, dt) {
    if (f !== grudge.fish) return false;
    const wall = performance.now() / 1000;
    if (grudge.target && wall - grudge.bangAt < PASS_SECONDS) {
      swimBy(f, wall, dt);
      return true;
    }
    if (grudge.target?.bite && wall - grudge.bangAt >= WARNING_LENGTH && wall < grudge.target.until && !reducedMotion) {
      try { fadeWarning(); ding(); } catch { /* Audio is optional. */ }
      grudge.heist = { phase: 'charge', started: wall, pull: 0, tug: 0, ...grudge.target.bite };
      grudge.target = null;
      grudge.taps = 0;
    }
    if ((grudge.heist && !grudge.heist.front) || (!grudge.heist && grudge.target)) turn(f, dt);
    const now = elapsed;
    const heist = grudge.heist;
    // Every trip through the surface, up or down, makes a splash.
    const wet = f.y > waterline();
    if (heist && f.wet !== undefined && wet !== f.wet) splash(f.x * width, wet ? 1 : .7);
    f.wet = wet;
    const tilt = (goal, speed = 9) => { f.pitch = (f.pitch || 0) + (goal - (f.pitch || 0)) * Math.min(1, dt * speed); };
    if (heist?.front) {
      heist.fish = f;
      heist.at0 ??= now;
      const ease = (a, b, k) => a + (b - a) * Math.min(1, k);
      if (heist.phase === 'charge') {
        // Swim to the finger, side on.
        turn(f, dt);
        const tx = mouse.x / width, ty = mouse.y / height;
        const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx * width, dy * height);
        const step = Math.min(1, (700 * dt) / Math.max(1, d));
        f.x += dx * step; f.y += dy * step;
        f.vx = (dx < 0 ? -1 : 1) * .03;
        if (d < 40 || now - heist.at0 > 2.5) {
          heist.phase = 'face'; heist.faceAt = now; heist.yaw0 = f.yaw ?? 0;
          // Big enough to see around the finger: about 80% of a phone's width
          // (at most 360 px) when he faces you, and bigger still at the chomp.
          const span = Math.min(width * .8, 360);
          heist.zFace = Math.max(1.55, span / Math.max(1, fishGeometry(f).w));
          heist.zSnap = heist.zFace * 1.25;
        }
      } else if (heist.phase === 'face') {
        // Turn to face you, come right up to the glass and open wide...
        const t = now - heist.faceAt;
        f.yaw = ease(heist.yaw0, Math.PI / 2, t / .35);
        f.frontal = ease(0, .34, t / .35);
        f.zoom = ease(1, heist.zFace ?? 1.55, t / .5);
        f.x += (mouse.x / width - f.x) * Math.min(1, dt * 8);
        f.y += (mouse.y / height - f.y) * Math.min(1, dt * 8);
        heist.open = Math.min(1, Math.max(0, (t - .15) / .4));
        if (t >= .62) { heist.phase = 'snap'; heist.snapAt = now; }
      } else if (heist.phase === 'snap') {
        // ...lunge at the finger and CHOMP.
        const t = now - heist.snapAt;
        f.zoom = ease(heist.zFace ?? 1.55, heist.zSnap ?? 1.95, t / .08);
        heist.open = Math.max(0, 1 - t / .06);
        if (!heist.chomped && t >= .05) {
          heist.chomped = true;
          chomp();
          try { navigator.vibrate?.([40, 30, 70]); } catch { /* not supported */ }
        }
        // Shake his head with it clamped, like he's got hold of something.
        f.x += (Math.sin(t * 46) * 4 * Math.min(1, t * 4)) / width;
        if (t >= .7) { heist.phase = 'retreat'; heist.backAt = now; }
      } else if (heist.phase === 'retreat') {
        const t = now - heist.backAt;
        f.zoom = ease(heist.zSnap ?? 1.95, 1, t / .7);
        f.frontal = ease(.34, 0, t / .7);
        heist.open = 0;
        const side = f.x < .5 ? 1 : -1;
        f.yaw = ease(Math.PI / 2, side > 0 ? 0 : Math.PI, t / .7);
        f.vx = side * .03;
        if (f.y < shallowest()) f.y += (shallowest() + .03 - f.y) * Math.min(1, dt * 7); // back in the water
        if (t >= .7) { grudge.target = null; endHeist(); }
      }
      if (now - heist.at0 > 8) endHeist();
      return true;
    }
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
        tilt(mouse.y < waterline() * height ? Math.max(-1, Math.min(0, Math.atan2(dy * height, Math.abs(dx * width) + 1))) : 0);
        if (Math.hypot(mouth.x - mouse.x, mouth.y - mouse.y) < 70 || (heist.at0 !== undefined && now - heist.at0 > 3)) {
          heist.phase = 'bite';
          heist.biteAt = now;
          // Up in the air there's no hanging about: snap at the top of the leap.
          heist.air = mouse.y < waterline() * height;
          heist.snap = heist.air ? .18 : .42;
        }
        heist.at0 ??= now;
      } else if (heist.phase === 'bite') {
        // Face the pointer, open wide, then lunge and clamp down on it.
        const t = now - heist.biteAt;
        const facing = mouse.x >= f.x * width ? 1 : -1;
        f.vx = facing * .03;
        const reach = fishGeometry(f).w * (.46 + (t > heist.snap ? .05 : -.08));
        const tx = (mouse.x - facing * reach) / width, ty = mouse.y / height;
        f.x += (tx - f.x) * Math.min(1, dt * 10);
        f.y += (ty - f.y) * Math.min(1, dt * 10);
        if (heist.air) tilt(-.35);
        if (t >= heist.snap && !heist.chomped) {
          heist.chomped = true;
          chomp();
          window.sparkleHeld = true; // the sparkle trail goes down his throat
          lockCursorInput();
        }
        if (t >= heist.snap + .08) {
          heist.side = f.vx < 0 ? -1 : 1; // straight on, the way he's facing, without letting go
          heist.lastX = mouse.x; heist.lastY = mouse.y;
          // A fancy animated cursor gets shaken off first; the plain arrow is what he keeps.
          heist.phase = animatedCursor() ? 'shake' : 'drag';
          heist.shakeAt = now;
          heist.homeY = f.y;
          if (heist.air) { heist.next = heist.phase; heist.phase = 'fall'; heist.vx = heist.side * 150; heist.vy = -170; }
          document.documentElement.classList.add('fish-has-cursor');
          cursorArt().style.display = '';
        }
      } else if (heist.phase === 'fall') {
        // He got it, but he's a fish in midair. Down he goes, pointer and all,
        // and only carries on once he's properly under water again.
        if (wet) { heist.vy += (150 - heist.vy) * Math.min(1, dt * 7); heist.vx *= Math.max(0, 1 - dt * 2); }
        else heist.vy += 1900 * dt;
        f.x += heist.vx * dt / width; f.y += heist.vy * dt / height;
        f.vx = heist.side * .03;
        tilt(wet ? .25 : Math.max(-.5, Math.min(1, Math.atan2(heist.vy, 320))));
        const m = mouthOf(f);
        cursorArt().style.transform = `translate(${m.x - 2}px, ${m.y - 4}px) rotate(${heist.side * -20}deg)`;
        const cursor = animatedCursor();
        if (cursor) placeFlung(cursor, m.x, m.y, heist.side * -26);
        if (f.y >= shallowest() + .03) {
          heist.phase = heist.next;
          heist.shakeAt = now; heist.homeY = f.y;
          heist.lastX = mouse.x; heist.lastY = mouse.y;
        }
      } else if (heist.phase === 'shake') {
        tilt(0);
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
        if (f.y < shallowest()) f.y += Math.min(shallowest() - f.y, dt * .4); // grabbed at the surface: pull it under
        tilt(0);
        f.vx = heist.side * .03;
        const m = mouthOf(f);
        const shake = Math.sin(now * 40) * 3;
        cursorArt().style.transform = `translate(${m.x - 2}px, ${m.y - 4 + shake}px) rotate(${heist.side * -20 + shake * 2}deg)`;
        if ((heist.side > 0 && f.x > 1.15) || (heist.side < 0 && f.x < -.15)) { heist.phase = 'gone'; heist.goneAt = now; cursorArt().style.display = 'none'; }
      } else if (heist.phase === 'gone') {
        if (now - heist.goneAt > 1.3) endHeist();
      }
      if (window.sparkleHeld && heist.phase !== 'gone') {
        const m = mouthOf(f);
        window.x = m.x + (window.scrollX || 0); // js/sparklecursor.js reads these
        window.y = m.y + (window.scrollY || 0);
      }
      if (now - (heist.at0 ?? now) > 14) endHeist(); // never keep the pointer for long
      return true;
    }
    if (grudge.target && wall < grudge.target.until) {
      f.x += f.vx * dt;
      if (f.x < .04 || f.x > .96) f.vx = f.x < .04 ? .035 : -.035;
      f.pitch *= Math.max(0, 1 - dt * 9);
      return true;
    }
    if (grudge.target && wall >= grudge.target.until) { grudge.taps = 0; grudge.target = null; f.vx = Math.sign(f.vx || 1) * .02; }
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
      y: -.17 + (cruisingDepth(f) + .17) * descent,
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
    if (changed) {
      glassTap = null;
      fadeWarning();
      if (grudge.heist) endHeist();
      grudge.target = null; grudge.fish = null; grudge.taps = 0; grudge.bangAt = -10;
    }
    const wasSettled = drain.progress >= 1;
    drain = {
      stage: state.stage,
      progress: reducedMotion && state.stage >= 4 ? 1 : Math.max(0, Math.min(1, state.progress || 0)),
      level: Math.max(0, Math.min(1.05, state.level || 0)),
      anchor: state.anchor || drain.anchor, outlet: state.outlet || state.anchor || drain.outlet,
      repair: state.repair || '',
    };
    if (state.stage === 0 || state.stage === 3) {
      for (const f of fish) Object.assign(f, f.initial, { y: cruisingDepth(f), vy: 0, removed: false, flight: null, restock: null, pose: null, facing: undefined, yaw: undefined });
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

    const full = scene === 'starlight' ? .33 : 0;
    if (scene !== 'starlight' && drain.stage >= 4 && drain.level > full) {
      const surface = Math.min(height + 20, drain.level * height);
      // The exposed part loses its cool water tint and becomes slightly brighter.
      const air = context.createLinearGradient(0, 0, 0, height);
      air.addColorStop(0, 'rgba(194, 226, 230, .13)');
      air.addColorStop(1, 'rgba(255, 230, 181, .12)');
      context.fillStyle = air;
      context.fillRect(0, full * height, width, Math.min(height, surface) - full * height);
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

    if (scene === 'starlight' && drain.stage >= 4) window.drawAquariumCity?.(context, width, height, drain.level);

    if (sprites.naturalWidth) {
      const nominalWidth = baseWidth();
      const drawTime = performance.now() / 1000;
      const showCatfish = catfishSprites.naturalWidth > 0 ? catfishBlend : 0;
      for (const f of fish) {
        if (f.removed) continue;
        const [cropX, cropY, cropW, cropH] = regions[f.sprite];
        const fishWidth = nominalWidth * f.size;
        const fishHeight = fishWidth * cropH / cropW;
        context.save();
        const pose = f.pose;
        const yaw = f.yaw ?? (f.vx < 0 ? Math.PI : 0);
        const naturalSwim = window.drawAquariumFish && !reducedMotion && !pose &&
          document.documentElement.dataset.fish !== 'classic' && !(grudge.heist && grudge.fish === f);
        context.translate((pose?.x ?? f.x) * width, (pose?.y ?? f.y) * height + (pose ? 0 : Math.sin(elapsed * 1.4 + f.phase) * 7));
        if (naturalSwim) {
          const zoom = f.zoom ?? 1;
          const lean = Math.sin(yaw) * .09 + Math.sin(elapsed * 1.8 + f.phase) * .025;
          context.scale(zoom, zoom);
          context.rotate((f.pitch || 0) + lean);
          const drawAtlas = (atlas, opacity, headOn) => {
            const sx = atlas.naturalWidth / 1536, sy = atlas.naturalHeight / 1024;
            window.drawAquariumFish(context, atlas, [cropX * sx, cropY * sy, cropW * sx, cropH * sy],
              f, fishWidth, fishHeight, yaw, elapsed, opacity, headOn);
          };
          if (showCatfish < 1) drawAtlas(sprites, .92 * (1 - showCatfish), true);
          if (showCatfish > 0) drawAtlas(catfishSprites, .92 * showCatfish, false);
          context.restore();
          continue;
        }
        if (pose) { context.rotate(pose.rotation); context.scale(pose.scale * (pose.mirror ?? 1), pose.scale); }
        else {
          const side = Math.cos(yaw);
          // Never quite a zero-width line: edge-on, a fish is a thin sliver.
          // Head-on (biting a finger) he's narrow but not a sliver, and nearer the glass.
          const zoom = f.zoom ?? 1;
          context.scale(zoom, zoom);
          context.scale((side < 0 ? -1 : 1) * Math.max(.07, Math.abs(side), f.frontal ?? 0), 1 + Math.abs(Math.sin(yaw)) * .05);
          if (f.pitch) context.rotate(f.pitch);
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
      const since = drawTime - grudge.bangAt;
      if (angry && !angry.removed && grudge.target && since < WARNING_LENGTH) {
        const { h } = fishGeometry(angry);
        const pop = Math.min(1, since / .12);
        const x = Math.max(14, Math.min(width - 14, angry.x * width));
        const center = angry.y * height + Math.sin(elapsed * 1.4 + angry.phase) * 7;
        const y = Math.max(27, center - h * .55 - 26 - Math.sin(Math.min(1, since * 6) * Math.PI) * 8);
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
      if (angry && heist?.front && ['face', 'snap', 'retreat'].includes(heist.phase) && (angry.frontal ?? 0) > .15) {
        const { h } = fishGeometry(angry);
        const zoom = angry.zoom ?? 1;
        const y = angry.y * height + Math.sin(elapsed * 1.4 + angry.phase) * 7 + h * .08 * zoom;
        context.save();
        context.globalAlpha = Math.min(1, ((angry.frontal ?? 0) - .15) / .2);
        drawFrontMouth(angry.x * width, y, h * .34 * zoom, heist.open ?? 0, lipTone(angry));
        context.restore();
      }
      if (angry && heist && !heist.front && ['bite', 'fall', 'shake', 'drag'].includes(heist.phase)) {
        const t = heist.phase === 'bite' ? elapsed - heist.biteAt : 1;
        // Opens, holds, then snaps shut (at 0.42 s, or sooner in midair) and stays clamped.
        const snap = heist.snap ?? .42;
        const open = heist.phase !== 'bite' ? 0 : t < snap * .7 ? t / (snap * .7) : t < snap ? 1 : Math.max(0, 1 - (t - snap) / .06);
        const m = mouthOf(angry);
        const side = Math.cos(angry.yaw ?? (angry.vx < 0 ? Math.PI : 0));
        // The jaws turn with the body (narrow when he's edge-on).
        drawJaws(m.x, m.y, (side < 0 ? -1 : 1) * Math.max(.07, Math.abs(side)), fishGeometry(angry).h * .5, open, lipTone(angry), angry.pitch || 0);
      }
    }

    if (splashes.length) drawSplashes();

    // Fine glassy bubbles; keep these subtle so the original stars read through.
    context.lineWidth = 1;
    for (let i = 0; i < (drain.level >= 1 ? 0 : 25); i++) {
      const x = (.05 + ((i * 41) % 91) / 100) * width + Math.sin(elapsed + i) * 3;
      const y = drain.level * height + ((i * .137 - elapsed * (.008 + i % 4 * .002)) % 1 + 1) % 1 * height * (1 - drain.level);
      if (scene === 'starlight' && y < height * .36) continue;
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
      const avoidance = tapAvoidance(f, now, dt);
      // After a knock has stopped pushing him, each fish glides back to his
      // own depth and cruising speed, so nobody stays hiding in the plants.
      if (avoidance.x || avoidance.y) f.spookedAt = now;
      else if (drain.stage === 0 && now - (f.spookedAt ?? -Infinity) > 900) {
        const off = cruisingDepth(f) - f.y;
        if (Math.abs(off) > .002) f.y += Math.sign(off) * Math.min(Math.abs(off), dt * Math.max(.02, Math.abs(off) * .9));
        const cruise = Math.abs(f.initial.vx), speed = Math.abs(f.vx);
        if (cruise && Math.abs(speed - cruise) > .0004) f.vx = Math.sign(f.vx || f.initial.vx) * (speed + (cruise - speed) * Math.min(1, dt * 1.2));
      }
      f.vx = Math.max(-.035, Math.min(.035, f.vx));
      f.vy *= Math.max(0, 1 - dt * 1.4);
      // Frantic while the water's being sucked down the hole; once the front's
      // gone they're just trying to hold their place in the rushing water.
      const panic = drain.stage === 4 ? 12 : drain.stage === 5 ? 3 : 1;
      // Turning: rather than mirroring in one frame, the fish yaws round over
      // about half a second (drawn as a horizontal squeeze through edge-on),
      // easing off while it turns. A small dead zone stops a fish dithering
      // during normal cruising.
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
      const waterTop = lowWater ? Math.min(floor - .025, drain.level + .045) : scene === 'starlight' ? .42 : .09;
      // Let go in midair (Escape)? Drop back in rather than blink there.
      const rise = !lowWater && f.y < waterTop ? Math.min(waterTop, f.y + dt * .9) : waterTop;
      f.y = Math.max(rise, Math.min(lowWater ? floor : .87, f.y));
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
    if (document.hidden) {
      fadeWarning();
      if (grudge.heist) endHeist();
      cancelAnimationFrame(frame); frame = 0;
    }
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
