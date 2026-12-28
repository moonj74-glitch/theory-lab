/* Theory Lab service worker: caches the app so it works offline after the first visit. */
var SCOPE = self.registration.scope;
var CACHE = 'theory-lab-1.2.9-d024b158fbc4:' + 'checked:' + SCOPE;
var INTEGRITY = ["sha256-Vyuqh3aAzVqq3+/sdLntm1oK26dwcvEKefX6joj0g/0=","sha256-Vyuqh3aAzVqq3+/sdLntm1oK26dwcvEKefX6joj0g/0=","sha256-6HDuRr6/ujznfMwHtOwzIypq+i0KhZF0lHGr8vYmOAg=","sha256-nTT/pnAxpphGnO02FfMHgSIHzJsuxodRBva3oDX9tx0=","sha256-rfJbFXEUhFVaCo/AF0Eivf8jnfJoAFRe5obu+xm4xQ4=","sha256-skyBJvA5qPaumtUq7XityC5/f7/1IMQo86h0SZsddbA=","sha256-qqv7mfAEG6fZyKmOTtxxiqx+jzW7xJf/KUHgWGuOrkI=","sha256-eQZBIPpN8p2PIF8AKrnOxF95QLc/UQzFVfEXJV811RI=","sha256-oRQV2NT7iFWCAp+7VWvYUpsmUQJZEl+MDzZSGIVHwt8=","sha256-mwyA/LL9P8leDpU4ZVU68YQlX83/hzhhL1grL24tK6c=","sha256-CJ6onLPZhK400ZAvXUSwrQlwhFX+SjuCjUKlcXxJ7DA=","sha256-Jf0TSuY24hQO6RMSPPmW14e4Glhc3HzhjyCayKAdkDs=","sha256-tVO7hu1by+ppJ87Luv0fT+p8XBehg2CIc99jRq0BvzE=","sha256-ZCf8GrOCqDsasluC23bj15iKTLnLaKMeQ9Y5mdj13uk=","sha256-iepPgArXmGN/SLyM0QabUKjeFVdt3Xwer+3KJ8oqwqY=","sha256-CJ6Vcug83csDp4BX5cO/bBMADQ9CTILD19rCBcQb7Ik=","sha256-HFQzyN+KC0E9RVZ0mgZmWfvwWt4dKcjt0H0M2Ve4CGo=","sha256-asGQh5q70gZo4dHtXSTG/iYjqHC5yajQKrlSrMaaWAw=","sha256-obnLWCuOMcoWn1DdeqTFwt2XwbDH7KKgDeAGdTErmik=","sha256-PZRSyswWabMncGTyHJF7RU7nB6fl6mSH7pMa66jjS1o=","sha256-+C+WMexz7XbJUBDT/FUDwqNmK3Lj7Lu3w/U/JRKCQPM=","sha256-n/EpTFBl9EZGe6XHy/2XFcL2jYU/JKm9DPruRWR/82k="];
var FILES = [
  './', './index.html', './css/styles.css', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './js/theory.js', './js/challenges.js', './js/progress.js', './js/storage.js', './js/audio.js', './js/art.js', './js/widgets.js',
  './js/lab-rhythm.js', './js/lab-chord.js', './js/lab-ear.js', './js/lab-melody.js', './js/lab-sandbox.js', './js/app.js', './js/pwa.js'
];
self.addEventListener('install', function (e) {
  // Install one complete build. Never take control from a document using the old one.
  e.waitUntil(caches.open(CACHE).then(function (c) {
    if (INTEGRITY.length !== FILES.length) throw Error('Incomplete build');
    return c.addAll(FILES.map(function (f, i) {
      return new Request(f, { cache: 'reload', integrity: INTEGRITY[i] });
    }));
  }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) {
      return k !== CACHE && k.startsWith('theory-lab-') && k.endsWith(':' + SCOPE);
    }).map(function (k) { return caches.delete(k); }));
  }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(SCOPE)) return;
  e.respondWith(caches.open(CACHE).then(async function (cache) {
    var hit = await cache.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    // An evicted component must not silently come from a different deployment.
    var index = FILES.indexOf('./' + e.request.url.slice(SCOPE.length).split('?')[0]);
    if (index >= 0) return fetch(new Request(e.request, { integrity: INTEGRITY[index] }));
    try {
      var response = await fetch(e.request);
      if (response.ok) await cache.put(e.request, response.clone()).catch(function () {});
      return response;
    } catch (err) {
      // Offline and not cached: a page request falls back to the cached game page.
      if (e.request.mode === 'navigate') {
        var page = await cache.match('./index.html');
        if (page) return page;
      }
      throw err;
    }
  }));
});
