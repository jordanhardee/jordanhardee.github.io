// Use wall time in the visitor's timezone. No coordinates or network lookup.
(() => {
  const root = document.documentElement;
  function update() {
    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60;
    const ramp = (from, to) => {
      const t = Math.min(1, Math.max(0, (hour - from) / (to - from)));
      return t * t * (3 - 2 * t);
    };
    const dusk = 1 - ramp(6.5, 8) + ramp(16.5, 18.5);
    const night = 1 - ramp(5, 6.5) + ramp(18.5, 20.5);
    root.style.setProperty('--dusk', dusk);
    root.style.setProperty('--night', night);
  }
  update();
  setInterval(update, 60000);
  document.addEventListener('visibilitychange', update);
})();
