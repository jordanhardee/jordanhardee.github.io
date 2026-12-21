// "You are visitor number" widget and the Visitor Statistics window.
// Counts come from GoatCounter on the VPS (infrastructure/goatcounter): no
// cookies, no IP addresses stored. The page only reads published totals.
// Everything stays hidden if the counter can't be reached.
(function () {
  'use strict';
  const counter = document.getElementById('site-visit-counter');
  const endpoint = counter?.dataset.statsEndpoint?.trim();
  if (!counter || !endpoint || !/^https:\/\//i.test(endpoint)) return;

  const digits = document.getElementById('site-visit-digits');
  const totalField = document.getElementById('visitor-stats-total');
  const todayField = document.getElementById('visitor-stats-today');
  const sinceField = document.getElementById('visitor-stats-since');
  const statusField = document.getElementById('visitor-stats-status');
  const mapBox = document.getElementById('visitor-stats-map');
  const topList = document.getElementById('visitor-stats-countries');
  const isCount = n => Number.isSafeInteger(n) && n >= 0;

  function displayDate(day) {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return '—';
    const date = new Date(`${day}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  function cleanCountries(raw) {
    const out = [];
    if (raw && typeof raw === 'object') {
      for (const [code, n] of Object.entries(raw)) if (/^[A-Z]{2}$/.test(code) && isCount(n) && n > 0) out.push([code, n]);
    }
    return out.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  async function drawMap(countries) {
    if (!mapBox) return;
    const response = await fetch(mapBox.dataset.map, { cache: 'force-cache' });
    if (!response.ok) throw new Error('map');
    const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
    if (svg.nodeName !== 'svg') throw new Error('map');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', countries.length ? `Visitors from ${countries.length} ${countries.length === 1 ? 'country' : 'countries'}` : 'World map, no visitors counted yet');
    const max = countries.length ? countries[0][1] : 1;
    const names = {};
    for (const path of svg.querySelectorAll('path[id]')) names[path.id] = path.querySelector('title')?.textContent || path.id;
    for (const [code, n] of countries) {
      const path = svg.getElementById ? svg.getElementById(code) : svg.querySelector(`#${code}`);
      if (!path) continue;
      // Log scale, so one busy country doesn't wash out the rest.
      path.style.setProperty('--visits', (0.25 + 0.75 * Math.log(1 + n) / Math.log(1 + max)).toFixed(3));
      path.classList.add('has-visits');
      const title = path.querySelector('title');
      if (title) title.textContent = `${names[code]}: ${n.toLocaleString()}`;
    }
    mapBox.replaceChildren(svg);
    if (topList) {
      topList.textContent = countries.length
        ? 'Top: ' + countries.slice(0, 5).map(([code, n]) => `${names[code] || code} ${n.toLocaleString()}`).join(' · ')
        : 'No countries yet.';
    }
  }

  function show(data) {
    if (!data || !isCount(data.total) || !isCount(data.today)) throw new Error('Invalid counter response');
    digits.textContent = String(data.total).padStart(8, '0');
    totalField.textContent = data.total.toLocaleString();
    todayField.textContent = data.today.toLocaleString();
    sinceField.textContent = displayDate(data.since);
    statusField.textContent = 'Counter online · GoatCounter';
    counter.setAttribute('aria-label', `${data.total.toLocaleString()} visitors. Open visitor statistics.`);
    counter.hidden = false;
    drawMap(cleanCountries(data.countries)).catch(() => { if (mapBox) mapBox.hidden = true; });
  }

  counter.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('xp:open-window', { detail: { window: 'visitor-stats' } }));
  });
  fetch(endpoint, { mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })
    .then(response => { if (!response.ok) throw new Error(`Counter HTTP ${response.status}`); return response.json(); })
    .then(show)
    .catch(() => {
      // Never show a made-up value or a broken widget.
      counter.hidden = true;
      statusField.textContent = 'Counter temporarily unavailable.';
    });
})();
