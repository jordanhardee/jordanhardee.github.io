// Use wall time in the visitor's timezone. No coordinates or network lookup.
// The moon in the taskbar tray opens a slider that overrides it for this visit.
(() => {
  const root = document.documentElement;
  const toggle = document.getElementById('xp-time-toggle');
  const popup = document.getElementById('xp-time-popup');
  const slider = document.getElementById('xp-time-slider');
  const readout = document.getElementById('xp-time-readout');
  const reset = document.getElementById('xp-time-reset');
  let chosen = null; // minutes after midnight, or null to follow the clock

  function update() {
    const now = new Date();
    const minutes = chosen ?? now.getHours() * 60 + now.getMinutes();
    const hour = minutes / 60;
    const ramp = (from, to) => {
      const t = Math.min(1, Math.max(0, (hour - from) / (to - from)));
      return t * t * (3 - 2 * t);
    };
    const dusk = 1 - ramp(6.5, 8) + ramp(16.5, 18.5);
    const night = 1 - ramp(5, 6.5) + ramp(18.5, 20.5);
    root.style.setProperty('--dusk', dusk);
    root.style.setProperty('--night', night);
    if (!slider) return;
    const text = `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${minutes < 720 ? 'AM' : 'PM'}`;
    if (chosen === null) slider.value = String(minutes);
    slider.setAttribute('aria-valuetext', text);
    readout.textContent = text;
    reset.disabled = chosen === null;
  }
  function show(open) {
    popup.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }

  if (toggle && popup && slider && readout && reset) {
    toggle.addEventListener('click', () => {
      show(popup.hidden);
      if (!popup.hidden) { update(); slider.focus(); }
    });
    slider.addEventListener('input', () => { chosen = Number(slider.value); update(); });
    reset.addEventListener('click', () => { chosen = null; update(); slider.focus(); });
    document.addEventListener('pointerdown', event => {
      if (!popup.hidden && !popup.contains(event.target) && !toggle.contains(event.target)) show(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || popup.hidden) return;
      show(false);
      toggle.focus();
    });
  }
  update();
  setInterval(update, 60000);
  document.addEventListener('visibilitychange', update);
})();
