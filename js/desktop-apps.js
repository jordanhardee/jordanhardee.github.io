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
      guestbook: 'Guestbook', 'xp-hack-planet': 'HACK THE PLANET', 'unit-converter': 'Unit Converter',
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
  // Icons that open something stay on the desktop. The purely nostalgic ones
  // that don't do anything yet (plain <div> icons) go in a To Do folder, so
  // nobody clicks Publisher and wonders why nothing happens.
  // An icon marked data-todo also goes in the folder (AIM was, until its chat
  // server is live) but still opens when clicked.
  const working = vintage.filter(el => el.matches('button, a') && !el.hasAttribute('data-todo'));
  const decorative = vintage.filter(el => !el.matches('button, a') || el.hasAttribute('data-todo'));
  desk.append(...working, ...apps);
  const todoGrid = document.getElementById('todo-folder-grid');
  if (todoGrid && decorative.length) {
    const folder = document.createElement('button');
    folder.type = 'button';
    folder.className = 'nostalgia-desktop-icon nostalgia-launcher todo-folder-shortcut';
    folder.id = 'todo-folder-shortcut';
    folder.dataset.launch = 'todo-folder';
    folder.title = 'Open the To Do folder: programs not built yet';
    const art = document.createElement('img');
    art.src = 'assets/xp-icons/folder-todo.svg';
    art.alt = '';
    const name = document.createElement('span');
    name.textContent = 'To Do';
    folder.append(art, name);
    folder.addEventListener('click', () => document.dispatchEvent(new CustomEvent('xp:open-window', { detail: { window: 'todo-folder' } })));
    desk.append(folder);
    const status = document.getElementById('todo-folder-status');
    const total = `${decorative.length} object${decorative.length === 1 ? '' : 's'}`;
    if (status) status.textContent = total;
    for (const icon of decorative) {
      icon.setAttribute('role', 'listitem');
      if (!icon.matches('button, a')) {
        icon.tabIndex = 0;
        icon.addEventListener('keydown', event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          icon.click();
        });
      }
      todoGrid.append(icon);
    }
    todoGrid.addEventListener('click', event => {
      const selected = event.target.closest('.nostalgia-desktop-icon');
      for (const icon of decorative) icon.classList.toggle('is-selected', icon === selected);
      if (status) {
        status.textContent = selected && !selected.matches('button, a')
          ? `${selected.textContent.trim()}: not built yet. It's on the to-do list.`
          : total;
      }
    });
  } else {
    desk.append(...decorative);
  }

  // ---------- Sections ----------
  // Programs top left, Jordan's own sites and pages bottom left, other people's
  // sites next to the programs, games under those, people top right, and the
  // cats on their own.
  const SECTIONS = {
    programs: ['media-player', 'vlc-shortcut', 'internet-explorer', 'cmd-shortcut', 'torrent-shortcut', 'ios-folder-shortcut',
      'unit-converter', 'graph-calculator', 'fractal-explorer'],
    mine: ['about', 'contact', 'biblio', 'cyberchef', 'mitre-attack', 'mitre-atlas', 'patrick-stewart', 'credits', 'todo-folder-shortcut'],
    links: ['hacker-news', 'threat-intel', 'news', 'wikipedia-featured', 'stellarium', 'nasa-apod', 'daily-office', 'bitcoin-wallet-shortcut'],
    games: ['doom', 'space-cadet-pinball-shortcut', 'solitaire', 'chess', 'blackjack', 'brainrot-slots', 'floppa-exe-shortcut', 'xp-hack-planet'],
    people: ['club-penguin-shortcut', 'messenger-shortcut', 'guestbook'],
    cats: ['release-cats'],
  };
  const place = {};
  Object.entries(SECTIONS).forEach(([section, ids]) => ids.forEach(id => { place[id] = [section, Object.keys(place).length]; }));
  const keyOf = icon => icon.dataset.app || icon.id;
  desk.append(...[...desk.children].sort((a, b) => (place[keyOf(a)]?.[1] ?? 99) - (place[keyOf(b)]?.[1] ?? 99)));

  const sign = document.querySelector('.aquarium-fish-killer-sign');
  const signHeight = () => 8 + Math.min(155, Math.max(100, innerWidth * .11)) * 125 / 180;

  // Returns the right edge of the left-hand icons, or 0 if there's no room.
  function arrangeSections(cell, fullRow) {
    const style = document.documentElement.dataset.desktop;
    if (innerWidth <= 650 || (style && style !== 'xp')) return 0;
    const groups = Object.fromEntries(Object.keys(SECTIONS).map(name => [name, []]));
    for (const icon of desk.children) {
      if (icon.id === 'linux-desktop' || getComputedStyle(icon).display === 'none') continue;
      groups[place[keyOf(icon)]?.[0] || 'programs'].push(icon);
    }
    const tall = desk.clientHeight, gutter = 20, apart = .4;
    const rowsOf = (name, wide) => Math.ceil(groups[name].length / wide);
    const rowsFor = wide => apart + Math.max(rowsOf('programs', wide) + rowsOf('mine', wide), rowsOf('links', wide) + rowsOf('games', wide));
    const wide = [3, 2, 4].find(n => 2 * n * cell + gutter <= innerWidth * .6 && rowsFor(n) * fullRow * .84 <= tall);
    if (!wide) return 0;
    const row = Math.min(fullRow, Math.floor(tall / rowsFor(wide)));
    desk.style.setProperty('--row', row + 'px');
    if (row < fullRow) desk.style.setProperty('--art', Math.max(24, parseFloat(getComputedStyle(desk).getPropertyValue('--art')) - (fullRow - row)) + 'px');
    // Once the FISH MURDERER sign is up, the bottom sections make room for it.
    const spare = tall - rowsFor(wide) * row;
    const lift = sign && !sign.hidden && spare >= signHeight() ? signHeight() : 0;
    const put = (name, x, y, columns) => groups[name].forEach((icon, i) => {
      icon.style.setProperty('--x', Math.round(x + i % columns * cell) + 'px');
      icon.style.setProperty('--y', Math.round(y + Math.floor(i / columns) * row) + 'px');
    });
    const second = wide * cell + gutter;
    put('programs', 0, 0, wide);
    put('links', second, 0, wide);
    put('mine', 0, tall - lift - rowsOf('mine', wide) * row, wide);
    put('games', second, tall - lift - rowsOf('games', wide) * row, wide);
    // Across the top right if the site title still fits, otherwise down the side.
    const left = desk.getBoundingClientRect().left;
    const title = document.querySelector('.desktop-site-title');
    const range = document.createRange();
    if (title) range.selectNodeContents(title);
    const middle = innerWidth - left - second - wide * cell - 10;
    const across = middle - 3 * cell > (title ? range.getBoundingClientRect().width : 0) + 30;
    const edge = innerWidth - left - 10;
    if (!across) groups.people.reverse(); // Guestbook keeps the corner
    put('people', edge - (across ? groups.people.length : 1) * cell, 0, across ? 3 : 1);
    put('cats', edge - cell, Math.max(((across ? 1 : groups.people.length) + .6) * row, tall * .4), 1);
    if (title) title.style.paddingRight = 10 + (across ? 3 : 1) * cell + 'px';
    return second + wide * cell;
  }

  // Use as few columns as fit the height, filled row by row. When there is
  // too little horizontal space, scroll the left grid vertically and leave
  // the glass accessible.
  function arrange() {
    desk.style.removeProperty('--row');
    desk.style.removeProperty('--art');
    desk.style.removeProperty('max-height');
    const style = getComputedStyle(desk);
    const cell = parseFloat(style.getPropertyValue('--cell'));
    let row = parseFloat(style.getPropertyValue('--row'));
    const count = [...desk.querySelectorAll(':scope > :not(#linux-desktop), #linux-desktop > button')]
      .filter(el => { const st = getComputedStyle(el); return st.display !== 'none' && st.position !== 'fixed'; }).length;
    const title = document.querySelector('.desktop-site-title');
    if (title) title.style.paddingLeft = title.style.paddingRight = '';
    desk.classList.remove('is-sectioned');
    const sectioned = arrangeSections(cell, row);
    desk.classList.toggle('is-sectioned', sectioned > 0);
    let rows = Math.max(1, Math.floor(desk.clientHeight / row));
    const limit = Math.max(1, Math.floor(innerWidth * .57 / cell));
    const columns = Math.min(limit, Math.ceil(count / rows));
    // Phones: if squeezing the rows a little fits every icon, do that. If
    // not, end the grid on a whole row so no icon is half cut off at the
    // bottom; the rest scroll into view.
    const needed = Math.ceil(count / columns);
    if (!sectioned && needed > rows) {
      const squeezed = Math.floor(desk.clientHeight / needed);
      if (squeezed >= row * .86) {
        // Take the room out of the pictures, not the two-line captions.
        const art = parseFloat(style.getPropertyValue('--art'));
        desk.style.setProperty('--art', Math.max(24, art - (row - squeezed)) + 'px');
        row = squeezed; rows = needed; desk.style.setProperty('--row', row + 'px');
      }
      else desk.style.maxHeight = rows * row + 'px';
    }
    // When the icons don't all fit (phones), the To Do folder takes the last
    // spot you can see without scrolling instead of hiding under the taskbar.
    const folder = document.getElementById('todo-folder-shortcut');
    if (folder && !sectioned) {
      const items = [...desk.querySelectorAll(':scope > :not(#linux-desktop), #linux-desktop > button')]
        .filter(el => el !== folder && getComputedStyle(el).display !== 'none' && getComputedStyle(el).position !== 'fixed');
      const before = rows * columns < count ? items[Math.max(0, rows * columns - 1)] : null;
      if (before) { if (folder.nextElementSibling !== before) before.before(folder); }
      else if (desk.lastElementChild !== folder) desk.append(folder);
    }
    // Fill across, row by row, so the working icons stay on top.
    desk.style.setProperty('--columns', columns);
    desk.style.setProperty('--rows', Math.ceil(count / columns));
    desk.style.overflow = !sectioned && rows * columns < count ? 'auto' : 'visible';
    const taken = sectioned || columns * cell; // how far across the icons reach
    desk.style.width = taken + 'px';
    const free = innerWidth - taken - 25;
    const width = Math.min(Math.max(150, innerWidth * .23), 315, Math.max(50, free));
    const right = Math.min(free - width + 7, Math.max(14, innerWidth * .13));
    // If the centred site title would sit on top of the icons, centre it in
    // the open desktop to the right of them instead.
    if (title) {
      const range = document.createRange();
      range.selectNodeContents(title);
      const text = range.getBoundingClientRect();
      const edge = desk.getBoundingClientRect().left + taken + 12;
      if (innerWidth > 650 && text.width && (sectioned || text.left < edge)) title.style.paddingLeft = edge + 'px';
    }
    // The FISH MURDERER sign goes as near the Start menu as it can: just past
    // whichever icons reach down as far as the sign does.
    const signTop = innerHeight - 38 - signHeight();
    let edge = desk.getBoundingClientRect().left;
    for (const icon of desk.querySelectorAll(':scope > *, #linux-desktop > button')) {
      if (getComputedStyle(icon).position === 'fixed') continue; // dragged elsewhere
      const box = icon.getBoundingClientRect();
      if (box.width && box.bottom > signTop && box.top < innerHeight - 38) edge = Math.max(edge, box.right);
    }
    document.documentElement.style.setProperty('--icons-edge', Math.round(edge) + 'px');
    document.documentElement.style.setProperty('--glass-width', width + 'px');
    document.documentElement.style.setProperty('--glass-right', right + 'px');
  }
  arrange();
  window.addEventListener('resize', arrange);
  document.addEventListener('desktop:style', arrange);
  if (sign) new MutationObserver(arrange).observe(sign, { attributes: true, attributeFilter: ['hidden'] });
  document.fonts?.ready.then(arrange);
  new MutationObserver(arrange).observe(desk, { childList:true, subtree:true });
  new MutationObserver(arrange).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
