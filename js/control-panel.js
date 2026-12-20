// XP settings are local to this desktop. Start and Control Panel share switches.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const panel = $('control-panel');
  const sessionAudio = new Audio();
  const categories = $('cp-categories');
  let classic = false;

  function show(button) {
    categories.hidden = !!button;
    $('cp-back').disabled = !button;
    $('cp-title').textContent = button?.textContent || (classic ? 'Control Panel' : 'Pick a category');
    panel.querySelectorAll('fieldset').forEach(page => { page.hidden = page.id !== button?.dataset.page; });
  }
  categories.querySelectorAll('button').forEach(button => button.onclick = () => show(button));
  $('cp-back').onclick = () => show();
  $('cp-classic').onclick = () => {
    classic = !classic;
    panel.classList.toggle('classic', classic);
    $('cp-classic').textContent = classic ? 'Switch to Category View' : 'Switch to Classic View';
    show();
  };

  function preference(id, update, key = 'jordanhardee-' + id) {
    const input = $(id);
    const prop = input.type === 'checkbox' ? 'checked' : 'value';
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) {
        if (prop === 'checked') input.checked = saved === 'true';
        else if ([...input.options].some(option => option.value === saved)) input.value = saved;
      }
    } catch { /* In private mode, settings last for the session. */ }
    input.addEventListener('change', () => {
      try { localStorage.setItem(key, String(input[prop])); } catch {}
      update?.(input[prop]);
    });
    update?.(input[prop]);
  }
  const fart = $('xp-fart-toggle');
  // The previous checkbox stored the inverse (silence sound).
  try {
    if (localStorage.getItem('jordanhardee-fart-mode') === null) {
      $('cp-fart').checked = localStorage.getItem('jordanhardee-cp-fart') !== 'true';
    }
  } catch {}
  preference('cp-fart', enabled => {
    fart.setAttribute('aria-checked', String(enabled));
    document.dispatchEvent(new CustomEvent('xp:fart-mode'));
  }, 'jordanhardee-fart-mode');
  fart.onclick = () => $('cp-fart').click();
  preference('cp-shortcuts', visible => document.body.classList.toggle('hide-shortcuts', !visible));
  preference('cp-session', enabled => { if (!enabled) sessionAudio.pause(); });
  preference('cp-delay');
  preference('cp-banner');
  preference('cp-effect', effect => {
    $('cp-show').disabled = $('cp-preview').disabled = effect === 'none';
    $('cp-banner').disabled = ['none', 'bounce'].includes(effect);
  });
  $('cp-preview').onclick = $('cp-show').onclick = () => document.dispatchEvent(new CustomEvent('xp:preview-saver'));

  function sound(name, preview = false) {
    if (!preview && !$('cp-session').checked) return;
    sessionAudio.src = 'assets/windows-xp/' + name + '.wav';
    sessionAudio.play().catch(error => {
      if (name !== 'Startup' || preview || error.name !== 'NotAllowedError') return;
      // A fresh browser may require a gesture before the startup chime.
      const retry = () => {
        document.removeEventListener('click', retry, true);
        document.removeEventListener('keydown', retry, true);
        if (sessionAudio.src.endsWith('/Startup.wav')) sound(name);
      };
      document.addEventListener('click', retry, true);
      document.addEventListener('keydown', retry, true);
    });
  }
  window.xpSound = sound;
  $('cp-play').onclick = () => sound($('cp-event').value, true);
  document.addEventListener('libreboot:booted', () => sound('Startup'));
})();
