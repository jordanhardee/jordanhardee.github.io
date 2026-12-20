// Start > Log Off / Turn Off Computer. As on XP, the desktop slowly drains to
// grey behind the dialog. Turn Off and Restart come back through the Libreboot boot.
(function () {
  'use strict';

  const fade = document.getElementById('xp-session-fade');
  const turnoffDialog = document.getElementById('xp-turnoff-dialog');
  const logoffDialog = document.getElementById('xp-logoff-dialog');
  const screen = document.getElementById('xp-session-screen');
  const savingText = document.getElementById('xp-session-saving-text');
  const menu = document.getElementById('xp-start-menu');
  const start = document.getElementById('xp-start-button');
  if (!fade || !turnoffDialog || !logoffDialog || !screen) return;

  let openDialog = null;
  let returnFocus = null;
  let timers = [];

  function later(fn, ms) { timers.push(window.setTimeout(fn, ms)); }
  function clearTimers() { timers.forEach(window.clearTimeout); timers = []; }

  function closeStartMenu() {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    start?.setAttribute('aria-expanded', 'false');
  }

  function bootThroughFirmware() {
    const url = new URL(window.location.href);
    url.searchParams.set('boot', '1');
    window.location.assign(url.href);
  }

  function gray(on) {
    if (on) {
      fade.hidden = false;
      // Let the browser paint the colour frame first so the fade is visible.
      void fade.offsetWidth;
      fade.classList.add('is-gray');
    } else {
      fade.classList.remove('is-gray');
      later(() => { if (!fade.classList.contains('is-gray')) fade.hidden = true; }, 450);
    }
  }

  function show(dialog) {
    clearTimers();
    closeStartMenu();
    if (!openDialog && screen.hidden) returnFocus = document.activeElement;
    [turnoffDialog, logoffDialog].forEach(d => { d.hidden = d !== dialog; });
    openDialog = dialog;
    if (screen.hidden) gray(true);
    dialog.querySelector('.xp-session-choice')?.focus();
  }

  function hideDialog() {
    if (!openDialog) return;
    openDialog.hidden = true;
    openDialog = null;
  }

  function cancel() {
    hideDialog();
    if (screen.hidden) {
      gray(false);
      returnFocus?.focus?.();
    }
  }

  function setScreen(mode, text) {
    screen.hidden = false;
    screen.dataset.mode = mode;
    if (text && savingText) savingText.textContent = text;
  }

  function backToDesktop() {
    clearTimers();
    screen.dataset.mode = 'leaving';
    gray(false);
    later(() => { screen.hidden = true; screen.dataset.mode = ''; }, 420);
  }

  function closeAllWindows() {
    document.querySelectorAll('[data-window].xp-app-window:not(.module-closed), [data-window].hn-panel:not(.module-closed), [data-window].intel-panel:not(.module-closed), [data-window].apod-panel:not(.module-closed), [data-window].office-panel:not(.module-closed)')
      .forEach(module => document.dispatchEvent(new CustomEvent('xp:close-window', { detail: { window: module.dataset.window } })));
    document.dispatchEvent(new CustomEvent('xp:close-window', { detail: { window: 'ios-device' } }));
  }

  document.getElementById('xp-menu-turnoff')?.addEventListener('click', () => show(turnoffDialog));
  document.getElementById('xp-menu-logoff')?.addEventListener('click', () => show(logoffDialog));
  document.querySelectorAll('[data-session-cancel]').forEach(button => button.addEventListener('click', cancel));

  document.getElementById('xp-session-standby')?.addEventListener('click', () => {
    hideDialog();
    setScreen('standby');
  });
  document.getElementById('xp-session-turnoff')?.addEventListener('click', () => {
    hideDialog();
    window.xpSound?.('Shutdown');
    setScreen('saving', 'Saving your settings...');
    later(() => setScreen('off'), 1900);
  });
  document.getElementById('xp-session-restart')?.addEventListener('click', () => {
    hideDialog();
    window.xpSound?.('Shutdown');
    setScreen('saving', 'Saving your settings...');
    later(bootThroughFirmware, 3350);
  });
  document.getElementById('xp-session-switch')?.addEventListener('click', () => {
    hideDialog();
    setScreen('welcome');
    document.getElementById('xp-welcome-user')?.focus();
  });
  document.getElementById('xp-session-logoff')?.addEventListener('click', () => {
    hideDialog();
    window.xpSound?.('Logoff');
    setScreen('saving', 'Logging off...');
    closeAllWindows();
    later(() => setScreen('saving', 'Saving your settings...'), 1000);
    later(() => { setScreen('welcome'); document.getElementById('xp-welcome-user')?.focus(); }, 2100);
  });
  document.getElementById('xp-welcome-user')?.addEventListener('click', () => {
    window.xpSound?.('Logon');
    setScreen('saving', 'Loading your personal settings...');
    later(backToDesktop, 1100);
  });
  document.getElementById('xp-welcome-power')?.addEventListener('click', () => show(turnoffDialog));
  document.getElementById('xp-session-power-on')?.addEventListener('click', bootThroughFirmware);

  // Stand By wakes on any click or key, like jiggling the mouse.
  function wake(event) {
    if (screen.hidden || screen.dataset.mode !== 'standby') return;
    event.preventDefault();
    backToDesktop();
  }
  screen.addEventListener('pointerdown', wake);
  document.addEventListener('keydown', event => {
    if (!screen.hidden && screen.dataset.mode === 'standby') { wake(event); return; }
    if (!openDialog) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancel(); return; }
    if (event.key === 'Tab') {
      const focusables = [...openDialog.querySelectorAll('button')];
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      else if (!openDialog.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const choices = [...openDialog.querySelectorAll('.xp-session-choice')];
      const index = choices.indexOf(document.activeElement);
      if (index < 0) return;
      event.preventDefault();
      choices[(index + (event.key === 'ArrowRight' ? 1 : choices.length - 1)) % choices.length].focus();
    }
  }, true);
  // Clicking the greyed-out desktop does nothing, as on XP.
  fade.addEventListener('pointerdown', event => event.preventDefault());
})();
