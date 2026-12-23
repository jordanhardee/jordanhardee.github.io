// Internet Explorer with IE7-style tabs. The home page is the public SmolNet
// HTTP gateway (Gemini, Gopher and friends); ordinary web addresses open too,
// and links in the desktop's app windows open here as new tabs instead of
// leaving the site. Pages run in sandboxed frames that cannot take over the page.
(function () {
  const firstFrame = document.getElementById('ie-portal-frame');
  const form = document.getElementById('ie-address-form');
  const address = document.getElementById('ie-address');
  const message = document.getElementById('ie-browser-message');
  const backButton = document.getElementById('ie-back');
  const homeButton = document.getElementById('ie-home');
  const refreshButton = document.getElementById('ie-refresh');
  const strip = document.getElementById('ie-tabstrip');
  const newTabButton = document.getElementById('ie-new-tab');
  const info = document.getElementById('ie-info-bar');
  const infoOpen = document.getElementById('ie-info-open');
  const infoClose = document.getElementById('ie-info-close');
  if (!firstFrame || !form || !address || !message || !strip) return;
  const panel = firstFrame.closest('[data-window="internet-explorer"]');
  const body = firstFrame.parentElement;

  const home = 'https://portal.mozz.us/';
  const protocols = new Set(['gemini:', 'gopher:', 'finger:', 'spartan:', 'text:', 'nex:', 'scroll:']);
  const MAX_TABS = 12;
  const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';
  // The 2019 Daily Office for the visitor's own date and time of day (local, not
  // UTC, so people in other time zones get the right day's readings).
  const OFFICE = 'https://www.dailyoffice2019.com/';
  function officeNow(now = new Date()) {
    const hour = now.getHours();
    const office = hour >= 5 && hour < 11 ? 'morning_prayer' : hour >= 11 && hour < 16 ? 'midday_prayer'
      : hour >= 16 && hour < 21 ? 'evening_prayer' : 'compline';
    return `${OFFICE}${office}/${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}`;
  }
  // Desktop apps that are really web pages: their icons open an Internet Explorer
  // tab. NASA doesn't let other sites frame its own APOD page, so apod.html
  // shows NASA's daily feed instead.
  let featuredDay, featuredURL, featuredRequest;
  async function openFeaturedArticle() {
    const today = new Date();
    const day = [today.getFullYear(), today.getMonth()+1, today.getDate()]
      .map(n => String(n).padStart(2, '0')).join('/');
    if (featuredRequest) return;
    if (featuredDay !== day) {
      const label = today.toLocaleDateString('en-US', { month:'long', day:'numeric', year:'numeric' });
      featuredURL = "https://en.wikipedia.org/wiki/Wikipedia:Today%27s_featured_article/" + label.replaceAll(' ', '_');
      featuredRequest = new AbortController();
      const timeout = setTimeout(() => featuredRequest.abort(), 4500);
      try {
        const response = await fetch('https://en.wikipedia.org/api/rest_v1/feed/featured/' + day, {signal:featuredRequest.signal});
        if (!response.ok) throw new Error('Featured feed unavailable');
        const url = new URL((await response.json()).tfa.content_urls.desktop.page);
        if (url.origin === 'https://en.wikipedia.org' && url.pathname.startsWith('/wiki/')) {
          featuredURL = url.href;
          featuredDay = day;
        }
      } catch { /* Use the dated feature page and retry the feed next time. */ }
      finally { clearTimeout(timeout); featuredRequest = null; }
    }
    const existing = tabs.find(tab => tab.url === featuredURL);
    if (existing && !panel.classList.contains('module-closed')) {
      activate(existing);
      document.dispatchEvent(new CustomEvent('xp:open-window', { detail: { window: 'internet-explorer' } }));
    } else openInExplorer(featuredURL);
  }
  const APPS = {
    'wikipedia-featured': { get url() { return featuredURL; }, title: 'Wikipedia Article of the Day' },
    cyberchef: { url: new URL('cyberchef-mobile/index.html', document.baseURI).href, title: 'CyberChef' },
    'nasa-apod': { url: new URL('apod.html', document.baseURI).href, title: 'Astronomy Picture of the Day' },
    'daily-office': { get url() { return officeNow(); }, covers: OFFICE, title: 'Daily Office' },
    stellarium: { url: 'https://stellarium.com/sky/', title: 'Stellarium Web', allow: 'fullscreen; geolocation' },
  };
  const appFor = url => Object.values(APPS).find(app => app.covers ? url.startsWith(app.covers) : app.url === url);
  const tabs = [];
  let active = null;
  let lastLoaded = null;

  // Web addresses open directly (http is upgraded to https so the page can load);
  // small-internet addresses go through the SmolNet gateway; anything else is refused.
  function resolve(value) {
    const text = String(value || '').trim();
    if (!text) return null;
    let url;
    try { url = new URL(text); } catch {
      if (!/^[\w-]+(\.[\w-]+)+([/:?#]|$)/.test(text)) return null;
      try { url = new URL(`https://${text}`); } catch { return null; }
    }
    if (url.username || url.password) return null;
    if (url.protocol === 'http:' && url.origin !== window.location.origin) url.protocol = 'https:';
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
    if (protocols.has(url.protocol) && url.hostname) {
      return `${home}${url.protocol.slice(0, -1)}/${url.host}${url.pathname}${url.search}${url.hash}`;
    }
    return null;
  }
  const isPortal = url => url.startsWith(home);
  const isOwnSite = url => { try { return new URL(url).origin === window.location.origin; } catch { return false; } };
  function titleFor(url) {
    if (url === home) return 'SmolNet Portal';
    if (appFor(url)) return appFor(url).title;
    try {
      const parsed = new URL(url);
      if (isPortal(url)) return `SmolNet: ${parsed.pathname.split('/')[2] || 'Portal'}`;
      if (isOwnSite(url)) return 'jordanhardee.com';
      return parsed.hostname.replace(/^www\./, '');
    } catch { return 'Internet Explorer'; }
  }

  function makeFrame() {
    const frame = document.createElement('iframe');
    frame.title = 'Internet Explorer tab';
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.setAttribute('sandbox', SANDBOX);
    frame.setAttribute('allow', 'fullscreen');
    body.insertBefore(frame, message);
    return frame;
  }

  function createTab(url, frame) {
    // pending: loads we started; inFrame: pages clicked through inside the frame since then.
    const tab = { frame: frame || makeFrame(), url, stack: [url], pending: 0, inFrame: 0, goingBack: false, infoDismissed: false };
    const el = document.createElement('div');
    el.className = 'ie-tab';
    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'ie-tab-select';
    select.setAttribute('role', 'tab');
    const icon = document.createElement('img');
    icon.className = 'ie-tab-icon';
    icon.src = 'assets/nostalgia/xp/internet-explorer-6.png';
    icon.alt = '';
    const label = document.createElement('span');
    label.className = 'ie-tab-title';
    select.append(icon, label);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'ie-tab-close';
    close.textContent = '×';
    el.append(select, close);
    strip.insertBefore(el, newTabButton || null);
    Object.assign(tab, { el, select, label, close });
    select.addEventListener('click', () => activate(tab));
    select.addEventListener('auxclick', event => { if (event.button === 1) closeTab(tab); });
    close.addEventListener('click', () => closeTab(tab));
    tab.frame.addEventListener('load', () => {
      if (!tab.frame.getAttribute('src')) return;
      if (tab.pending > 0) tab.pending -= 1;
      else if (tab.goingBack) { tab.inFrame = Math.max(0, tab.inFrame - 1); tab.goingBack = false; }
      else tab.inFrame += 1;
      lastLoaded = tab;
      if (tab === active) updateChrome();
    });
    tabs.push(tab);
    label.textContent = titleFor(url);
    select.title = url;
    close.setAttribute('aria-label', `Close ${titleFor(url)} tab`);
    return tab;
  }

  function activate(tab) {
    active = tab;
    for (const t of tabs) {
      const on = t === tab;
      t.el.classList.toggle('is-active', on);
      t.select.setAttribute('aria-selected', String(on));
      t.select.tabIndex = on ? 0 : -1;
      t.frame.hidden = !on;
    }
    message.hidden = true;
    updateChrome();
  }

  function navigate(tab, url, { remember = true } = {}) {
    tab.url = url;
    if (remember && tab.stack[tab.stack.length - 1] !== url) tab.stack.push(url);
    tab.infoDismissed = false;
    tab.pending = 1;
    tab.inFrame = 0;
    tab.goingBack = false;
    // This site's own pages (CyberChef) may save files and ask questions. These
    // apply from the next page load, so set them before it starts.
    tab.frame.setAttribute('sandbox', isOwnSite(url) ? `${SANDBOX} allow-downloads allow-modals` : SANDBOX);
    tab.frame.setAttribute('allow', appFor(url)?.allow || 'fullscreen');
    tab.frame.src = url;
    tab.label.textContent = titleFor(url);
    tab.select.title = url;
    tab.close.setAttribute('aria-label', `Close ${titleFor(url)} tab`);
    if (tab === active) { message.hidden = true; updateChrome(); }
  }

  function openTab(url) {
    if (tabs.length >= MAX_TABS) { navigate(active, url); return active; }
    const tab = createTab(url);
    activate(tab);
    navigate(tab, url, { remember: false });
    return tab;
  }

  function closeTab(tab) {
    if (tabs.length === 1) {
      // Closing the last tab closes Internet Explorer, as in IE7.
      document.dispatchEvent(new CustomEvent('xp:close-window', { detail: { window: 'internet-explorer' } }));
      return;
    }
    const index = tabs.indexOf(tab);
    tabs.splice(index, 1);
    tab.el.remove();
    // The first frame stays in the page: the window loads its home page into it on open.
    if (tab.frame === firstFrame) { firstFrame.removeAttribute('src'); firstFrame.hidden = true; } else tab.frame.remove();
    if (lastLoaded === tab) lastLoaded = null;
    if (active === tab) activate(tabs[Math.min(index, tabs.length - 1)]);
  }

  function canGoBack(tab) {
    if (!tab) return false;
    return tab.stack.length > 1 || (lastLoaded === tab && tab.inFrame > 0);
  }
  function updateChrome() {
    if (!active) return;
    address.value = active.url;
    const external = document.getElementById('ie-open-external');
    if (external) external.href = active.url;
    if (backButton) backButton.disabled = !canGoBack(active);
    if (info) {
      const show = !isPortal(active.url) && !isOwnSite(active.url) && !appFor(active.url) && !active.infoDismissed;
      info.hidden = !show;
      if (show && infoOpen) infoOpen.href = active.url;
    }
  }

  // The window opens with one tab: the SmolNet Portal, loaded into the first frame.
  function reset() {
    for (const tab of tabs.splice(0)) {
      tab.el.remove();
      if (tab.frame !== firstFrame) tab.frame.remove();
    }
    firstFrame.hidden = false;
    firstFrame.setAttribute('sandbox', SANDBOX);
    lastLoaded = null;
    const first = createTab(home, firstFrame);
    first.pending = 1; // the window loads the home page into this frame when it opens
    activate(first);
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const url = resolve(address.value);
    if (url) navigate(active, url);
    else {
      message.textContent = 'Type a web address (https://…) or a gemini://, gopher://, finger://, spartan://, text://, nex:// or scroll:// address.';
      message.hidden = false;
    }
  });
  homeButton?.addEventListener('click', () => navigate(active, home));
  backButton?.addEventListener('click', () => {
    const tab = active;
    if (!canGoBack(tab) || tab.goingBack) return;
    if (lastLoaded === tab && tab.inFrame > 0) {
      // The page itself was clicked through: step back inside the frame.
      tab.goingBack = true;
      window.history.back();
      return;
    }
    tab.stack.pop();
    navigate(tab, tab.stack[tab.stack.length - 1], { remember: false });
  });
  refreshButton?.addEventListener('click', () => navigate(active, active.frame.getAttribute('src') || active.url || home, { remember: false }));
  newTabButton?.addEventListener('click', () => openTab(home));
  infoClose?.addEventListener('click', () => { if (active) active.infoDismissed = true; updateChrome(); });
  strip.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || !event.target.classList.contains('ie-tab-select')) return;
    const next = tabs[(tabs.indexOf(active) + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    activate(next);
    next.select.focus();
  });
  document.addEventListener('xp:closed', event => {
    if (event.detail?.window !== 'internet-explorer') return;
    reset();
  });

  // Open a page in Internet Explorer: a new tab, or the first tab if the window was closed.
  function openInExplorer(value) {
    const url = resolve(value);
    if (!url) return false;
    if (!panel || panel.classList.contains('module-closed')) navigate(tabs[0], url, { remember: false });
    else openTab(url);
    document.dispatchEvent(new CustomEvent('xp:open-window', { detail: { window: 'internet-explorer' } }));
    return true;
  }
  document.addEventListener('ie:open-url', event => openInExplorer(event.detail?.url));
  // CyberChef, NASA APOD, Daily Office and Stellarium: go to the tab if it's already open.
  document.addEventListener('xp:open-window', event => {
    const name = event.detail?.window;
    if (name === 'wikipedia-featured') { openFeaturedArticle(); return; }
    if (!Object.hasOwn(APPS, name || '')) return;
    const { url } = APPS[name];
    const open = tabs.find(tab => appFor(tab.url) === APPS[name]);
    if (!open || panel?.classList.contains('module-closed')) { openInExplorer(url); return; }
    activate(open);
    if (open.url !== url) navigate(open, url); // the hour has moved on to the next office
    document.dispatchEvent(new CustomEvent('xp:open-window', { detail: { window: 'internet-explorer' } }));
  });

  // Links in the desktop's app windows (Hacker News, the
  // news feeds and the rest) open as Internet Explorer tabs. Ctrl/⌘/Shift or a
  // middle click still opens a real browser tab; Biblio keeps its own window.
  const keepOwnLinks = new Set(['internet-explorer', 'biblio']);
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href]');
    if (!link || link.target !== '_blank' || link.hasAttribute('download')) return;
    const host = link.closest('section[data-window]');
    if (!host || keepOwnLinks.has(host.dataset.window)) return;
    if (!/^https?:/i.test(link.href)) return;
    if (openInExplorer(link.href)) event.preventDefault();
  });

  reset();
})();

