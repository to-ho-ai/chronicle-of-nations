/* Chronicle of Nations — offline support.
   Keeps the game's files so it starts without a connection. Each file is served from the cache at once and
   refreshed in the background, so an update arrives on the next start. Bump VERSION to drop old caches. */
var VERSION = 'con-69496f9e6e';
var FILES = ['./', './index.html', './manifest.webmanifest', './js/rules.js', './js/mod-loader.js', './mods/mod.js', './js/earth.js', './js/engine.js', './js/ai.js', './js/render.js',
  './js/advisor.js', './js/audio.js', './js/wonders.js', './js/legacy.js', './js/ui.js', './art/amplio2.json', './art/amplio2.png',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/favicon-64.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return Promise.all(FILES.map(function (f) { return c.add(f).catch(function () { }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(r, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(r).then(function (res) { if (res && res.ok) c.put(r, res.clone()); return res; }).catch(function () { return hit; });
      return hit || net;
    });
  }));
});
