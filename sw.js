// Keeps the app opening on the course with no signal. The network is tried first so updates show
// up right away; the saved copy is used when there is no signal, or a signal too weak to answer in three seconds.
const CACHE = 'round-reel-shell-v148';
const SHELL = ['./', 'index.html', 'css/styles.css', 'js/app.js', 'js/titles.js', 'js/engine.js', 'js/graphics.js', 'js/store.js', 'js/capture.js', 'js/export.js', 'js/music.js', 'js/courses.js', 'js/settings.js', 'js/captions.js', 'js/tracer.js', 'js/steady.js', 'js/trace-edit.js', 'js/account.js', 'js/config.js', 'js/group.js', 'vendor/qr/qrcode.mjs', 'vendor/qr/jsQR.js', 'assets/help/group.jpg', 'crew/', 'crew/index.html', 'crew/crew.css', 'crew/js/app.js', 'crew/js/scoring.js', 'crew/js/formats.js', 'crew/js/log.js', 'crew/js/store.js', 'assets/par3.jpg', 'assets/help/channel.jpg', 'assets/help/export.jpg', 'assets/help/film.jpg', 'assets/help/look-hole-card.jpg', 'assets/help/look.jpg', 'assets/help/new.jpg', 'assets/help/players.jpg', 'assets/help/recap.jpg', 'assets/help/saved.jpg', 'assets/help/scores.jpg', 'assets/help/settings.jpg', 'assets/help/studio.jpg', 'assets/help/switches.jpg', 'assets/help/thumbnail.jpg', 'assets/help/tracer.jpg',
  'vendor/mediabunny.min.mjs', 'vendor/mediabunny-aac-encoder.min.mjs', 'audio/sunny-afternoon-groove.m4a', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
let weakUntil = 0; // the signal was too weak to wait for, until this time
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // lookups to other sites, such as the course database, go straight to the network; only fonts and the caption engine are kept
  if (new URL(req.url).origin !== location.origin && !req.url.includes('fonts.g') && !req.url.includes('cdn.jsdelivr.net/')) return; // the caption engine is kept too, so captions can be written with no signal once it has been used
  if (/\/assets\/(tour|welcome)\.mp4/.test(req.url)) return; // the Help Center videos play straight from the network, in pieces, and are not stored
  if (req.url.includes('/vendor/speech/')) return; // the speech model is large and keeps its own copy, so it is not stored twice
  const own = new URL(req.url).origin === location.origin; let answered = false;
  // same-site files skip the browser's own short-term cache, so every file comes from the same release
  const fresh = fetch(own ? new Request(req.url, { cache: 'no-cache' }) : req).then((res) => {
    answered = true;
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  });
  const saved = () => caches.match(req, { ignoreSearch: true });
  // On a weak signal the network can hang for a long time. After three seconds the saved copy is used, and the
  // fresh one still lands in the store for next time.
  // Once one file has had to wait, the rest of the page comes straight from the store for the next minute.
  const slow = new Promise((done) => setTimeout(done, Date.now() < weakUntil ? 0 : 3000)).then(() => { if (!answered) weakUntil = Date.now() + 60000; return saved(); });
  e.respondWith(Promise.race([fresh.catch(() => null), slow]).then((res) => res || saved().then((hit) => hit || fresh.catch(() => caches.match('index.html')))));
  e.waitUntil(fresh.catch(() => {}));
});