// Biblio gets its own Internet Explorer window, pointed at biblio.jordanhardee.com.
(function () {
  const frame = document.getElementById('biblio-frame');
  const form = document.getElementById('biblio-address-form');
  const address = document.getElementById('biblio-address');
  const message = document.getElementById('biblio-message');
  const backButton = document.getElementById('biblio-back');
  const homeButton = document.getElementById('biblio-home');
  const refreshButton = document.getElementById('biblio-refresh');
  if (!frame || !form || !address || !message) return;

  const home = 'https://biblio.jordanhardee.com/';
  let loadedEntries = 0;
  let goingBack = false;

  function updateBack() {
    if (backButton) backButton.disabled = loadedEntries < 2;
  }

  frame.addEventListener('load', () => {
    if (!frame.getAttribute('src')) {
      loadedEntries = 0;
      goingBack = false;
    } else if (goingBack) {
      loadedEntries = Math.max(1, loadedEntries - 1);
      goingBack = false;
    } else {
      loadedEntries += 1;
    }
    updateBack();
  });

  // Only Biblio's own pages open here; a bare path is taken as a Biblio page.
  function biblioUrl(value) {
    try {
      const url = new URL(value.trim(), home);
      if (url.username || url.password) return null;
      if (url.protocol === 'https:' && url.hostname === 'biblio.jordanhardee.com') return url.href;
    } catch { /* Invalid URL. */ }
    return null;
  }

  function navigate(url) {
    address.value = url;
    frame.src = url;
    message.hidden = true;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const url = biblioUrl(address.value);
    if (url) navigate(url);
    else {
      message.textContent = 'This window only opens pages on https://biblio.jordanhardee.com/. Use the Internet Explorer window for everything else.';
      message.hidden = false;
    }
  });
  homeButton?.addEventListener('click', () => navigate(home));
  backButton?.addEventListener('click', () => {
    if (loadedEntries < 2 || goingBack) return;
    goingBack = true;
    window.history.back();
  });
  refreshButton?.addEventListener('click', () => navigate(frame.getAttribute('src') || home));
  document.addEventListener('xp:closed', event => {
    if (event.detail?.window !== 'biblio') return;
    address.value = home;
    message.hidden = true;
    loadedEntries = 0;
    goingBack = false;
    updateBack();
  });
  updateBack();
})();
