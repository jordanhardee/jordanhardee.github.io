// A harmless XP browser shell around the public SmolNet HTTP gateway.
// No historical toolbars are installed and no direct Gemini sockets are opened.
(function () {
  const frame = document.getElementById('ie-portal-frame');
  const form = document.getElementById('ie-address-form');
  const address = document.getElementById('ie-address');
  const message = document.getElementById('ie-browser-message');
  const backButton = document.getElementById('ie-back');
  const homeButton = document.getElementById('ie-home');
  const refreshButton = document.getElementById('ie-refresh');
  if (!frame || !form || !address || !message) return;

  const home = 'https://portal.mozz.us/';
  const protocols = new Set(['gemini:', 'gopher:', 'finger:', 'spartan:', 'text:', 'nex:', 'scroll:']);
  let loadedEntries = 0;
  let goingBack = false;

  function updateBack() {
    if (backButton) backButton.disabled = loadedEntries < 2;
  }

  // Embedded pages are cross-origin. Their URLs aren't readable from here,
  // but their navigations are part of the browser's joint session history.
  // Keep Back disabled until the iframe has actually loaded another page, so
  // we never send a visitor away from the XP desktop on first launch.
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

  function gatewayUrl(value) {
    try {
      const url = new URL(value.trim());
      if (url.username || url.password) return null;
      if (url.protocol === 'https:' && url.origin === 'https://portal.mozz.us') return url.href;
      if (protocols.has(url.protocol) && url.hostname) {
        return `${home}${url.protocol.slice(0, -1)}/${url.host}${url.pathname}${url.search}${url.hash}`;
      }
    } catch { /* Invalid URL. */ }
    return null;
  }

  function navigate(url) {
    frame.src = url;
    message.hidden = true;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const url = gatewayUrl(address.value);
    if (url) navigate(url);
    else {
      message.textContent = 'Use a gemini://, gopher://, finger://, spartan://, text://, nex:// or scroll:// address. HTTPS addresses must be on portal.mozz.us.';
      message.hidden = false;
    }
  });
  homeButton?.addEventListener('click', () => {
    address.value = home;
    navigate(home);
  });
  backButton?.addEventListener('click', () => {
    if (loadedEntries < 2 || goingBack) return;
    goingBack = true;
    window.history.back();
  });
  refreshButton?.addEventListener('click', () => {
    navigate(frame.getAttribute('src') || home);
  });
  document.addEventListener('xp:closed', event => {
    if (event.detail?.window !== 'internet-explorer') return;
    address.value = home;
    message.hidden = true;
    loadedEntries = 0;
    goingBack = false;
    updateBack();
  });
  updateBack();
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
