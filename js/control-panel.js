// XP settings are local to this desktop. Start and Control Panel share switches.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const panel = $('control-panel');
  const sessionAudio = new Audio();
  const categories = $('cp-categories');
  let classic = false;

  let previous;
  function show(button) {
    if (button?.dataset.page === 'cp-display') return display('themes');
    if (button?.dataset.page === 'cp-aquarium') return display('aquarium');
    if (button?.dataset.page === 'cp-saver') return display('saver');
    if (button) previous = button;
    $('cp-forward').disabled = !!button || !previous;
    $('cp-up').disabled = !button;
    categories.hidden = !!button;
    $('cp-back').disabled = !button;
    $('cp-title').textContent = button?.textContent || (classic ? 'Control Panel' : 'Pick a category');
    panel.querySelectorAll('fieldset').forEach(page => { page.hidden = page.id !== button?.dataset.page; });
  }
  categories.querySelectorAll('button').forEach(button => button.onclick = () => show(button));
  $('cp-forward').onclick = () => show(previous);
  $('cp-up').onclick = $('cp-back').onclick = () => show();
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
  preference('cp-clock-format', value => document.dispatchEvent(new CustomEvent('xp:clock-format', { detail: value })));
  $('xp-clock-settings').addEventListener('click', () => {
    if (document.documentElement.classList.contains('aquarium-view')) {
      const format = $('cp-clock-format');
      format.value = format.value === '24' ? '12' : '24';
      format.dispatchEvent(new Event('change'));
      return;
    }
    show(categories.querySelector('[data-page="cp-clock"]'));
    document.dispatchEvent(new CustomEvent('xp:open-window', { detail: { window: 'control-panel' } }));
    $('cp-clock-format').focus();
  });
  preference('cp-session', enabled => { if (!enabled) sessionAudio.pause(); });
  const properties = $('display-properties');
  const style = $('cp-style');
  const theme = $('cp-theme');
  const scheme = () => style.value === 'xp' ? theme.value : style.value;
  const effect = $('cp-effect');
  const tank = $('cp-aquarium');
  const fish = $('cp-fish');
  function scene() {
    if (tank.value !== 'auto') return tank.value;
    return style.value === 'xp' ? 'starlight' : 'classic';
  }
  const delay = $('cp-delay');
  const fonts = $('cp-font');
  const shortcuts = $('cp-shortcuts');
  const sample = properties.querySelector('.dp-sample');
  const choices = {
    plumbing: ['Joint type', 'joint', ['Elbow','Ball','Mixed','Cycle']],
    text: ['Custom text','text','Microsoft Windows'],
    objects: ['Style','style',['Logo','Explode','Splash','Flag']],
    flower: ['Shape','shape',['Cube','Tetrahedron','Pyramids']],
    marquee: ['Text','text','I Love Windows XP!'],
    warp: ['Warp speed','warp',6,1,10],
    lines: ['Speed','speed',90,10,200],
    curves: ['Speed','speed',80,10,200],
  };
  const read = (key, fallback) => {
    try { return localStorage.getItem('jordanhardee-' + key) ?? fallback; }
    catch { return fallback; }
  };
  function select(input, value) {
    if ([...input.options].some(o => o.value === value)) input.value = value;
  }
  // Earlier releases stored the desktop name in the XP color preference.
  const previousScheme = read('cp-theme', 'blue');
  select(style, read('cp-style', previousScheme));
  select(theme, previousScheme);
  select(tank, read('cp-aquarium','auto'));
  select(fish, read('cp-fish','classic'));
  select(effect, read('cp-effect','plumbing'));
  select(fonts, read('cp-font','Normal'));
  delay.value = read('cp-delay','5');
  if (!delay.validity.valid) delay.value = 5;
  shortcuts.checked = read('cp-shortcuts','true') === 'true';
  let draft = {};
  try { draft = JSON.parse(read('saver-options','{}')) || {}; } catch {}
  let saved;
  function apply(save) {
    if (!delay.reportValidity()) return false;
    saved = {
      'cp-aquarium': tank.value, 'cp-fish': fish.value, 'cp-style': style.value, 'cp-theme': theme.value, 'cp-delay': delay.value, 'cp-effect': effect.value,
      'cp-shortcuts': shortcuts.checked, 'cp-font': fonts.value, 'saver-options': JSON.stringify(draft),
    };
    const root = document.documentElement;
    root.dataset.luna = scheme();
    root.dataset.desktop = style.value;
    root.dataset.aquarium = scene();
    root.dataset.fish = fish.value;
    document.dispatchEvent(new CustomEvent('aquarium:scene', { detail: scene() }));
    root.style.setProperty('--luna-size', [11,13,15][fonts.selectedIndex] + 'px');
    document.body.classList.toggle('hide-shortcuts', !shortcuts.checked);
    if (save) {
      document.dispatchEvent(new CustomEvent('desktop:style'));
      try { for (const [key, value] of Object.entries(saved)) localStorage.setItem('jordanhardee-' + key, value); } catch {}
    }
    $('dp-apply').disabled = true;
    return true;
  }
  apply(false);
  const config = () => choices[effect.value.replace(/^98-/, '')];
  const saverOptions = () => draft[effect.value] || {};
  function refresh() {
    sample.dataset.luna = scheme();
    $('dp-tank').dataset.scene = scene();
    $('dp-tank').dataset.luna = scheme();
    $('dp-scene').textContent = tank.value === 'auto'
      ? style.selectedOptions[0].text + ' — ' + tank.querySelector('[value="' + scene() + '"]').text
      : tank.value === 'off' ? 'Show the original desktop background.' : 'Keep this scene when changing themes.';
    theme.disabled = style.value !== 'xp';
    theme.parentElement.hidden = theme.disabled;
    sample.style.fontSize = [11,13,15][fonts.selectedIndex] + 'px';
    $('cp-config').disabled = !config();
    $('cp-show').disabled = effect.value === 'none';
    const active = properties.open && !properties.querySelector('[data-view="saver"]').hidden;
    document.dispatchEvent(new CustomEvent('xp:monitor', { detail: { active, kind:effect.value, options:saverOptions() } }));
  }
  function tab(name) {
    properties.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.tab === name)));
    properties.querySelectorAll('[data-view]').forEach(view => { view.hidden = !view.dataset.view.split(' ').includes(name); });
    $('dp-resolution').value = innerWidth + ' by ' + innerHeight + ' pixels';
    refresh();
  }
  function display(name) {
    if (!properties.open) properties.show();
    $('dp-task').classList.remove('module-task-hidden');
    tab(name);
    focusProperties();
  }
  function focusProperties() {
    document.dispatchEvent(new CustomEvent('desktop:properties'));
    properties.querySelector('[aria-selected="true"]').focus({preventScroll:true});
  }
  $('dp-task').onclick = focusProperties;
  properties.querySelectorAll('[data-tab]').forEach(button => button.onclick = () => tab(button.dataset.tab));
  properties.addEventListener('input', () => { $('dp-apply').disabled = false; });
  [effect,style,theme,fonts,tank].forEach(input => input.onchange = refresh);
  $('dp-ok').onclick = () => { if (apply(true)) properties.close(); };
  $('dp-apply').onclick = () => apply(true);
  $('dp-close').onclick = $('dp-cancel').onclick = () => properties.close();
  properties.onclose = () => {
    $('dp-task').classList.add('module-task-hidden');
    tank.value = saved['cp-aquarium'];
    fish.value = saved['cp-fish'];
    style.value = saved['cp-style'];
    theme.value = saved['cp-theme'];
    effect.value = saved['cp-effect'];
    delay.value = saved['cp-delay'];
    fonts.value = saved['cp-font'];
    shortcuts.checked = saved['cp-shortcuts'];
    draft = JSON.parse(saved['saver-options']);
    $('dp-apply').disabled = true;
    refresh();
  };
  const setup = $('dp-config');
  $('cp-config').onclick = () => {
    const [label,key,fallback,min,max] = config();
    const field = document.createElement(Array.isArray(fallback) ? 'select' : 'input');
    if (Array.isArray(fallback)) {
      fallback.forEach(item => field.add(new Option(item,item.toLowerCase())));
    } else if (typeof fallback === 'number') {
      field.type = 'number'; field.min = min; field.max = max; field.required = true;
    } else field.maxLength = 60;
    field.value = saverOptions()[key] ?? (Array.isArray(fallback) ? fallback[0].toLowerCase() : fallback);
    const row = document.createElement('label');
    row.append(label + ' ',field);
    $('dp-fields').replaceChildren(row);
    $('dp-caption').textContent = effect.selectedOptions[0].text + ' Settings';
    setup.returnValue = '';
    setup.showModal();
    setup.onclose = () => {
      if (setup.returnValue !== 'ok') return;
      draft[effect.value] = { [key]: field.type === 'number' ? field.valueAsNumber : field.value };
      $('dp-apply').disabled = false;
      refresh();
    };
  };
  function info(text) {
    $('dp-info').querySelector('p').textContent = text;
    $('dp-info').showModal();
  }
  $('dp-help').onclick = () => info('Choose a desktop style in Themes. In Aquarium, choose a scene or match the current theme. Apply saves your settings in this browser.');
  $('dp-power').onclick = () => info('Monitor power is managed by your operating system. This desktop controls only the screen saver wait time.');
  $('cp-preview').onclick = () => display('saver');
  $('cp-show').onclick = () => document.dispatchEvent(new CustomEvent('xp:preview-saver', {detail:{options:saverOptions()}}));
  window.xpSaverSettings = () => ({kind:saved['cp-effect'], minutes:Number(saved['cp-delay']), options:JSON.parse(saved['saver-options'])[saved['cp-effect']] || {}});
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
  // Browsers only let sound play once the visitor has pressed a key or clicked,
  // and Safari only for an audio element first started during that press. The
  // boot screen's passwords are typed for visitors who don't touch anything, so
  // unlock the chime's audio element on the first key or click instead (with a
  // twentieth of a second of silence): the startup sound then plays the moment
  // Windows finishes booting, not on the next click on the desktop.
  const SILENCE = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
  let audioUnlocked = false;
  function unlockAudio(event) {
    if (audioUnlocked || !event.isTrusted) return;
    if (event.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta', 'Escape', 'Tab', 'CapsLock'].includes(event.key)) return;
    audioUnlocked = true;
    for (const type of ['keydown', 'pointerdown', 'touchend', 'click']) window.removeEventListener(type, unlockAudio, true);
    if (sessionAudio.src && !sessionAudio.paused) return; // already playing: nothing to unlock
    sessionAudio.src = SILENCE;
    sessionAudio.play().catch(() => { audioUnlocked = false; listenForUnlock(); });
  }
  function listenForUnlock() {
    for (const type of ['keydown', 'pointerdown', 'touchend', 'click']) window.addEventListener(type, unlockAudio, true);
  }
  listenForUnlock();
  $('cp-play').onclick = () => sound($('cp-event').value, true);
  document.addEventListener('libreboot:booted', () => sound('Startup'));
})();
