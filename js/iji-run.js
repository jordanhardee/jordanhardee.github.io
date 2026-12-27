(() => {
  const frame = document.getElementById('iji-run-frame');
  if (!frame) return;
  const panel = frame.closest('[data-window]');
  const hidden = () => panel.classList.contains('module-closed') ||
    panel.classList.contains('module-minimized');

  function updateFrame() {
    if (!frame.hasAttribute('src')) return;
    frame.contentWindow.dispatchEvent(new CustomEvent('iji:visibility', { detail: hidden() }));
    if (!hidden()) frame.focus({ preventScroll: true });
  }

  frame.addEventListener('load', updateFrame);
  for (const eventName of ['xp:window-opened', 'xp:minimized', 'xp:restored']) {
    document.addEventListener(eventName, event => {
      if (event.detail?.window === 'iji-run') updateFrame();
    });
  }
})();
