// Keeps the app opening on the course with no signal. The network is tried first so updates show
// up right away; the saved copy is the fallback.
const CACHE = 'round-reel-shell-v44';
const SHELL = ['./', 'index.html', 'css/styles.css', 'js/app.js', 'js/engine.js', 'js/graphics.js', 'js/store.js', 'js/capture.js', 'js/export.js', 'js/music.js', 'js/courses.js', 'js/settings.js', 'js/captions.js', 'js/tracer.js', 'js/trace-edit.js', 'js/account.js', 'js/config.js', 'assets/hole.jpg',
  'vendor/mediabunny.min.mjs', 'vendor/mediabunny-aac-encoder.min.mjs', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // lookups to other sites, such as the course database, go straight to the network; only fonts are kept
  if (new URL(req.url).origin !== location.origin && !req.url.includes('fonts.g')) return;
  if (req.url.includes('/vendor/speech/')) return; // the speech model is large and keeps its own copy, so it is not stored twice
  e.respondWith(
    // same-site files skip the browser's own short-term cache, so every file comes from the same release
    fetch(new URL(req.url).origin === location.origin ? new Request(req.url, { cache: 'no-cache' }) : req).then((res) => {
      if (res.ok && (new URL(req.url).origin === location.origin || req.url.includes('fonts.g'))) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')))
  );
});
