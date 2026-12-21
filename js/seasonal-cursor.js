// The site's mouse pointer follows the calendar, using animated cursors from
// the CursorPhreak archive (assets/cursors/seasonal/, extracted from the pinned
// jordanhardee/CursorPhreak revision that js/cursor-phreak.js uses). Dates use
// the visitor's own clock and time zone; the pointer changes at local midnight.
//
// Highest priority first:
//   Single days: 9/11 #7142 (the archive only has it as a still cursor),
//     July 4 #10130a, Veterans Day #8507a, Cinco de Mayo #9655a,
//     Groundhog Day #13667a, MLK Day #13602a, Easter and Orthodox Pascha #9398a,
//     first day of Hanukkah #13516a, first day of Kwanzaa (Dec 26) #13523a.
//   Short runs: Wednesday before US Thanksgiving to that Sunday #8418a,
//     Valentine's Day -7 to +3 days #9255a, St. Patrick's Day -3 to +1 #10916a.
//   Seasons: October #10236a, Thanksgiving to Dec 25 #12577a, Dec 26 to Jan 2 #8864a.
//   Any other day: #9735a.
//
// A cursor picked in CursorPhreak replaces it until refresh; "Default Cursor"
// brings back today's.
(function () {
  'use strict';

  const DEFAULT = '9735a';

  // ---------- Dates (all as local calendar days) ----------
  const day = (y, m, d) => new Date(y, m - 1, d);
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
  const within = (date, from, to) => date >= from && date <= to; // whole days, inclusive
  const nthWeekday = (y, m, weekday, n) => { // e.g. 4th Thursday of November
    const first = day(y, m, 1);
    return day(y, m, 1 + ((weekday - first.getDay() + 7) % 7) + (n - 1) * 7);
  };

  // Western Easter: the Gregorian computus (Meeus/Jones/Butcher).
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), date = ((h + l - 7 * m + 114) % 31) + 1;
    return day(y, month, date);
  }
  // Orthodox Pascha: the Julian computus (Meeus), then converted from the Julian
  // calendar to the Gregorian one (13 days in 1900-2099, 14 from 2100).
  function pascha(y) {
    const a = y % 4, b = y % 7, c = y % 19;
    const d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
    const month = Math.floor((d + e + 114) / 31), date = ((d + e + 114) % 31) + 1;
    const gap = Math.floor(y / 100) - Math.floor(y / 400) - 2;
    return day(y, month, date + gap);
  }
  // First day of Hanukkah: 25 Kislev. The browser's Hebrew calendar when it has
  // one, otherwise a table worked out the same way.
  const KISLEV_25 = { 2020: 1211, 2021: 1129, 2022: 1219, 2023: 1208, 2024: 1226, 2025: 1215, 2026: 1205, 2027: 1225, 2028: 1213, 2029: 1202, 2030: 1221, 2031: 1210, 2032: 1128, 2033: 1217, 2034: 1207, 2035: 1226, 2036: 1214, 2037: 1203, 2038: 1222, 2039: 1212, 2040: 1130, 2041: 1218, 2042: 1208, 2043: 1227, 2044: 1215, 2045: 1204, 2046: 1224, 2047: 1213, 2048: 1130, 2049: 1220, 2050: 1210, 2051: 1129, 2052: 1216, 2053: 1206, 2054: 1226, 2055: 1215, 2056: 1203, 2057: 1222, 2058: 1211, 2059: 1130, 2060: 1218 };
  function hanukkah(y) {
    try {
      const hebrew = new Intl.DateTimeFormat('en-u-ca-hebrew', { month: 'long', day: 'numeric' });
      for (let d = day(y, 11, 20); d.getMonth() >= 10 && d.getFullYear() === y; d = addDays(d, 1)) {
        const parts = Object.fromEntries(hebrew.formatToParts(d).map(p => [p.type, p.value]));
        if (parts.month === 'Kislev' && parts.day === '25') return d;
      }
    } catch { /* no Hebrew calendar in this browser */ }
    const code = KISLEV_25[y];
    return code ? day(y, Math.floor(code / 100), code % 100) : null;
  }

  function cursorFor(now = new Date()) {
    const y = now.getFullYear();
    const today = day(y, now.getMonth() + 1, now.getDate());
    const thanksgiving = nthWeekday(y, 11, 4, 4);
    const first = hanukkah(y);

    // Single days
    if (sameDay(today, day(y, 9, 11))) return '7142';
    if (sameDay(today, day(y, 7, 4))) return '10130a';
    if (sameDay(today, day(y, 11, 11))) return '8507a';
    if (sameDay(today, day(y, 5, 5))) return '9655a';
    if (sameDay(today, day(y, 2, 2))) return '13667a';
    if (sameDay(today, nthWeekday(y, 1, 1, 3))) return '13602a';
    if (sameDay(today, easter(y)) || sameDay(today, pascha(y))) return '9398a';
    if (first && sameDay(today, first)) return '13516a';
    if (sameDay(today, day(y, 12, 26))) return '13523a';
    // Short runs
    if (within(today, addDays(thanksgiving, -1), addDays(thanksgiving, 3))) return '8418a';
    if (within(today, day(y, 2, 7), day(y, 2, 17))) return '9255a';
    if (within(today, day(y, 3, 14), day(y, 3, 18))) return '10916a';
    // Seasons
    if (today.getMonth() === 9) return '10236a';
    if (within(today, thanksgiving, day(y, 12, 25))) return '12577a';
    if (within(today, day(y, 12, 26), day(y, 12, 31)) || within(today, day(y, 1, 1), day(y, 1, 2))) return '8864a';
    return DEFAULT;
  }

  // ---------- Showing a cursor (shared with js/cursor-phreak.js) ----------
  let timer = null;
  function stop() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }
  function use(cursor) {
    stop();
    const { frames, delays, hx, hy } = cursor;
    const root = document.documentElement;
    root.classList.add('cursorphreak-active');
    let index = 0;
    (function tick() {
      const current = index;
      root.style.setProperty('--cursorphreak-cursor', `url("${frames[current]}") ${hx} ${hy}, auto`);
      if (frames.length > 1) {
        index = (index + 1) % frames.length;
        timer = setTimeout(tick, Math.max(16, delays[current] || 100));
      }
    })();
  }
  function clear() {
    stop();
    document.documentElement.classList.remove('cursorphreak-active');
    document.documentElement.style.removeProperty('--cursorphreak-cursor');
  }

  // ---------- Today's cursor ----------
  const cache = new Map();
  let current = null; // { id, frames, delays, hx, hy }
  let overridden = false; // a cursor picked in CursorPhreak wins until refresh

  function fetchCursor(id) {
    if (!cache.has(id)) {
      cache.set(id, fetch(`assets/cursors/seasonal/${id}.json?v=1`).then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }).catch(error => { cache.delete(id); throw error; }));
    }
    return cache.get(id);
  }
  function applyToday() {
    const id = cursorFor();
    if (current?.id === id && !overridden) return Promise.resolve(current);
    return fetchCursor(id).then(cursor => {
      current = cursor;
      if (!overridden) use(cursor);
      document.dispatchEvent(new CustomEvent('cursor:seasonal', { detail: cursor }));
      return cursor;
    }).catch(() => null);
  }
  // Check again just after local midnight, for visitors who stay overnight.
  function scheduleMidnight() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
    setTimeout(() => { applyToday(); scheduleMidnight(); }, Math.min(next - now, 2 ** 31 - 1));
  }

  window.XPCursor = {
    use, stop, clear,
    // CursorPhreak calls these when a visitor picks a cursor or resets.
    override(cursor) { overridden = true; use(cursor); },
    restore() { overridden = false; return applyToday().then(cursor => { if (!cursor) clear(); return cursor; }); },
    today: () => current,
    cursorFor, easter, pascha, hanukkah,
  };

  const touchOnly = window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;
  if (!touchOnly) { applyToday(); scheduleMidnight(); }
})();
