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
    [null, 'Welcome to my website. Would you like a tour?'],
    ['#xp-start-button', 'Before you open the Start menu for the first time, make sure your computer’s sound is all the way up!'],
    ['cyberchef', 'Open Jordan’s custom, mobile-friendly version of CyberChef here. He hosts it right on this site.'],
    ['mitre-atlas', 'Explore MITRE ATLAS and MITRE ATT&CK for TTPs (tactics, techniques, and tuna).', 'mitre-attack'],
    ['biblio', 'Learning Esperanto? Biblio is an Esperanto–English interlinear Bible. Read the two languages side by side.'],
    ['#bitcoin-wallet-shortcut', 'Jordan’s Bitcoin wallet. Don’t open that! There’s lots of secret financial information inside.'],
    ['#ios-folder-shortcut', 'Here’s Jordan’s iPod touch from back in the day.'],
    ['internet-explorer', 'Let’s open Internet Explorer. I want to show you something on the My Web Search toolbar.'],
    ['#ie-cursor-phreak', 'Click Cursor Mania to see CursorPhreak, Jordan’s take on Cursor Mania for modern computers. Let me open it for you.'],
    ['.cursor-phreak-panel .xp-app-header', 'Try a cursor! When you’re ready, I’ll close these windows and show you what’s down in the corner.'],
    ['release-cats', 'Whatever you do, DO NOT release the cats.'],
    ['#messenger-shortcut', 'Open AIM to chat live with other people visiting the site.'],
    ['guestbook', 'Feel free to leave a message in our guestbook!'],
    [null, 'There are lots of other Easter eggs to discover. Have fun and keep it real!']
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

  const opened = new Set();
  const rings = [];
  let targets = [];
  let flight;
  const resolve = key => document.querySelector(/^[.#]/.test(key) ? key : '[data-app="' + key + '"]');
  function openWindow(name, launcher) {
    const panel = document.querySelector('.xp-app-window[data-window="' + name + '"]');
    if (panel?.classList.contains('module-closed')) opened.add(name);
    if (launcher) resolve(launcher)?.click();
    else document.dispatchEvent(new CustomEvent('xp:open-window', {detail:{window:name}}));
  }
  function cleanup() {
    for (const name of [...opened].reverse()) {
      document.dispatchEvent(new CustomEvent('xp:close-window', {detail:{window:name}}));
    }
    opened.clear();
    rings.splice(0).forEach(ring => ring.remove());
    targets = [];
  }
  function position(animate = false) {
    if (!active) return;
    const before = root.getBoundingClientRect();
    flight?.cancel();
    const w = root.offsetWidth, h = root.offsetHeight;
    const clamp = (v, max) => Math.max(9, Math.min(max - 9, v));
    let x = (innerWidth - w)/2, y = (innerHeight - h)/2;
    const boxes = targets.map((el, i) => {
      const b = el.getBoundingClientRect();
      const ring = rings[i];
      ring.hidden = !b.width || !b.height;
      Object.assign(ring.style, {left:b.left+'px', top:b.top+'px', width:b.width+'px', height:b.height+'px'});
      return b;
    }).filter(b => b.width && b.height);
    if (boxes.length) {
      const left = Math.min(...boxes.map(b => b.left)), right = Math.max(...boxes.map(b => b.right));
      const top = Math.min(...boxes.map(b => b.top)), bottom = Math.max(...boxes.map(b => b.bottom));
      const cx = (left+right-w)/2, cy = (top+bottom)/2-h+45;
      const above = [cx,top-h-18], below = [cx,bottom+18];
      const sides = [[right+18,cy],[left-w-18,cy]];
      const choices = targets[0].id === 'xp-start-button' ? [above,...sides,below] : [...sides,above,below];
      [x,y] = choices.find(([a,b]) => (a+w <= left-8 && a>=8) || (a>=right+8 && a+w<=innerWidth-8)
        || (b>=8 && b+h<=top-8) || (b>=bottom+8 && b+h<=innerHeight-8)) || (top>innerHeight/2 ? above : below);
    }
    x = Math.round(clamp(x,innerWidth-w));
    y = Math.round(clamp(y,innerHeight-h));
    root.style.transform = 'translate('+x+'px,'+y+'px)';
    if (animate && !reduced.matches) {
      const dx = before.left-x, dy = before.bottom-y-h;
      flight = root.animate([
        {translate:dx+'px '+dy+'px'},
        {translate:dx/2+'px '+Math.max(-y+8,dy/2-48)+'px', rotate:dx>0?'-6deg':'6deg'},
        {translate:'0 0',rotate:'0deg'}
      ], {duration:580,easing:'ease-in-out'});
    }
  }
  function render() {
    const [key, text, extra] = tour[step];
    if (key === '#ie-cursor-phreak') openWindow('internet-explorer');
    if (key === '.cursor-phreak-panel .xp-app-header') openWindow('cursor-phreak', '#ie-cursor-phreak');
    if (key === 'release-cats') cleanup();
    rings.splice(0).forEach(ring => ring.remove());
    targets = [key,extra].filter(Boolean).map(resolve).filter(Boolean);
    for (const target of targets) {
      if (!target.closest('.desktop-app-icons.fit-mobile')) {
        target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      }
      const ring = document.createElement('div');
      ring.className = 'xp-tour-ring';
      document.body.append(ring);
      rings.push(ring);
    }
    const last = step === tour.length-1;
    message.textContent = text + (last && new Date().getDay() === 5 ? ' And happy Floppa Friday!' : '');
    next.textContent = !step ? 'Yes' : last ? 'Done' : 'Next >';
    position(step > 0);
  }
  function show() {
    cleanup();
    active = true;
    step = 0;
    root.hidden = false;
    render();
    rest();
    play(['show','wave']);
  }
  function dismiss() {
    active = false;
    stop();
    flight?.cancel();
    root.hidden = true;
    cleanup();
  }
  next.addEventListener('click', () => {
    if (!active) return;
    if (step === tour.length-1) return dismiss();
    step++;
    render();
    next.focus({preventScroll:true});
    play([step === tour.length-1 ? 'wave' : 'explain']);
  });
  window.addEventListener('resize', () => position());
  document.addEventListener('scroll', () => {
    if (active && targets.length && !flight?.pending && flight?.playState !== 'running') position();
  }, true);
  close.addEventListener('click', dismiss);
  document.addEventListener('keydown', event => {
    if (active && event.key === 'Escape') dismiss();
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
