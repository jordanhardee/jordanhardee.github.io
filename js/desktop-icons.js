// XP desktop icons: click to select, drag them around, and on release they glide
// back to where they started (as if "Auto Arrange" were switched on).
(function () {
  'use strict';

  const desktops = [...document.querySelectorAll('.desktop-icon-museum, .desktop-app-icons')].filter(node => !node.querySelector('.desktop-app-icons'));
  if (!desktops.length) return;
  const icons = desktops.flatMap(desk => [...desk.querySelectorAll('.nostalgia-desktop-icon, .xp-desktop-shortcut, .xp-app-shortcut')]);
  const floppa = document.getElementById('floppa-exe-shortcut');
  const threshold = 5;
  let drag = null;
  let swallowClickUntil = 0;

  icons.forEach(icon => {
    icon.classList.add('xp-draggable-icon');
    icon.querySelectorAll('img').forEach(img => { img.draggable = false; });
  });

  function currentIcons() {
    return [...icons, ...document.querySelectorAll('#linux-desktop > button')];
  }

  function select(icon) {
    currentIcons().forEach(item => {
      // Floppa.exe manages its own selected state (and aria-pressed).
      if (item !== floppa) item.classList.toggle('is-selected', item === icon);
    });
  }

  function settle(icon) {
    icon.classList.remove('is-dragging');
    icon.classList.add('is-returning');
    icon.style.transform = '';
    const done = () => {
      icon.classList.remove('is-returning');
      icon.style.zIndex = '';
      icon.removeEventListener('transitionend', done);
    };
    icon.addEventListener('transitionend', done);
    window.setTimeout(done, 400);
  }

  desktops.forEach(desktop => desktop.addEventListener('pointerdown', event => {
    const icon = event.target.closest('.xp-draggable-icon');
    if (!icon || (event.pointerType === 'mouse' && event.button !== 0)) return;
    select(icon);
    drag = { icon, id: event.pointerId, x: event.clientX, y: event.clientY, moving: false };
  }));

  window.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moving) {
      if (Math.hypot(dx, dy) < threshold) return;
      drag.moving = true;
      drag.icon.classList.remove('is-returning');
      drag.icon.classList.add('is-dragging');
      drag.icon.style.zIndex = '60';
      try { drag.icon.setPointerCapture(event.pointerId); } catch { /* window still hears the moves */ }
    }
    event.preventDefault();
    drag.icon.style.transform = `translate(${dx}px, ${dy}px)`;
  }, { passive: false });

  function finish(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const { icon, moving } = drag;
    drag = null;
    try { if (icon.hasPointerCapture(event.pointerId)) icon.releasePointerCapture(event.pointerId); } catch { /* released */ }
    if (!moving) return;
    // A drag isn't a click: don't launch the app it was dropped from.
    swallowClickUntil = performance.now() + 350;
    settle(icon);
  }
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);

  window.addEventListener('click', event => {
    if (performance.now() > swallowClickUntil) return;
    if (!event.target.closest?.('.xp-draggable-icon')) return;
    swallowClickUntil = 0;
    event.stopImmediatePropagation();
    event.preventDefault();
  }, true);
  window.addEventListener('dblclick', event => {
    if (performance.now() > swallowClickUntil || !event.target.closest?.('.xp-draggable-icon')) return;
    event.stopImmediatePropagation();
    event.preventDefault();
  }, true);

  // Keep the marquee in viewport coordinates, even on a scrolled desktop.
  let box = null;
  function clearBox() {
    if (!box) return;
    box.element.remove();
    document.documentElement.classList.remove('desktop-dragging');
    box = null;
  }
  document.addEventListener('pointerdown', event => {
    if (event.button || !event.isPrimary || drag) return;
    if (event.pointerType === 'touch') {
      if (!event.target.closest('#linux-desktop > button')) select(null);
      return;
    }
    if (!event.target.matches('body, html, .page-wrapper, .content, .sidebar-left, .sidebar-right, .desktop-icon-museum, .desktop-app-icons')) return;
    event.preventDefault();
    event.target.setPointerCapture(event.pointerId);
    const element = document.createElement('div');
    element.className = 'desktop-selection';
    element.hidden = true;
    document.body.append(element);
    document.documentElement.classList.add('desktop-dragging');
    select(null);
    box = { element, id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  window.addEventListener('pointermove', event => {
    if (event.pointerId !== box?.id) return;
    const left = Math.min(box.x, event.clientX);
    const top = Math.min(box.y, event.clientY);
    const right = Math.max(box.x, event.clientX);
    const bottom = Math.max(box.y, event.clientY);
    if (box.element.hidden && right - left + bottom - top < threshold) return;
    box.element.hidden = false;
    Object.assign(box.element.style, {
      left: left + 'px', top: top + 'px', width: right - left + 'px', height: bottom - top + 'px'
    });
    const floor = desktops[0].getBoundingClientRect().bottom;
    for (const icon of currentIcons()) {
      const hit = [...icon.children].some(part => {
        const r = part.getBoundingClientRect();
        return r.width && r.right > left && r.left < right && r.bottom > top && r.top < Math.min(bottom, floor);
      });
      icon.classList.toggle('is-selected', hit);
      if (icon === floppa) icon.setAttribute('aria-pressed', String(hit));
    }
  });
  for (const type of ['pointerup','pointercancel']) window.addEventListener(type, event => {
    if (event.pointerId === box?.id) clearBox();
  });
  document.addEventListener('aquarium:cursor-locked', () => {
    clearBox();
    if (drag) { const { icon, id, moving } = drag; drag = null;
      try { if (icon.hasPointerCapture(id)) icon.releasePointerCapture(id); } catch { /* already released */ }
      if (moving) settle(icon);
    }
  });
  window.addEventListener('blur', clearBox);
  window.addEventListener('keydown', event => {
    if (box && event.key === 'Escape') clearBox();
  });
  // Native image dragging would show a ghost and steal the gesture.
  desktops.forEach(desktop => desktop.addEventListener('dragstart', event => event.preventDefault()));
})();
