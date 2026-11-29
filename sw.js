// Offline support: keeps a copy of the app files so MRB99 opens without internet.
// It tries the internet first and uses the saved copy only when offline.
var CACHE_NAME = 'mrb99-v3';
var FILES = ['./', 'index.html', 'docs.html', 'css/style.css',
  'fonts/Inter-Regular.woff', 'fonts/Inter-SemiBold.woff', 'fonts/Inter-Bold.woff',
  'js/helpers.js', 'js/storage.js', 'js/calc.js', 'js/charts.js', 'js/chartspecs.js', 'js/png.js', 'js/reportpng.js',
  'js/pages-common.js', 'js/page-sessions.js', 'js/page-workspace.js', 'js/page-dashboard.js',
  'js/page-customers.js', 'js/page-reports.js', 'js/page-data.js', 'js/main.js'];

self.addEventListener('install', function (event) {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then(function (cache) { return cache.addAll(FILES); }).catch(function () {}));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.filter(function (n) { return n !== CACHE_NAME; }).map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) { return; }
  event.respondWith(
    fetch(event.request).then(function (response) {
      var copy = response.clone();
      caches.open(CACHE_NAME).then(function (cache) { cache.put(event.request, copy); });
      return response;
    }).catch(function () { return caches.match(event.request); })
  );
});
