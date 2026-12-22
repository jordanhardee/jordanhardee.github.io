// Office-era Clippy animation coordinates from Clippy.JS (see assets/clippy/README.md).
(function () {
  'use strict';
  const root = document.getElementById('xp-clippy');
  const sprite = document.getElementById('xp-clippy-sprite');
  const message = document.getElementById('xp-clippy-message');
  const next = document.getElementById('xp-clippy-next');
  const close = document.getElementById('xp-clippy-close');
  if (!root || !sprite || !message || !next || !close) return;

  const tour = [
    'Welcome to my website. Would you like a tour?',
    'Website tour (TBA)'
  ];
  const frames = {"show":[[2728,0,45],[2604,0,45],[2480,0,45],[0,0,45]],"wave":[[0,0,100],[1116,1767,100],[1240,1767,100],[1364,1767,100],[1488,1767,100],[1612,1767,100],[1736,1767,100],[2108,1767,100],[2232,1767,100],[2356,1767,100],[2480,1767,100],[2604,1767,100],[2728,1767,100],[0,0,100]],"explain":[[0,0,100],[1116,186,100],[1240,186,100],[1364,186,900],[1240,186,100],[1116,186,100],[0,0,100]],"look":[[0,0,100],[868,1488,100],[992,1488,100],[1116,1488,1200],[1240,1488,100],[1364,1488,100],[0,0,100]],"blink":[[0,0,100],[1116,186,100],[1240,186,100],[1364,186,900],[1240,186,100],[1116,186,100],[0,0,100]]};
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timer = 0;
  let step = 0;
  let active = false;
  let idleIndex = 0;
  const idle = ['blink', 'look'];
  const rest = () => { sprite.style.backgroundPosition = '0px 0px'; };

  function stop() {
    window.clearTimeout(timer);
    timer = 0;
  }
  function scheduleIdle() {
    if (!active || reduced.matches) return;
    timer = window.setTimeout(() => {
      play([idle[idleIndex++ % idle.length]], scheduleIdle);
    }, 5500 + Math.random() * 3500);
  }
  function play(names, done = scheduleIdle) {
    stop();
    if (!active) return;
    if (reduced.matches) { rest(); return; }
    const sequence = names.flatMap(name => frames[name]);
    let i = 0;
    function tick() {
      if (!active) return;
      if (i === sequence.length) { rest(); done(); return; }
      const [x, y, duration] = sequence[i++];
      sprite.style.backgroundPosition = x < 0 ? '0px 0px' : `${-x}px ${-y}px`;
      timer = window.setTimeout(tick, duration);
    }
    tick();
  }
  function render() {
    message.textContent = tour[step];
    next.hidden = step === tour.length - 1;
  }
  function show() {
    stop();
    active = true;
    step = 0;
    render();
    root.hidden = false;
    rest();
    play(['show', 'wave']);
  }
  function dismiss() {
    active = false;
    stop();
    root.hidden = true;
  }

  next.addEventListener('click', () => {
    if (!active || step >= tour.length - 1) return;
    step++;
    render();
    close.focus();
    play(['explain']);
  });
  close.addEventListener('click', dismiss);
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.stopPropagation(); dismiss(); }
  });
  document.addEventListener('xp:show-clippy', show);
  reduced.addEventListener?.('change', () => {
    stop();
    rest();
    scheduleIdle();
  });

  // Wait for the site's existing boot screen, without ever delaying the desktop.
  const booting = () => document.documentElement.classList.contains('libreboot-booting');
  if (booting()) {
    const observer = new MutationObserver(() => {
      if (!booting()) { observer.disconnect(); show(); }
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  } else {
    show();
  }
})();
