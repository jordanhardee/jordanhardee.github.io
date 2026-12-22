// Load apps only when they're used.
//
// Most of the desktop's apps sit in closed windows most of the time, so their
// scripts and styles load the first time the window opens (js/module-fullscreen.js
// waits for them, with an hourglass pointer), not with the page. The iPod and the
// screen savers aren't ordinary windows, so their bundles load when something
// asks for them (the iOS or VLC icon, or a screen saver starting).
//
// Each URL keeps its ?v= cache tag here instead of in index.html.
(function () {
  'use strict';

  const bundles = {
    'hacker-news': ['js/hacker-news.js?v=20261029-three-panels'],
    'nasa-apod': ['js/apod.js?v=20261029-apod-scroll'],
    'threat-intel': ['js/threat-intel.js?v=20261029-security-news'],
    'daily-office': ['js/daily-office.js?v=20261029-xp-lazy-offices'],
    messenger: ['css/messenger.css?v=chat-now-2', 'js/messenger.js?v=safe-names-1'],
    'media-player': ['css/player.css?v=rtm-8', 'assets/era/visualizations.js?v=1', 'js/media-player.js?v=rtm-8'],
    savers: ['assets/era/classic.js?v=1', 'js/maze-saver.js?v=1'],
    jpod: ['css/jpod.css?v=appstore-icons-2', 'js/jpod.js?v=wayback-icons-1'],
  };
  // Windows that share a bundle.
  const windows = { 'messenger-im': 'messenger' };

  const loading = new Map();
  let inFlight = 0;

  function load(url) {
    return new Promise((resolve, reject) => {
      const isStyle = url.split('?')[0].endsWith('.css');
      const node = document.createElement(isStyle ? 'link' : 'script');
      if (isStyle) { node.rel = 'stylesheet'; node.href = url; } else { node.src = url; node.async = false; }
      node.onload = () => resolve();
      node.onerror = () => { node.remove(); reject(new Error(`Could not load ${url}`)); };
      document.head.append(node);
    });
  }

  // Resolves when every file of the bundle has loaded (scripts run in order).
  // Returns null for a window without a bundle. The promise's .loaded is true
  // once it has finished, so callers can skip waiting next time.
  function ensure(name) {
    const key = windows[name] || name;
    const files = bundles[key];
    if (!files) return null;
    if (!loading.has(key)) {
      inFlight += 1;
      document.documentElement.classList.add('xp-busy'); // the hourglass pointer
      const promise = files.reduce((chain, url) => chain.then(() => load(url)), Promise.resolve())
        .then(() => { promise.loaded = true; }, error => { loading.delete(key); throw error; })
        .finally(() => { inFlight -= 1; if (!inFlight) document.documentElement.classList.remove('xp-busy'); });
      promise.loaded = false;
      loading.set(key, promise);
    }
    return loading.get(key);
  }
  const loaded = name => Boolean(loading.get(windows[name] || name)?.loaded);

  // ---------- The iPod ----------
  // Until js/jpod.js has loaded, these stand in for its own listeners: they load
  // it, then pass the request on.
  document.addEventListener('xp:open-window', event => {
    if (event.detail?.window !== 'ios-device' || loaded('jpod')) return;
    ensure('jpod').then(() => document.dispatchEvent(new CustomEvent('xp:open-window', { detail: event.detail })), () => {});
  });
  document.addEventListener('jpod:play-video', event => {
    if (loaded('jpod') || event.detail?.replayed) return;
    ensure('jpod').then(() => document.dispatchEvent(new CustomEvent('jpod:play-video', { detail: { replayed: true } })), () => {});
  });
  document.addEventListener('click', event => {
    if (loaded('jpod') || !event.target.closest?.('#vlc-shortcut')) return;
    document.dispatchEvent(new CustomEvent('jpod:play-video'));
  });

  window.XPLazy = { ensure, loaded };
})();
