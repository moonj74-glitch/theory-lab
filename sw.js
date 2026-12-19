/* Theory Lab service worker: caches the app so it works offline after the first visit. */
var SCOPE = self.registration.scope;
var CACHE = 'theory-lab-1.2.0-eb70214df3ed:' + SCOPE;
var FILES = [
  './', './index.html', './css/styles.css', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './js/theory.js', './js/challenges.js', './js/progress.js', './js/storage.js', './js/audio.js', './js/art.js', './js/widgets.js',
  './js/lab-rhythm.js', './js/lab-chord.js', './js/lab-ear.js', './js/lab-melody.js', './js/lab-sandbox.js', './js/app.js', './js/pwa.js'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) {
      return k !== CACHE && k.startsWith('theory-lab-') && k.endsWith(':' + SCOPE);
    }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(SCOPE)) return;
  e.respondWith(caches.open(CACHE).then(async function (cache) {
    var hit = await cache.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    var response = await fetch(e.request);
    if (response.ok) await cache.put(e.request, response.clone()).catch(function () {});
    return response;
  }));
});
