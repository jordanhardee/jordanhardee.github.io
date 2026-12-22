// Desktop XP window manager: draggable title bars, eight-way edge resizing, stacking,
// and locally saved positions. Narrow screens keep the original stacked layout.
(function () {
  const windows = [...document.querySelectorAll('.hn-panel, .intel-panel, .apod-panel, .office-panel, .xp-app-window')];
  if (!windows.length) return;

  const properties = document.getElementById('display-properties');
  const desktop = window.matchMedia('(min-width: 1051px)');
  const storageKey = 'jordanhardee-xp-windows-v1';
  const headerSelector = '.hn-header, .intel-header, .apod-header, .office-header, .xp-app-header';
  const minWidth = 245;
  const minHeight = 185;
  let taskbarHeight = 38;
  let topInset = 0;
  function panelBounds() {
    const style = document.documentElement.dataset.desktop;
    topInset = style === 'mate' || style === 'qubes' ? 30 : 0;
    taskbarHeight = style === 'qubes' ? 0 : style === 'mate' ? 28 : style === 'trisquel' ? 40 : 38;
  }
  const happyFallbackRatio = 512 / 910;
  let active = null;
  // Windows start at 60 (css .xp-app-window), above the site title (50) and
  // its pins (51); bringing one forward only ever moves it higher.
  let highestLayer = 60;
  let saved = {};

  try {
    const previous = JSON.parse(window.localStorage.getItem(storageKey) || '{}');
    if (previous && typeof previous === 'object' && !Array.isArray(previous)) saved = previous;
  } catch { /* Local storage can be disabled in private browsing. */ }

  function numberOr(value, fallback) {
    return Number.isFinite(value) ? value : fallback;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), Math.max(min, max));
  }

  function isHappy(module) {
    return module.dataset.window === 'happy-exe';
  }

  function happyRatio(module) {
    const video = module.querySelector('video');
    return video?.videoWidth > 0 && video?.videoHeight > 0
      ? video.videoWidth / video.videoHeight : happyFallbackRatio;
  }

  function happyChrome(module) {
    const styles = window.getComputedStyle(module);
    const side = (parseFloat(styles.borderLeftWidth) || 2) + (parseFloat(styles.borderRightWidth) || 2);
    const topBottom = (parseFloat(styles.borderTopWidth) || 2) + (parseFloat(styles.borderBottomWidth) || 2);
    const header = module.querySelector('.xp-app-header')?.getBoundingClientRect().height || 36;
    return { side, height: topBottom + header };
  }

  function happyHeight(module, width) {
    const chrome = happyChrome(module);
    return chrome.height + (width - chrome.side) / happyRatio(module);
  }

  function defaultRect(module) {
    if (module.classList.contains('xp-app-window')) {
      const sizes = {
        cyberchef: [1250, 790],
        'internet-explorer': [1010, 745],
        biblio: [1010, 745],
        'cursor-phreak': [460, 615],
        'club-penguin': [875, 655],
        doom: [925, 720],
        'space-cadet-pinball': [614, 508],
        torrent: [940, 620],
        'control-panel': [705, 485],
        'qube-manager': [850, 458], 'linux-files': [680, 465],
        'media-player': [760, 540],
        'cmd-terminal': [630, 460],
        'kali-terminal': [780, 570],
        'patrick-stewart': [900, 660],
        blackjack: [850, 760],
        'brainrot-slots': [640, 690],
        'todo-folder': [640, 430],
        messenger: [300, 446],
        'messenger-im': [560, 430],
        solitaire: [1030, 710],
        chess: [940, 750],
        'unit-converter': [620, 500],
        'graph-calculator': [740, 750],
        'fractal-explorer': [850, 780],
        stellarium: [1050, 740],
        about: [590, 550],
        contact: [540, 630],
        guestbook: [680, 705],
        credits: [540, 420],
        'release-cats': [360, 255],
        'happy-exe': [290, 560],
        'zoom-exe': [480, 520],
        'visitor-stats': [540, 600],
      };
      const [preferredWidth, preferredHeight] = sizes[module.dataset.window] || [540, 385];
      const width = Math.min(preferredWidth, window.innerWidth - 30);
      const height = isHappy(module) ? happyHeight(module, width)
        : Math.min(preferredHeight, window.innerHeight - taskbarHeight - 30);
      return {
        left: module.dataset.window === 'happy-exe'
          ? Math.max(10, Math.round(window.innerWidth * 0.045))
          : module.dataset.window === 'zoom-exe'
            ? Math.max(0, window.innerWidth - width - 24)
            : Math.max(0, Math.round((window.innerWidth - width) / 2)),
        top: module.dataset.window === 'zoom-exe' ? 64
          : Math.max(8, Math.round((window.innerHeight - taskbarHeight - height) / 2)),
        width, height,
      };
    }
    const sidebar = module.parentElement;
    const bounds = sidebar.getBoundingClientRect();
    const styles = window.getComputedStyle(sidebar);
    const paddingLeft = parseFloat(styles.paddingLeft) || 0;
    const paddingRight = parseFloat(styles.paddingRight) || 0;
    const paddingTop = parseFloat(styles.paddingTop) || 0;
    const paddingBottom = parseFloat(styles.paddingBottom) || 0;
    const gap = parseFloat(styles.gap) || 0;
    const siblings = windows.filter(item => item.parentElement === sidebar);
    const index = siblings.indexOf(module);
    const height = (bounds.height - paddingTop - paddingBottom - gap * (siblings.length - 1)) / siblings.length;
    return {
      left: bounds.left + paddingLeft,
      top: bounds.top + paddingTop + index * (height + gap),
      width: bounds.width - paddingLeft - paddingRight,
      height,
    };
  }

  function boundedRect(rect) {
    const usableHeight = Math.max(minHeight, window.innerHeight - taskbarHeight - topInset - 5);
    const width = clamp(numberOr(rect.width, minWidth), minWidth, window.innerWidth - 8);
    const height = clamp(numberOr(rect.height, minHeight), minHeight, usableHeight);
    return {
      left: clamp(numberOr(rect.left, 0), 0, window.innerWidth - width),
      top: clamp(numberOr(rect.top, 0), topInset, topInset + usableHeight - height),
      width, height,
    };
  }

  function boundedHappyRect(module, rect) {
    const chrome = happyChrome(module);
    const usableHeight = Math.max(120, window.innerHeight - taskbarHeight - topInset - 5);
    const maxWidth = Math.min(window.innerWidth - 8,
      chrome.side + Math.max(1, usableHeight - chrome.height) * happyRatio(module));
    const width = clamp(numberOr(rect.width, 290), Math.min(190, maxWidth), maxWidth);
    const height = happyHeight(module, width);
    return {
      left: clamp(numberOr(rect.left, 0), 0, window.innerWidth - width),
      top: clamp(numberOr(rect.top, 0), topInset, topInset + usableHeight - height),
      width, height,
    };
  }

  function setRect(module, rect) {
    const next = isHappy(module) ? boundedHappyRect(module, rect) : boundedRect(rect);
    for (const property of ['left', 'top', 'width', 'height']) {
      module.style[property] = `${next[property]}px`;
    }
  }

  function currentRect(module) {
    const rect = module.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }

  function remember(module) {
    saved[module.dataset.window] = currentRect(module);
    try { window.localStorage.setItem(storageKey, JSON.stringify(saved)); }
    catch { /* Drag and resize still work without persistence. */ }
  }

  function front(module) {
    if (!desktop.matches) {
      // Compact windows share a fixed layer just below the panels.
      properties.style.zIndex = module === properties ? '10000' : '9998';
    } else if (module === properties || module.classList.contains('xp-floating-window')) {
      module.style.zIndex = String(++highestLayer);
    }
  }

  function enableDesktop() {
    if (windows[0].classList.contains('xp-floating-window')) return;
    windows.forEach(module => {
      const initial = defaultRect(module);
      const previous = saved[module.dataset.window];
      module.classList.add('xp-floating-window');
      setRect(module, previous && typeof previous === 'object' ? {
        left: numberOr(previous.left, initial.left),
        top: numberOr(previous.top, initial.top),
        width: numberOr(previous.width, initial.width),
        height: numberOr(previous.height, initial.height),
      } : initial);
      front(module);
    });
  }

  function disableDesktop() {
    active = null;
    windows.forEach(module => {
      module.classList.remove('xp-floating-window', 'xp-is-dragging');
      for (const property of ['left', 'top', 'width', 'height', 'zIndex']) {
        module.style[property] = '';
      }
    });
  }

  function fitViewport() {
    document.querySelector('.control-panel').style.translate = '';
    if (!desktop.matches) {
      disableDesktop();
      return;
    }
    if (!windows[0].classList.contains('xp-floating-window')) {
      enableDesktop();
      return;
    }
    for (const module of windows) {
      if (document.fullscreenElement === module || module.classList.contains('module-is-expanded') || module.classList.contains('module-closed') || module.classList.contains('module-minimized')) continue;
      // Undragged windows stay in their sidebar columns as the viewport changes;
      // user-positioned windows retain their coordinates, constrained onscreen.
      setRect(module, saved[module.dataset.window] ? currentRect(module) : defaultRect(module));
    }
  }

  // Display Properties participates in normal stacking but keeps its
  // content-driven dimensions. Leave the taskbar and top panel reachable.
  function placeProperties(rect = currentRect(properties)) {
    if (!properties.open) return;
    properties.style.left = clamp(rect.left, 0, innerWidth - rect.width) + 'px';
    properties.style.top = clamp(rect.top, topInset, innerHeight - taskbarHeight - rect.height) + 'px';
  }
  document.addEventListener('desktop:properties', () => {
    const rect = currentRect(properties);
    if (!properties.style.left) {
      rect.left = (innerWidth - rect.width) / 2;
      rect.top = (innerHeight - rect.height + topInset - taskbarHeight) / 2;
    }
    placeProperties(rect);
    front(properties);
  });
  properties.addEventListener('pointerdown', () => front(properties));
  properties.querySelector('.dp-heading').addEventListener('pointerdown', event =>
    begin(event, properties, 'move', event.currentTarget));
  properties.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented) properties.close();
  });
  window.addEventListener('resize', () => placeProperties());

  function begin(event, module, kind, handle, direction = '') {
    if (!desktop.matches && module !== properties && module.dataset.window !== 'control-panel') return;
    if (event.button !== 0 || document.fullscreenElement === module || module.classList.contains('module-is-expanded')) return;
    if (kind === 'move' && event.target.closest('button, a, .xp-window-controls')) return;
    event.preventDefault();
    front(module);
    active = {
      module, kind, handle, direction, pointerId: event.pointerId,
      x: event.clientX, y: event.clientY,
      rect: currentRect(module),
    };
    module.classList.add('xp-is-dragging');
    try { handle.setPointerCapture(event.pointerId); } catch { /* Window listeners also handle the gesture. */ }
  }

  function move(event) {
    if (!active || event.pointerId !== active.pointerId) return;
    const dx = event.clientX - active.x;
    const dy = event.clientY - active.y;
    const rect = { ...active.rect };
    if (active.kind === 'move') {
      rect.left += dx;
      rect.top += dy;
    } else if (isHappy(active.module)) {
      // The height belongs to the video, not to the pointer's independent
      // X/Y movement. Resize either axis and derive the other from 512:910.
      const direction = active.direction;
      const deltaWidth = direction.includes('w') ? -dx : direction.includes('e') ? dx : null;
      const deltaFromHeight = (direction.includes('n') ? -dy : dy) * happyRatio(active.module);
      const delta = deltaWidth === null ? deltaFromHeight
        : direction.includes('n') || direction.includes('s')
          ? Math.abs(deltaWidth) > Math.abs(deltaFromHeight) ? deltaWidth : deltaFromHeight
          : deltaWidth;
      const requestedWidth = active.rect.width + delta;
      const chrome = happyChrome(active.module);
      const availableHeight = Math.max(120, window.innerHeight - taskbarHeight - topInset - 5);
      const maxWidth = Math.min(window.innerWidth - 8,
        chrome.side + Math.max(1, availableHeight - chrome.height) * happyRatio(active.module));
      rect.width = clamp(requestedWidth, Math.min(190, maxWidth), maxWidth);
      rect.height = happyHeight(active.module, rect.width);
      if (direction.includes('w')) rect.left = active.rect.left + active.rect.width - rect.width;
      else if (!direction.includes('e')) rect.left += (active.rect.width - rect.width) / 2;
      if (direction.includes('n')) rect.top = active.rect.top + active.rect.height - rect.height;
      else if (!direction.includes('s')) rect.top += (active.rect.height - rect.height) / 2;
    } else {
      // Resize from any of the eight XP window handles while anchoring
      // the opposite side in place (including north and west edges).
      const right = active.rect.left + active.rect.width;
      const bottom = active.rect.top + active.rect.height;
      const maxBottom = Math.max(minHeight, window.innerHeight - taskbarHeight - 5);
      let nextRight = right;
      let nextBottom = bottom;
      if (active.direction.includes('w')) rect.left = clamp(active.rect.left + dx, 0, right - minWidth);
      if (active.direction.includes('e')) nextRight = clamp(right + dx, rect.left + minWidth, window.innerWidth);
      if (active.direction.includes('n')) rect.top = clamp(active.rect.top + dy, topInset, bottom - minHeight);
      if (active.direction.includes('s')) nextBottom = clamp(bottom + dy, rect.top + minHeight, maxBottom);
      rect.width = nextRight - rect.left;
      rect.height = nextBottom - rect.top;
    }
    if (active.module === properties) placeProperties(rect);
    else if (!desktop.matches) {
      // The compact Control Panel fills most of the screen. Let its title
      // bar move aside far enough to reach the icons underneath.
      active.module.style.translate = clamp(rect.left - 10, 52 - rect.width, innerWidth - 72) + 'px ' +
        clamp(rect.top - topInset - 10, -6, innerHeight - taskbarHeight - topInset - 44) + 'px';
    } else setRect(active.module, rect);
  }

  function finish(event) {
    if (!active || event.pointerId !== active.pointerId) return;
    const { module, handle, pointerId } = active;
    active = null;
    module.classList.remove('xp-is-dragging');
    try { if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId); }
    catch { /* Already released. */ }
    if (module !== properties && desktop.matches) remember(module);
  }

  const names = {
    'hacker-news': 'Hacker News',
    'threat-intel': 'Cyber Threat Wire',
    'nasa-apod': 'NASA APOD',
    'daily-office': 'Daily Office',
    'cyberchef': 'CyberChef',
    'internet-explorer': 'Internet Explorer',
    biblio: 'Biblio',
    'cursor-phreak': 'CursorPhreak',
    'club-penguin': 'Club Penguin',
    doom: 'DOOM',
    'space-cadet-pinball': '3D Pinball',
    torrent: 'TorrentXP',
    'control-panel': 'Control Panel',
    'qube-manager': 'Qube Manager', 'linux-files': 'Home Folder',
    'media-player': 'Windows Media Player',
    'cmd-terminal': 'Command Prompt',
    'kali-terminal': 'Kali terminal',
    'contact': 'Contact',
    'blackjack': 'Blackjack',
    'brainrot-slots': 'Brainrot Bonanza',
    'todo-folder': 'To Do',
    messenger: 'Sign On',
    'messenger-im': 'Instant Message',
    'solitaire': 'Solitaire',
    'chess': 'Chess',
    'unit-converter': 'Unit Converter',
    'graph-calculator': 'Graphing Calculator',
    'fractal-explorer': 'Fractal Explorer',
    'stellarium': 'Stellarium Web',
    'wikipedia-featured': 'Wikipedia Article of the Day',
    'news': 'News',
    'about': 'About Me',
    'credits': 'Credits',
    'patrick-stewart': 'Patrick Stewart Memorial',
    'release-cats': 'Release the Cats',
    'happy-exe': 'happy.exe',
    'zoom-exe': 'Zoom.exe',
  };
  windows.forEach(module => {
    const header = module.querySelector(headerSelector);
    header?.addEventListener('pointerdown', event => begin(event, module, 'move', header));
    for (const direction of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) {
      const handle = document.createElement('span');
      handle.className = 'xp-resize-handle';
      handle.dataset.direction = direction;
      handle.title = `Resize from ${direction.toUpperCase()}`;
      if (direction === 'se') {
        handle.setAttribute('role', 'button');
        handle.setAttribute('tabindex', '0');
        handle.setAttribute('aria-label', `Resize ${names[module.dataset.window]} using arrow keys`);
        handle.title = 'Drag to resize, or use arrow keys';
      } else {
        handle.setAttribute('aria-hidden', 'true');
      }
      handle.addEventListener('pointerdown', event => begin(event, module, 'resize', handle, direction));
      module.appendChild(handle);
    }
    module.querySelector('.xp-resize-handle[data-direction="se"]').addEventListener('keydown', event => {
      if (!desktop.matches || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      front(module);
      const rect = currentRect(module);
      const step = event.shiftKey ? 40 : 15;
      if (isHappy(module)) {
        const delta = (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? step : -step)
          * (event.key === 'ArrowUp' || event.key === 'ArrowDown' ? happyRatio(module) : 1);
        const width = rect.width + delta;
        const height = happyHeight(module, width);
        rect.left += (rect.width - width) / 2;
        rect.top += (rect.height - height) / 2;
        rect.width = width;
        setRect(module, rect);
        remember(module);
        return;
      }
      if (event.key === 'ArrowRight') rect.width += step;
      if (event.key === 'ArrowLeft') rect.width -= step;
      if (event.key === 'ArrowDown') rect.height += step;
      if (event.key === 'ArrowUp') rect.height -= step;
      setRect(module, rect);
      remember(module);
    });
    module.addEventListener('pointerdown', () => front(module));
  });

  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  window.addEventListener('resize', fitViewport);
  document.addEventListener('xp:bring-to-front', event => {
    const module = windows.find(item => item.dataset.window === event.detail?.window);
    if (module) front(module);
  });
  let happyNormalRect = null;
  document.addEventListener('xp:happy-size-change', event => {
    const module = windows.find(item => isHappy(item));
    if (!module || !desktop.matches) return; // Phone layout uses CSS sizes.
    if (event.detail?.enlarged) {
      happyNormalRect = currentRect(module);
      const chrome = happyChrome(module);
      const height = Math.max(120, window.innerHeight - taskbarHeight - 18);
      const width = chrome.side + (height - chrome.height) * happyRatio(module);
      setRect(module, { left: module.getBoundingClientRect().left, top: 9, width, height });
    } else if (happyNormalRect) {
      setRect(module, happyNormalRect);
      happyNormalRect = null;
    }
    remember(module);
  });
  document.addEventListener('xp:happy-video-metadata', () => {
    const module = windows.find(item => isHappy(item));
    if (module && desktop.matches) setRect(module, currentRect(module));
  });
  document.addEventListener('desktop:style', () => {
    panelBounds();
    fitViewport();
    placeProperties();
  });
  document.addEventListener('xp:window-opened', event => {
    const module = windows.find(w => w.dataset.window === event.detail.window);
    if (desktop.matches && module && module.offsetWidth && !module.classList.contains('module-is-expanded')) setRect(module, currentRect(module));
  });
  fitViewport();
})();
