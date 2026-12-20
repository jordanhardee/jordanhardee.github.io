// 3D Pinball for Windows – Space Cadet, self-hosted: pinball.html runs alula's
// WebAssembly build of k4zmu2a's decompilation from assets/pinball/, which the
// Pages workflow fetches and checksum-verifies (see assets/pinball/SOURCES.md).
//
// The game draws a fixed 600 × 440 canvas and pinball.html is exactly that size
// when embedded. The frame keeps that size and is scaled to fit the XP window
// from outside, without distortion, so the game itself never sees a resize.
// Browsers map clicks and taps through the CSS transform.
(function () {
  const stage = document.getElementById('pinball-stage');
  const viewport = document.getElementById('pinball-viewport');
  const frame = document.getElementById('pinball-frame');
  if (!stage || !viewport || !frame) return;
  const tableWidth = 600;
  const tableHeight = 440;

  function fit() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return; // Closed or minimized windows are display:none.
    const scale = Math.min(width / tableWidth, height / tableHeight);
    viewport.style.transform = `translate(-50%, -50%) scale(${scale})`;
  }

  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(stage);
  else window.addEventListener('resize', fit);
  document.addEventListener('fullscreenchange', fit);
  document.addEventListener('xp:window-opened', event => {
    if (event.detail?.window === 'space-cadet-pinball') window.requestAnimationFrame(fit);
  });

  // Hand the keyboard to the game as soon as it loads, so the flippers and
  // plunger work without first clicking the table.
  frame.addEventListener('load', () => {
    const module = frame.closest('[data-window]');
    if (!frame.getAttribute('src') || !module) return;
    if (module.classList.contains('module-closed') || module.classList.contains('module-minimized')) return;
    try { frame.focus(); } catch { /* Clicking the table focuses it too. */ }
  });
  fit();
})();
