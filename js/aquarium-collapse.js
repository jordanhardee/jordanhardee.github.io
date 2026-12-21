// When the aquarium's front pane shatters (stage 5), the desktop comes down
// with it: icons and the visitor counter lose their grip and fall off the
// screen, and the JordanHardee.com title, held up at two invisible points, loses its
// right one, swings down from the left one, then drops away. Repairing the
// glass puts everything back. Movement is plain gravity, step by step.
(function () {
  'use strict';

  const title = document.querySelector('.desktop-site-title');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const GRAVITY = 2600; // px/s²
  let bodies = [];
  let frame = 0;
  let last = 0;
  let collapsed = false;
  let swing = null;

  // ---------- The two thumbtacks ----------
  const pins = ['left', 'right'].map(side => {
    const pin = document.createElement('span');
    pin.className = `title-pin title-pin-${side}`;
    pin.setAttribute('aria-hidden', 'true');
    document.body.append(pin);
    return pin;
  });
  function textBox() {
    if (!title) return null;
    const range = document.createRange();
    range.selectNodeContents(title);
    const box = range.getBoundingClientRect();
    return box.width ? box : null;
  }
  function placePins() {
    const box = textBox();
    pins.forEach(pin => { pin.hidden = !box; });
    if (!box || collapsed) return;
    const inset = Math.min(18, box.width * .03);
    pins[0].style.left = `${box.left + inset}px`;
    pins[1].style.left = `${box.right - inset}px`;
    pins.forEach(pin => { pin.style.top = `${box.top + box.height * .22}px`; });
  }
  window.addEventListener('resize', placePins);
  document.fonts?.ready.then(placePins);
  window.addEventListener('load', placePins);
  setTimeout(placePins, 600);
  document.addEventListener('libreboot:booted', () => setTimeout(placePins, 50));

  // ---------- Falling things ----------
  function fallers() {
    const icons = [...document.querySelectorAll('#desktop-app-icons > *, .desktop-app-icons > button')]
      .filter(el => el.offsetParent !== null && el.getBoundingClientRect().height > 0);
    const counter = document.getElementById('site-visit-counter');
    if (counter && !counter.hidden) icons.push(counter);
    return [...new Set(icons)];
  }
  function drop(el, delay, kick = 1) {
    const box = el.getBoundingClientRect();
    bodies.push({
      el, delay, x: 0, y: 0, rot: 0, gone: false,
      vx: (Math.random() - .5) * 140 * kick, vy: -Math.random() * 120 * kick,
      vr: (Math.random() - .5) * 360 * kick, // deg/s
      limit: window.innerHeight - box.top + box.height + 60,
    });
    el.classList.add('is-falling');
  }

  function collapse() {
    if (collapsed) return;
    collapsed = true;
    if (reduced.matches) {
      fallers().forEach(el => el.classList.add('is-fallen'));
      title?.classList.add('is-fallen');
      pins.forEach(pin => pin.classList.add('is-fallen'));
      return;
    }
    // Icons let go a few at a time, lowest first, as the water rushes out.
    const items = fallers().sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
    items.forEach((el, i) => drop(el, .35 + i * .045 + Math.random() * .25));
    // The title: right tack pops at 0.6 s, the title swings on the left tack,
    // and the left tack gives way 1.9 s later.
    const box = textBox();
    if (title && box) {
      const pivotX = parseFloat(pins[0].style.left) || box.left;
      const origin = pivotX - title.getBoundingClientRect().left;
      title.style.transformOrigin = `${origin}px ${box.top + box.height * .22 - title.getBoundingClientRect().top}px`;
      swing = { at: .6, angle: 0, omega: 0, length: Math.max(120, box.right - pivotX), releaseAfter: 1.9, phase: 'pinned', x: 0, y: 0, vx: 0, vy: 0, t: 0 };
    }
    last = 0;
    frame = requestAnimationFrame(tick);
  }

  function popPin(pin, direction) {
    pin.animate([
      { translate: '0 0', rotate: '0deg', opacity: 1 },
      { translate: `${direction * 24}px -28px`, rotate: `${direction * 160}deg`, opacity: 1, offset: .25 },
      { translate: `${direction * 60}px ${window.innerHeight}px`, rotate: `${direction * 720}deg`, opacity: 1 },
    ], { duration: 1300, easing: 'cubic-bezier(.3,.0,.9,.6)', fill: 'forwards' });
  }

  function tick(now) {
    frame = 0;
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0;
    last = now;
    let active = false;
    for (const b of bodies) {
      if (b.gone) continue;
      active = true;
      if (b.delay > 0) {
        b.delay -= dt;
        // A little wobble just before it lets go.
        if (b.delay < .2) b.el.style.rotate = `${Math.sin(now / 30) * 3}deg`;
        continue;
      }
      b.vy += GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vr * dt;
      b.el.style.translate = `${b.x.toFixed(1)}px ${b.y.toFixed(1)}px`;
      b.el.style.rotate = `${b.rot.toFixed(1)}deg`;
      if (b.y > b.limit) { b.gone = true; b.el.classList.add('is-fallen'); }
    }
    if (swing && title) {
      active = true;
      swing.t += dt;
      if (swing.phase === 'pinned' && swing.t >= swing.at) { swing.phase = 'swing'; popPin(pins[1], 1); }
      if (swing.phase === 'swing') {
        // A board hanging from one end: angular acceleration 3g/(2L)·cos(angle),
        // with a little friction at the tack.
        const alpha = (3 * GRAVITY / (2 * swing.length)) * Math.cos(swing.angle * Math.PI / 180) * 180 / Math.PI;
        swing.omega += (alpha - swing.omega * 1.1) * dt;
        swing.angle += swing.omega * dt;
        if (swing.t >= swing.at + swing.releaseAfter) { swing.phase = 'fall'; popPin(pins[0], -1); swing.vx = 40; swing.vy = 0; }
      } else if (swing.phase === 'fall') {
        swing.vy += GRAVITY * dt;
        swing.x += swing.vx * dt;
        swing.y += swing.vy * dt;
        swing.angle += swing.omega * dt * .5;
        if (swing.y > window.innerHeight + 400) { swing.phase = 'gone'; title.classList.add('is-fallen'); }
      }
      if (swing.phase !== 'gone') {
        title.style.translate = `${swing.x.toFixed(1)}px ${swing.y.toFixed(1)}px`;
        title.style.rotate = `${swing.angle.toFixed(2)}deg`;
      } else swing = null;
    }
    if (active) frame = requestAnimationFrame(tick);
  }

  function restore() {
    if (!collapsed) return;
    collapsed = false;
    cancelAnimationFrame(frame);
    frame = 0;
    swing = null;
    const everything = [...bodies.map(b => b.el), ...fallers()];
    if (title) everything.push(title);
    for (const el of new Set(everything)) {
      el.classList.remove('is-falling', 'is-fallen');
      el.style.translate = '';
      el.style.rotate = '';
      if (!reduced.matches) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' });
    }
    if (title) title.style.transformOrigin = '';
    bodies = [];
    pins.forEach(pin => {
      pin.getAnimations().forEach(a => a.cancel());
      pin.classList.remove('is-fallen');
    });
    placePins();
  }

  document.addEventListener('xp:aquarium-drain', event => {
    const stage = event.detail?.stage;
    if (stage === 5) collapse();
    else if (stage === 0 || stage === 7) restore();
  });
})();
