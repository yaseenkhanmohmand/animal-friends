// Offline support, one version at a time.
// - The app itself (html, js, css, json) is stored as one set when this worker
//   installs and is always served from that set, so a phone never mixes old and
//   new code and a slow or hung network never delays the start. Updates arrive
//   as a new worker version (bump CACHE on every deploy), which stores the new
//   set in full before it takes over.
// - Voice clips and animal pictures: from the cache first. Every launch the page
//   asks the worker to fetch any clip still missing, a few at a time, kept alive
//   until done, so offline voice completes even if an earlier run was cut short.
// - Only this app's own caches (named animal-friends-...) are ever deleted.
// tests/platform.test.js runs this file against fake caches and networks.
const PREFIX = 'animal-friends-';
const CACHE = `${PREFIX}v8`;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'assets/audio/phrases.json', 'assets/animals/index.json',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/animals.js', 'js/logic.js', 'js/audio.js', 'js/picture.js',
  'js/drag.js', 'js/ui.js', 'js/reward.js', 'js/storage.js', 'js/art.js', 'js/shapes.js',
  'js/games/find.js', 'js/games/pairs.js', 'js/games/shadow.js',
  'js/games/puzzle.js', 'js/games/bubbles.js', 'js/games/album.js',
  'js/games/tickle.js', 'js/games/hatch.js', 'js/games/tracks.js',
  'js/games/peekaboo.js', 'js/games/feed.js', 'js/games/colour.js',
];
const CLIP_BATCH = 8;
const PHRASES = 'assets/audio/phrases.json';

const fresh = (url) => new Request(url, { cache: 'reload' });
const put = (cache, req, res) => cache.put(req, res).catch(() => { /* full: keep going */ });
const clipUrl = (key) => `assets/audio/voice/${key}.mp3`;
const isMedia = (url) => /\/assets\/(animals\/[^/]+\.png|audio\/voice\/[^/]+\.mp3)$/.test(url.pathname);

async function phrasesIn(cache) {
  try { const r = await cache.match(PHRASES); return r ? await r.json() : null; } catch { return null; }
}

/**
 * Carries clips over from an earlier version, but only those whose words did
 * not change (a re-recorded line comes fresh), so a new version is offline-ready
 * at once without downloading every clip again.
 */
async function carryClipsOver(cache) {
  const now = await phrasesIn(cache);
  if (!now) return;
  for (const name of await caches.keys()) {
    if (name === CACHE || !name.startsWith(PREFIX)) continue;
    const old = await caches.open(name);
    const before = (await phrasesIn(old)) || {};
    for (const key of Object.keys(now)) {
      if (before[key] !== now[key]) continue;
      if (await cache.match(clipUrl(key))) continue;
      const hit = await old.match(clipUrl(key));
      if (hit) await put(cache, clipUrl(key), hit);
    }
  }
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // All or nothing: if any file fails, this version does not install and the old one keeps working.
    await cache.addAll(FILES.map(fresh));
    try { await carryClipsOver(cache); } catch { /* clips come later */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

/** Fetches every clip in the manifest that is not cached yet, a few at a time; failures are skipped. */
let topping = null;
function precacheClips() {
  if (topping) return topping;
  topping = (async () => {
    const cache = await caches.open(CACHE);
    const keys = Object.keys((await phrasesIn(cache)) || {});
    const missing = [];
    for (const key of keys) if (!(await cache.match(clipUrl(key)))) missing.push(key);
    for (let i = 0; i < missing.length; i += CLIP_BATCH) {
      await Promise.all(missing.slice(i, i + CLIP_BATCH).map(async (key) => {
        try {
          const r = await fetch(fresh(clipUrl(key)));
          if (r.ok) await put(cache, clipUrl(key), r);
        } catch { /* offline: next launch */ }
      }));
    }
  })().finally(() => { topping = null; });
  return topping;
}

// The page asks for this at every launch.
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'topup') e.waitUntil(precacheClips());
});

async function respond(req, url) {
  const cache = await caches.open(CACHE);
  if (req.mode === 'navigate') {
    const page = await cache.match('index.html');
    if (page) return page;
  }
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok && isMedia(url)) await put(cache, req, res.clone());
    // A picture or clip that does not exist is normal: answer 404 quietly.
    return res;
  } catch {
    // Offline and not cached: "not now" (503), which is not "there is no clip".
    return new Response(null, { status: 503 });
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(respond(req, url));
});
