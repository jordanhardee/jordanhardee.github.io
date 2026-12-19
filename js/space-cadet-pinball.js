// 3D Pinball for Windows – Space Cadet, played from alula's hosted WebAssembly
// build (https://pinball.alula.me/) of k4zmu2a's decompilation. The game files
// stay on that site; nothing is copied into this repository.
//
// That page draws the game on a 600 × 440 canvas at x = 10, y ≈ 29–30 (its small
// title bar above varies a pixel with fonts). The XP window shows only the
// canvas, cropped 2 px inside every edge so neither that title bar nor the
// window border beside the canvas can bleed in when scaled, and scales it to fit
// without distortion. Browsers map clicks and taps through the CSS transform.
(function () {
  const stage = document.getElementById('pinball-stage');
  const viewport = document.getElementById('pinball-viewport');
  const frame = document.getElementById('pinball-frame');
  if (!stage || !viewport || !frame) return;
  const tableWidth = 596;
  const tableHeight = 434;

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
