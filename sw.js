// Offline support: keeps a copy of the app files so MRB99 opens without internet.
// It tries the internet first and uses the saved copy only when offline.
var CACHE_NAME = 'mrb99-v5';
var FILES = ['./', 'index.html', 'docs.html', 'style.css',
  'Inter-Regular.woff', 'Inter-SemiBold.woff', 'Inter-Bold.woff',
  'helpers.js', 'storage.js', 'calc.js', 'charts.js', 'chartspecs.js', 'png.js', 'reportpng.js',
  'pages-common.js', 'page-sessions.js', 'page-workspace.js', 'page-dashboard.js',
  'page-customers.js', 'page-reports.js', 'page-data.js', 'tour.js', 'main.js'];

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
