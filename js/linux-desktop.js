// Linux shells reuse the site's launchers and window manager. Qubes here is
// a desktop simulation. No process, network or security boundary is created.
(() => {
  'use strict';
  const root = document.documentElement;
  const $ = id => document.getElementById(id);
  const panel = $('linux-panel'), tray = $('linux-indicators'), menu = $('linux-menu');
  const desktop = $('linux-desktop'), files = $('linux-files'), manager = $('qube-manager');
  // Qubes' Xfce layout has a second, bottom panel: workspaces and the clock.
  const bottom = document.createElement('div');
  bottom.id = 'linux-bottom';
  bottom.hidden = true;
  panel.closest('.xp-taskbar').after(bottom);
  const tasks = [...document.querySelectorAll('.xp-task-button[data-window]')];
  const windows = [...document.querySelectorAll('section[data-window]')];
  const app = id => windows.find(w => w.dataset.window === id);
  const send = (action, id) => document.dispatchEvent(new CustomEvent('xp:' + action, {detail:{window:id}}));
  const open = id => send('open-window', id);
  const asset = name => 'assets/linux/' + name + (name === 'trisquel' ? '.svg' : '.png');
  const launchers = [...$('desktop-app-icons').children].filter(item =>
    item.matches('button') && item.dataset.app !== 'space-cadet-pinball');
  const entries = launchers.map(item => ({
    id: item.dataset.app || item.dataset.launch || item.id,
    name: item.lastElementChild.textContent.trim(), icon: item.querySelector('img')?.src,
    launch: () => item.id === 'floppa-exe-shortcut'
      ? item.dispatchEvent(new MouseEvent('dblclick', {bubbles:true})) : item.click(),
  }));
  entries.push({id:'kali-terminal', name:'Kali Terminal', icon:asset('utilities-terminal'), launch:()=>open('kali-terminal')});
  // Native desktop shortcuts lead the same grid as the site's apps.
  $('desktop-app-icons').prepend(desktop);
  const groups = {
    Accessories: ['accessories','unit-converter graph-calculator cmd-terminal cursor-phreak ios-device'],
    Games: ['games','chess solitaire blackjack brainrot-slots club-penguin doom space-cadet-pinball pet-the-cat release-cats floppa-exe-shortcut'],
    Graphics: ['graphics','nasa-apod fractal-explorer stellarium'],
    Internet: ['internet','internet-explorer contact news hacker-news guestbook wikipedia-featured'],
    'Sound & Video': ['multimedia','media-player xp-hack-planet'],
    'System Tools': ['system','kali-terminal cyberchef threat-intel mitre-attack mitre-atlas'],
  };
  const inGroup = (item, group) => groups[group][1].split(' ').includes(item.id);
  const qubes = {
    dom0: ['#202020','AdminVM','—','—'],
    personal: ['#e5b400','AppVM','fedora-40','sys-firewall'],
    work: ['#246ac5','AppVM','debian-12','sys-firewall'],
    untrusted: ['#c90000','AppVM','fedora-40','sys-firewall'],
    vault: ['#188338','AppVM','debian-12','—'],
    games: ['#8835aa','AppVM','fedora-40','sys-firewall'],
    'sys-firewall': ['#459b92','ServiceVM','fedora-40','sys-net'],
    'sys-net': ['#cb5516','ServiceVM','fedora-40','—'],
  };
  function owner(id) {
    if (['control-panel','qube-manager','linux-files','visitor-stats'].includes(id)) return 'dom0';
    if (['internet-explorer','biblio','guestbook','hacker-news','news','threat-intel','wikipedia-featured','cursor-phreak'].includes(id)) return 'untrusted';
    if (['cmd-terminal','unit-converter','graph-calculator','fractal-explorer'].includes(id)) return 'vault';
    if (inGroup({id}, 'Games')) return 'games';
    if (inGroup({id}, 'System Tools') || ['contact','nasa-apod','stellarium'].includes(id)) return 'work';
    return 'personal';
  }
  const running = new Set(['dom0','sys-net','sys-firewall','personal','work']);
  let style, workspace = 1;
  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function button(label, icon, action, compact = false) {
    const b = node('button');
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label',label);
    if (icon) {
      const img = node('img');
      img.src = icon;
      img.alt = '';
      b.append(img);
    }
    if (!compact) b.append(document.createTextNode(label));
    b.onclick = () => { if (menu.contains(b)) dismiss(); action(); };
    return b;
  }
  const shortcut = item => button(item.name,item.icon,item.launch);
  const themes = () => document.querySelector('[data-page="cp-display"]').click();
  const managerButton = () => button('Qube Manager', asset('qubes-logo'), () => open('qube-manager'));
  const system = () => [
    button('Themes',asset('preferences-desktop-theme'),themes),
    button('Aquarium',asset('web-browser'),()=>document.querySelector('[data-page="cp-aquarium"]').click()),
    button('Control Panel',asset('applications-system'),() => open('control-panel')),
    button('Log Out…',asset('system-log-out'),() => $('xp-menu-logoff').click()),
    button('Shut Down…',asset('system-shutdown'),() => $('xp-menu-turnoff').click()),
  ];

  // A small Caja-style shortcut browser makes the XP desktop apps available
  // without filling the Linux wallpaper with Windows shortcuts.
  function folder(name = 'Home Folder') {
    const bar = node('div','lx-files-bar');
    const contents = node('div','lx-files-grid');
    const places = [['Home Folder','user-home'],['Network Servers','network-workgroup'],['Trash','user-trash']];
    const show = label => {
      $('linux-files-heading').lastChild.textContent = ' ' + label;
      const list = label === 'Trash' ? [] : label === 'Network Servers'
        ? entries.filter(item => inGroup(item,'Internet')) : entries;
      contents.replaceChildren(...list.map(shortcut));
      if (!list.length) contents.append(node('p','','Trash is empty'));
      bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed',String(b.title === label)));
    };
    for (const [title,icon] of places) bar.append(button(title,asset(icon),()=>show(title)));
    files.replaceChildren(bar,contents);
    show(name);
    open('linux-files');
  }

  // Xfce and MATE keep a window list for each virtual desktop.
  function switchTo(number) {
    workspace = number;
    for (const item of [...windows,...tasks]) {
      item.classList.toggle('other-workspace', style !== 'xp' && Number(item.dataset.space || 1) !== workspace);
    }
    document.querySelectorAll('.lx-pager button').forEach((b,i) => b.setAttribute('aria-pressed',String(i+1 === number)));
  }
  function pager() {
    const group = node('div','lx-pager');
    for (let n=1;n<=4;n++) group.append(button('Workspace '+n,null,()=>switchTo(n),true));
    return group;
  }
  let minimized = [];
  function showDesktop() {
    const active = tasks.filter(b => b.classList.contains('is-open') && !b.classList.contains('other-workspace'));
    if (active.length) { minimized = active; active.forEach(b => b.click()); }
    else {
      minimized.filter(b => !b.matches('.module-task-hidden,.other-workspace,.is-open')).forEach(b => b.click());
      minimized = [];
    }
  }

  // Domains are persistent until stopped. Closing a window alone does not
  // stop its AppVM. Starting a networked AppVM brings up its service chain.
  function start(name) {
    const network = qubes[name][3];
    if (qubes[network]) start(network);
    running.add(name);
  }
  function clients(name) {
    return windows.filter(w => owner(w.dataset.window) === name && !w.classList.contains('module-closed'));
  }
  function swatch(name) {
    const square = node('i','lx-qube');
    square.style.setProperty('--label',qubes[name][0]);
    return square;
  }
  let selected = 'work';
  const managerSearch = node('input');
  managerSearch.type = 'search';
  managerSearch.setAttribute('aria-label','Search qubes');
  managerSearch.oninput = refreshManager;
  const table = node('table');
  const body = table.createTBody();
  const head = table.createTHead().insertRow();
  for (const title of ['Name','State','Type','Template','NetVM','Windows']) head.append(node('th','',title));
  const status = node('div','lx-status');
  const startButton = button('Start',null,()=>{ start(selected); refreshManager(); });
  const stopButton = button('Shut down',null,()=>{
    for (const w of clients(selected)) send('close-window',w.dataset.window);
    running.delete(selected);
    refreshManager();
  });
  const tools = node('div','lx-tools');
  tools.append(startButton,stopButton,button('Applications',asset('applications-system'),()=>popup(panel.firstElementChild,selected)),
    button('Themes',asset('preferences-desktop-theme'),themes));
  const search = node('label','lx-search','Search: ');
  search.append(managerSearch);
  const scroll = node('div','lx-table');
  scroll.append(table);
  manager.append(tools,search,scroll,status);
  function refreshManager() {
    const names = Object.keys(qubes).filter(n => n.includes(managerSearch.value.toLowerCase().trim()));
    if (!names.includes(selected)) selected = names[0];
    body.replaceChildren();
    for (const name of names) {
      const row = body.insertRow();
      const [,type,template,network] = qubes[name];
      const live = running.has(name);
      row.tabIndex = 0;
      row.setAttribute('aria-selected',String(name === selected));
      row.insertCell().append(swatch(name),name);
      row.insertCell().append(node('span',live ? 'lx-running' : '',live ? '● Running' : '○ Halted'));
      for (const value of [type,template,network,clients(name).length]) row.insertCell().textContent = value;
      row.onclick = () => { selected = name; refreshManager(); };
      row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') row.click(); };
    }
    const needed = [...running].some(n => qubes[n][3] === selected);
    startButton.disabled = !selected || running.has(selected);
    stopButton.disabled = selected === 'dom0' || !running.has(selected) || needed;
    stopButton.title = needed ? 'Shut down dependent qubes first' : 'Close all windows in this qube';
    tools.children[2].disabled = !selected || selected.startsWith('sys-');
    status.textContent = running.size+' of '+Object.keys(qubes).length+' qubes running    ·    Simulation only — no VM isolation';
  }
  function syncWindow(id) {
    if (style === 'xp') return;
    for (const item of [app(id),tasks.find(t => t.dataset.window === id)]) {
      if (!item) continue;
      item.dataset.space = workspace;
      item.classList.remove('other-workspace');
    }
    if (style === 'qubes') { start(owner(id)); refreshManager(); }
  }
  document.addEventListener('xp:window-opened', e => syncWindow(e.detail.window));
  document.addEventListener('xp:closed', () => { if (style === 'qubes') refreshManager(); });

  let anchor;
  window.addEventListener('resize',dismiss);
  function dismiss() {
    menu.hidden = true;
    anchor?.setAttribute('aria-expanded','false');
    anchor = null;
  }
  function popup(target, initial) {
    if (anchor === target && !initial) return dismiss();
    dismiss();
    anchor = target;
    target.setAttribute('aria-expanded','true');
    menu.replaceChildren();
    const left = node('div','lx-category'), right = node('div','lx-items');
    menu.append(left);
    menu.style.right = 'auto';
    menu.style.left = Math.min(target.getBoundingClientRect().left,Math.max(innerWidth-430,0))+'px';
    menu.hidden = false;
    let initialSelection;
    const section = (name, icon, items, domain) => {
      const select = () => {
        left.querySelectorAll('button').forEach(el=>el.classList.toggle('chosen',el===b));
        right.replaceChildren(...items());
        menu.append(right);
        // Anchor the submenu to the selected row, keeping it reachable with
        // a straight horizontal movement even on the bottom panel.
        const top = b.getBoundingClientRect().top;
        const edge = style === 'trisquel' ? innerHeight - panel.offsetHeight : innerHeight;
        right.style.top = Math.max(0, Math.min(top - 4,edge - right.offsetHeight)) + 'px';
        right.style.left = left.getBoundingClientRect().right + 'px';
      };
      const b = button(name,icon,select);
      if (domain) b.prepend(swatch(domain));
      b.className = 'branch';
      b.onclick = select;
      b.onpointerenter = e => { if (e.pointerType === 'mouse') select(); };
      b.onfocus = select;
      left.append(b);
      if (initial === name) initialSelection = select;
    };
    if (initial === 'Domains') {
      menu.style.left = 'auto';
      menu.style.right = '5px';
      left.append(node('strong','lx-domains-title','Running qubes'),node('hr'));
      for (const name of running) {
        const entry = button(name,null,() => {
          managerSearch.value = '';
          selected = name;
          open('qube-manager');
        });
        entry.prepend(swatch(name));
        entry.append(node('span','lx-domain-type',qubes[name][1]));
        left.append(entry);
      }
      left.append(node('hr'),managerButton());
    } else if (initial === 'System') left.append(...system());
    else if (initial === 'Places') left.append(button('Home Folder',asset('user-home'),()=>folder()),
      button('Network Servers',asset('network-workgroup'),()=>folder('Network Servers')),
      button('Trash',asset('user-trash'),()=>folder('Trash')));
    else if (style === 'qubes') {
      left.append(managerButton(),node('hr'));
      for (const name of Object.keys(qubes).filter(n=>!n.startsWith('sys-'))) {
        section(name,null,()=>name === 'dom0' ? [managerButton(),...system()] :
          entries.filter(item => owner(item.id) === name).map(shortcut), name);
      }
      left.append(node('hr'),...system());
    } else {
      for (const [name,[icon]] of Object.entries(groups)) {
        section(name,asset('applications-'+icon),()=>entries.filter(item=>inGroup(item,name)).map(shortcut));
      }
      section('Other',asset('applications-office'),()=>entries.filter(item=>!Object.keys(groups).some(g=>inGroup(item,g))).map(shortcut));
      if (style === 'trisquel') left.append(node('hr'),button('Home Folder',asset('user-home'),()=>folder()),...system());
      if (style === 'mate') left.append(node('hr'),button('Home Folder',asset('user-home'),()=>folder()),
        button('Network Servers',asset('network-workgroup'),()=>folder('Network Servers')),
        button('Trash',asset('user-trash'),()=>folder('Trash')),node('hr'),...system());
    }
    initialSelection?.();
  }
  document.addEventListener('pointerdown',event=>{
    if (!menu.hidden && !menu.contains(event.target) && !panel.contains(event.target) && !tray.contains(event.target) && !anchor?.contains(event.target)) dismiss();
  });
  document.addEventListener('keydown',event=>{if (event.key === 'Escape') dismiss();});
  const clock = node('time');
  function tick() {
    clock.textContent = style === 'trisquel'
      ? new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
      : new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
  }
  tick();
  setInterval(tick,15000);
  function render() {
    if (style === root.dataset.desktop) return;
    const previous = style;
    minimized = [];
    dismiss();
    style = root.dataset.desktop;
    if (style !== 'qubes') send('close-window','qube-manager');
    if (style === 'xp') send('close-window','linux-files');
    for (const el of [desktop,panel,tray]) { el.replaceChildren(); el.hidden = style === 'xp'; }
    bottom.replaceChildren();
    bottom.hidden = style !== 'qubes';
    tick();
    for (const el of [...windows,...tasks]) {
      el.dataset.space = 1;
      const name = owner(el.dataset.window);
      const caption = el.querySelector('h2,.xp-task-label');
      if (style === 'qubes') {
        if (caption) caption.dataset.qube = name;
        el.dataset.qube = name;
        el.style.setProperty('--domain', name === 'dom0' ? '#dfdfdf' : qubes[name][0]);
        if (windows.includes(el) && !el.classList.contains('module-closed')) start(name);
      } else {
        if (caption) delete caption.dataset.qube;
        delete el.dataset.qube;
        el.style.removeProperty('--domain');
      }
    }
    switchTo(1);
    if (style === 'xp') {
      // The aquarium and shortcut grid may have been resized while hidden.
      if (previous) window.dispatchEvent(new Event('resize'));
      return;
    }
    const mate = style === 'mate', q = style === 'qubes';
    // A second click on an open menu's button closes it.
    function launcher(label,icon,compact) {
      const b = button(label,icon,()=>anchor === b ? dismiss() : popup(b,label),compact);
      b.setAttribute('aria-expanded','false');
      b.classList.add('lx-start');
      panel.append(b);
      return b;
    }
    // Ubuntu MATE's default "Familiar" layout: the logo and the word Menu.
    // Trisquel and Qubes show only the distribution emblem.
    launcher(mate ? 'Menu' : 'Applications',asset(style === 'trisquel' ? style : style+'-logo'), !mate);
    if (q) {
      desktop.append(managerButton());
      const domains = button('Qubes Domains',null,()=>anchor === domains ? dismiss() : popup(domains,'Domains'),true);
      domains.append(swatch('untrusted'),swatch('work'),swatch('vault'));
      tray.append(domains,managerButton());
      bottom.append(pager(),clock);
      refreshManager();
    } else {
      desktop.append(button("jordan's Home",asset('user-home'),()=>folder()),
        button('Network Servers',asset('network-workgroup'),()=>folder('Network Servers')),
        button('Trash',asset('user-trash'),()=>folder('Trash')));
      if (!mate) panel.append(button('Home Folder',asset('system-file-manager'),()=>folder(),true));
      panel.append(button('Web Browser',asset('web-browser'),()=>open('internet-explorer'),true));
      if (mate) tray.append(pager(),button('Trash',asset('user-trash'),()=>folder('Trash'),true));
    }
    for (const item of desktop.children) {
      item.classList.add('xp-draggable-icon');
      item.lastChild.replaceWith(node('span','',item.title));
      item.querySelector('img').draggable = false;
    }
    const indicators = mate ? panel : tray;
    if (!q) indicators.append(button('Network Servers',null,()=>folder('Network Servers'),true));
    indicators.append(button('Themes',asset('preferences-desktop-theme'),themes,true),
      button('Toggle music',null,()=>$('xp-music-toggle').click(),true));
    if (!q) indicators.append(clock);
    if (mate) {
      const show = button('Show Desktop',asset('user-desktop'),showDesktop,true);
      tray.prepend(show);
    }
    if (mate) panel.append(button('Shut Down',asset('system-shutdown'),()=>$('xp-menu-turnoff').click(),true));
    else if (!q) tray.append(button('Show Desktop',asset('user-desktop'),showDesktop,true));
    switchTo(1);
  }
  document.addEventListener('desktop:style',render);
  document.dispatchEvent(new CustomEvent('desktop:style'));
})();
