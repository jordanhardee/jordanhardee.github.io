// The picture on apod.html, from NASA's current public WordPress APOD feed. It
// replaces the old api.nasa.gov planetary/apod endpoint (retired December 2026).
(function () {
  const endpoint = 'https://science.nasa.gov/wp-json/wp/v2/apod-basic?per_page=1&page=';
  const $ = name => document.getElementById(`apod-${name}`);
  const [message, image, imageLink, title, date, credit, explanation, visual, source, older, newer] =
    ['message', 'image', 'image-link', 'title', 'date', 'credit', 'explanation', 'visual', 'source', 'older', 'newer'].map($);
  let page = 1; // 1 is today's picture, 2 the day before, and so on
  let request = 0;
  let shown = '';

  function nasaLink(value, fallback) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && (url.hostname === 'nasa.gov' || url.hostname.endsWith('.nasa.gov'))
        ? url.href : fallback;
    } catch {
      return fallback;
    }
  }

  // Feed fields can contain HTML links; only render their text, never HTML.
  function plainText(markup) {
    const parsed = new DOMParser().parseFromString(typeof markup === 'string' ? markup : '', 'text/html');
    return (parsed.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function say(text) {
    message.textContent = text;
    message.hidden = !text;
  }

  function show(entry) {
    const url = nasaLink(entry.permalink || entry.url, 'https://science.nasa.gov/apod/');
    const picture = nasaLink(entry.hdurl, '');
    const video = entry.media_type === 'video';
    source.href = url;
    imageLink.href = video || !picture ? url : picture;
    title.textContent = plainText(entry.title);
    const day = new Date(`${entry.date}T12:00:00`);
    date.textContent = Number.isNaN(day.getTime()) ? ''
      : day.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const photographer = plainText(entry.credit || entry.copyright);
    credit.textContent = photographer ? `${video ? 'Video' : 'Image'} Credit: ${photographer}` : '';
    explanation.textContent = plainText(entry.explanation);
    visual.classList.remove('is-video');
    image.hidden = true;
    if (!picture) {
      image.removeAttribute('src');
      say('View this one at NASA.');
      return;
    }
    say('Loading the picture…');
    image.alt = plainText(entry.alt) || title.textContent;
    image.onload = () => {
      image.hidden = false;
      visual.classList.toggle('is-video', video);
      say(video ? 'This one is a video. Click it to watch at NASA.' : '');
    };
    image.onerror = () => {
      image.hidden = true;
      say('The picture didn’t load. View it at NASA.');
    };
    image.src = picture;
  }

  async function load(next) {
    const mine = ++request;
    try {
      const response = await fetch(endpoint + next, { cache: 'no-store' });
      if (!response.ok) throw new Error(`NASA returned HTTP ${response.status}`);
      const entries = await response.json();
      const entry = Array.isArray(entries) ? entries[0] : null;
      if (!entry || typeof entry.title !== 'string') throw new Error('NASA sent no APOD entry');
      if (mine !== request) return; // a newer click won
      page = next;
      newer.disabled = page === 1;
      if (entry.date === shown) return;
      shown = entry.date;
      show(entry);
    } catch (error) {
      if (mine !== request) return;
      say('NASA’s picture feed isn’t answering right now. Try “View at NASA” below.');
      console.info('APOD feed unavailable:', error.message);
    }
  }

  older.addEventListener('click', () => load(page + 1));
  newer.addEventListener('click', () => { if (page > 1) load(page - 1); });
  // A tab left open overnight picks up the new day's picture.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && page === 1) load(1); });
  load(1);
})();
