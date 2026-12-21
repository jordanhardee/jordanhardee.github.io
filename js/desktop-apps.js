// A desktop shortcut for every app in Start > All Programs. The icons are built
// from the Start menu itself so the two lists never drift apart; clicking one
// does exactly what its Start menu entry does (casino gates and all).
(function () {
  'use strict';

  const list = document.getElementById('xp-program-list');
  const desk = document.getElementById('desktop-app-icons');
  if (!list || !desk) return;

  const seen = new Set();
  const entries = [...list.querySelectorAll('[data-open-window], #xp-hack-planet')].filter(item => {
    const key = item.dataset.openWindow || item.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // Media Player first, like a pinned shortcut.
  entries.sort((a, b) => Number(b.dataset.openWindow === 'media-player') - Number(a.dataset.openWindow === 'media-player'));

  for (const item of entries) {
    const key = item.dataset.openWindow || item.id;
    const short = {
      'wikipedia-featured': 'Wikipedia', 'patrick-stewart': 'Stewart Memorial', 'threat-intel': 'Threat Wire',
      'brainrot-slots': 'Brainrot Bonanza', 'graph-calculator': 'Graphing Calc', 'release-cats': 'Release the Cats',
      guestbook: 'Guestbook', 'xp-hack-planet': 'Hack the Planet', 'unit-converter': 'Unit Converter',
      stellarium: 'Stellarium', 'mitre-attack': 'MITRE ATT&CK', doom: 'DOOM',
    };
    const label = short[key] || item.querySelector('strong')?.textContent.trim().replace(/\.exe$/, '') || key;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'xp-app-shortcut';
    button.dataset.app = key;
    button.title = `Open ${label}`;
    const art = item.querySelector('.xp-app-icon, .xp-task-icon, .xp-menu-image-icon');
    const icon = art ? art.cloneNode(true) : document.createElement('span');
    icon.removeAttribute('id');
    icon.classList.add('xp-app-shortcut-icon');
    icon.setAttribute('aria-hidden', 'true');
    if (icon.tagName === 'IMG') icon.alt = '';
    const text = document.createElement('span');
    text.className = 'xp-app-shortcut-label';
    text.textContent = label;
    button.append(icon, text);
    button.addEventListener('click', () => {
      const start = document.getElementById('xp-start-menu');
      const wasHidden = start?.hidden;
      item.click();
      // Start menu entries close the menu; make sure a desktop click leaves it shut.
      if (start && wasHidden) start.hidden = true;
    });
    desk.append(button);
  }

  // Move existing nodes so game launchers, touch handlers and drag state survive.
  const museum = document.querySelector('.desktop-icon-museum');
  const vintage = [...museum.querySelectorAll('.nostalgia-icon-grid > *')];
  const apps = [...desk.children];
  desk.classList.add('nostalgia-icon-grid');
  museum.replaceChildren(desk);
  for (let i = 0; i < Math.max(vintage.length, apps.length); i++) {
    if (vintage[i]) desk.append(vintage[i]);
    if (apps[i]) desk.append(apps[i]);
  }

  // Fill down like XP Auto Arrange. When there is too little horizontal
  // space, scroll the left grid vertically and leave the glass accessible.
  function arrange() {
    const style = getComputedStyle(desk);
    const cell = parseFloat(style.getPropertyValue('--cell'));
    const row = parseFloat(style.getPropertyValue('--row'));
    const count = [...desk.querySelectorAll(':scope > :not(#linux-desktop), #linux-desktop > button')]
      .filter(el => { const st = getComputedStyle(el); return st.display !== 'none' && st.position !== 'fixed'; }).length;
    const rows = Math.max(1, Math.floor(desk.clientHeight / row));
    const limit = Math.max(1, Math.floor(innerWidth * .57 / cell));
    const columns = Math.min(limit, Math.ceil(count / rows));
    desk.style.setProperty('--rows', Math.max(rows, Math.ceil(count / columns)));
    desk.style.overflow = rows * columns < count ? 'auto' : 'visible';
    desk.style.width = columns * cell + 'px';
    const free = innerWidth - columns * cell - 25;
    const width = Math.min(Math.max(150, innerWidth * .23), 315, Math.max(50, free));
    const right = Math.min(free - width + 7, Math.max(14, innerWidth * .13));
    document.documentElement.style.setProperty('--glass-width', width + 'px');
    document.documentElement.style.setProperty('--glass-right', right + 'px');
  }
  arrange();
  window.addEventListener('resize', arrange);
  new MutationObserver(arrange).observe(desk, { childList:true, subtree:true });
  new MutationObserver(arrange).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
