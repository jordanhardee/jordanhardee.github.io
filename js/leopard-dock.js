// The buttons never move. Spread the artwork about the pointer, so crossing a
// cell boundary doesn't change either the hit test or the magnification curve.
(() => {
  const dock = document.getElementById('leopard-dock');
  const icons = [...dock.children];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, y = null;
  function draw() {
    frame = 0;
    const first = icons[0].getBoundingClientRect();
    const center = (y - first.top) / first.height - .5;
    icons.forEach((icon, i) => {
      const d = i - center;
      const active = y !== null && first.height && !calm.matches;
      const weight = active ? Math.exp(-1.16 * d * d) : 0;
      const offset = active ? .44 * Math.tanh(1.27 * d) : 0;
      icon.style.setProperty('--zoom', (.94 + .56 * weight).toFixed(3));
      icon.style.setProperty('--spread', (offset * 100).toFixed(2) + '%');
    });
  }
  function move(value) {
    y = value;
    if (!frame) frame = requestAnimationFrame(draw);
  }
  dock.addEventListener('pointermove', e => move(e.pointerType === 'touch' ? null : e.clientY));
  dock.addEventListener('pointerleave', () => move(null));
  dock.addEventListener('focusin', e => {
    if (!e.target.matches(':focus-visible')) return;
    const rect = e.target.getBoundingClientRect();
    move(rect.top + rect.height / 2);
  });
  dock.addEventListener('focusout', () => move(null));
  window.addEventListener('blur', () => move(null));
})();
