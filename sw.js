// =====================================================================
// sw.js  -  saves the whole app on the device the FIRST time it is opened,
// so every later visit is fast and works without internet.
// It saves: all the app files, the logo, and the Comfortaa font from Google.
// While saving, it tells the loading screen how far it has got.
// =====================================================================

var CACHE_NAME = 'mrb99-v6';
var FONT_CSS = 'https://fonts.googleapis.com/css2?family=Comfortaa:wght@400;500;600;700&display=swap';
var LOCAL_FILES = ['./', 'index.html', 'docs.html', 'style.css', 'logo.png', 'cover.jpg',
  'Inter-Regular.woff', 'Inter-SemiBold.woff', 'Inter-Bold.woff',
  'brand.js', 'helpers.js', 'storage.js', 'calc.js', 'charts.js', 'chartspecs.js', 'png.js', 'reportpng.js',
  'pages-common.js', 'page-sessions.js', 'page-workspace.js', 'page-dashboard.js', 'page-customers.js',
  'page-reports.js', 'page-data.js', 'appearance.js', 'tour.js', 'main.js'];

// ---------- tell the open pages how far we are ----------
function tellPages(message) {
  self.clients.matchAll({ includeUncontrolled: true, type: 'window' }).then(function (pages) {
    for (var i = 0; i < pages.length; i++) { pages[i].postMessage(message); }
  });
}

// ---------- first visit: save everything ----------
self.addEventListener('install', function (event) {
  self.skipWaiting();
  event.waitUntil(saveEverything());
});

function saveEverything() {
  var done = 0;
  var total = LOCAL_FILES.length + 1;           // +1 for the Comfortaa font
  return caches.open(CACHE_NAME).then(function (cache) {
    var chain = Promise.resolve();
    LOCAL_FILES.forEach(function (file) {
      chain = chain.then(function () {
        return cache.add(file).catch(function () { /* one missing file must not stop the rest */ }).then(function () {
          done++;
          tellPages({ type: 'cache-progress', done: done, total: total });
        });
      });
    });
    chain = chain.then(function () { return saveGoogleFont(cache); }).then(function () {
      done++;
      tellPages({ type: 'cache-progress', done: done, total: total });
    });
    return chain;
  }).then(function () {
    tellPages({ type: 'cache-done' });
  }).catch(function () {
    tellPages({ type: 'cache-done' });          // never leave the loading screen waiting
  });
}

// the font CSS from Google, and the font files that CSS points to
function saveGoogleFont(cache) {
  return fetch(FONT_CSS).then(function (response) {
    if (!response.ok) { return; }
    var copy = response.clone();
    return cache.put(FONT_CSS, copy).then(function () { return response.text(); }).then(function (css) {
      var urls = css.match(/https?:\/\/[^)\s]+/g) || [];
      var chain = Promise.resolve();
      urls.forEach(function (url) {
        chain = chain.then(function () {
          return fetch(url).then(function (file) { if (file.ok) { return cache.put(url, file); } });
        });
      });
      return chain;
    });
  }).catch(function () { /* offline during the first visit: the font is saved on a later visit */ });
}

// ---------- remove old saved copies ----------
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.filter(function (n) { return n !== CACHE_NAME; }).map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// ---------- every later request ----------
self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') { return; }
  var url = new URL(request.url);

  // the Google font: use the saved copy first
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.match(request, { ignoreVary: true }).then(function (saved) {
        return saved || fetch(request).then(function (response) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
          return response;
        });
      })
    );
    return;
  }

  if (url.origin !== location.origin) { return; }

  // our own files: try the internet first (so updates arrive), use the saved copy when offline
  event.respondWith(
    fetch(request).then(function (response) {
      if (!response.ok) {
        // the server answered with an error: use the saved copy if we have one
        return caches.match(request, { ignoreVary: true, ignoreSearch: true }).then(function (saved) { return saved || response; });
      }
      var copy = response.clone();
      caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
      return response;
    }).catch(function () {
      return caches.match(request, { ignoreVary: true, ignoreSearch: true });
    })
  );
});
