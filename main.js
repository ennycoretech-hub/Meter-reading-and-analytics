// =====================================================================
// main.js  -  starts the app and shows the right page for the address
//   #/dashboard  #/sessions  #/new  #/session/ID  #/session/ID/dashboard
//   #/customers  #/customers/CID  #/compare  #/reports  #/data  #/settings
// =====================================================================

// ---------------------------------------------------------------------
// WHICH PAGE?
// ---------------------------------------------------------------------
function parseRoute() {
  var text = location.hash.replace(/^#\/?/, '');
  var parts = text.split('/');
  var first = parts[0] || 'dashboard';
  var route = { name: first, id: parts[1] || '', sub: parts[2] || '', menu: first };

  if (first === 'session') {
    route.menu = 'sessions';
    route.name = (route.sub === 'dashboard') ? 'sessionDashboard' : 'session';
  }
  return route;
}

function buildPage(route) {
  if (route.name === 'dashboard') { return pageGeneralDashboard(); }
  if (route.name === 'sessions') { return pageSessions(); }
  if (route.name === 'new') { return pageNewReading(); }
  if (route.name === 'session') { return pageWorkspace(route.id); }
  if (route.name === 'sessionDashboard') { return pageSessionDashboard(route.id); }
  if (route.name === 'customers') { return pageCustomers(route.id); }
  if (route.name === 'compare') { return pageCompare(route.id); }
  if (route.name === 'reports') { return pageReports(); }
  if (route.name === 'data') { return pageData(); }
  if (route.name === 'settings') { return pageSettings(); }
  route.menu = 'dashboard';
  return pageGeneralDashboard();
}

// draws the current page
function renderPage() {
  var route = parseRoute();
  pageCharts = [];
  afterRenderTasks = [];
  var html = '';
  try {
    html = buildPage(route);
  } catch (error) {
    console.error(error);
    html = emptyBox('Something went wrong', 'This screen could not be shown. Your data is safe. Try the dashboard.',
      '<a class="btn primary" href="#/dashboard">Dashboard</a>');
  }
  $('page').innerHTML = html;
  highlightMenu(route.menu);
  paintAllCharts();

  // run the "after the page is on screen" jobs
  var tasks = afterRenderTasks;
  afterRenderTasks = [];
  for (var i = 0; i < tasks.length; i++) { tasks[i](); }
  document.title = 'MRB99 - Making meter reading easier';
}

function highlightMenu(menuName) {
  var links = document.querySelectorAll('[data-menu]');
  for (var i = 0; i < links.length; i++) {
    if (links[i].getAttribute('data-menu') === menuName) {
      links[i].classList.add('on');
    } else {
      links[i].classList.remove('on');
    }
  }
}

// the "More" button on phones
function openMoreMenu2() {
  var body = '<div class="menu-list">';
  body += '<a class="menu-item" href="#/compare" onclick="closeModal()">Reading Comparison</a>';
  body += '<a class="menu-item" href="#/reports" onclick="closeModal()">Reports</a>';
  body += '<a class="menu-item" href="#/data" onclick="closeModal()">Data Management</a>';
  body += '<a class="menu-item" href="#/settings" onclick="closeModal()">Settings</a>';
  body += '<button class="menu-item" onclick="startTour()">? Take the tour</button></div>';
  openModal('More', body, '');
}

// ---------------------------------------------------------------------
// THE LOADING SCREEN (see index.html). It stays until everything is ready.
// ---------------------------------------------------------------------
var loaderStartedAt = Date.now();

function setLoaderText(text) {
  if ($('loaderText')) { $('loaderText').textContent = text; }
}

function setLoaderPercent(percent) {
  if (!$('loaderFill')) { return; }
  $('loaderBar').className = 'l-bar';          // stop the "waiting" animation, show real progress
  $('loaderFill').style.width = Math.max(8, Math.min(100, percent)) + '%';
}

function hideLoader(afterHidden) {
  var loader = $('loader');
  if (!loader) { if (afterHidden) { afterHidden(); } return; }
  setLoaderPercent(100);
  // show it for at least 0.8 seconds so it never just flashes
  var wait = Math.max(0, 800 - (Date.now() - loaderStartedAt));
  setTimeout(function () {
    loader.className = 'done';
    setTimeout(function () {
      if (loader.parentNode) { loader.parentNode.removeChild(loader); }
      if (afterHidden) { afterHidden(); }          // for example: start the guided tour
    }, 450);
  }, wait);
}

// calls "done" one time only, even if two things try to call it
function makeOnce(done) {
  var used = false;
  return function () {
    if (used) { return; }
    used = true;
    done();
  };
}

// wait for the Comfortaa font (but never more than 3 seconds)
function waitForFonts(done) {
  var finish = makeOnce(done);
  setTimeout(finish, 3000);
  if (!document.fonts || !document.fonts.load) { finish(); return; }
  Promise.all([
    document.fonts.load('400 14px Comfortaa'),
    document.fonts.load('600 14px Comfortaa'),
    document.fonts.load('700 14px Comfortaa')
  ]).then(finish, finish);
}

// ---------------------------------------------------------------------
// SAVE THE APP ON THE DEVICE (first visit only) and wait until it is saved
// ---------------------------------------------------------------------
function waitForOfflineCache(done) {
  var finish = makeOnce(done);
  var canCache = ('serviceWorker' in navigator) && (location.protocol === 'http:' || location.protocol === 'https:');
  if (!canCache) { finish(); return; }
  setTimeout(finish, 9000);                       // never wait more than 9 seconds

  // messages from sw.js while it saves the files
  navigator.serviceWorker.addEventListener('message', function (event) {
    var message = event.data || {};
    if (message.type === 'cache-progress') {
      setLoaderText('Saving MRB99 on this device so it works offline…');
      setLoaderPercent(Math.round(message.done / message.total * 100));
    }
    if (message.type === 'cache-done') { finish(); }
  });

  navigator.serviceWorker.getRegistrations().then(function (list) {
    // only MRB99's own worker is allowed here; remove any other one
    for (var i = 0; i < list.length; i++) {
      var worker = list[i].active || list[i].waiting || list[i].installing;
      if (worker && worker.scriptURL.indexOf('/sw.js') === -1) { list[i].unregister(); }
    }
    return navigator.serviceWorker.register('sw.js');
  }).then(function (registration) {
    var installing = registration.installing;
    if (!installing) { finish(); return; }        // already saved on an earlier visit
    installing.addEventListener('statechange', function () {
      if (installing.state === 'activated') { finish(); }
    });
  }).catch(finish);
}

// ---------------------------------------------------------------------
// START
// ---------------------------------------------------------------------
window.onload = function () {
  loadData();
  applyAppearance();
  loadBrandLogo();
  renderPage();                                   // the page is built behind the loading screen

  var waitingFor = 2;                             // 1. the font   2. saving the app
  function oneThingReady() {
    waitingFor--;
    if (waitingFor > 0) { return; }
    paintAllCharts();                             // redraw charts now that the font is ready
    hideLoader(startTourIfFirstVisit);            // the tour starts only AFTER the loading screen is gone
    if (data.meta.legacyCount && !sessionStorage.getItem('mrb99_notice')) {
      sessionStorage.setItem('mrb99_notice', '1');
      setTimeout(function () {
        toast('Your ' + data.meta.legacyCount + ' earlier record(s) were kept in the reading "Imported records".');
      }, 1000);
    }
  }
  waitForFonts(oneThingReady);
  waitForOfflineCache(oneThingReady);
};

window.onhashchange = function () {
  closeModal();
  renderPage();
  window.scrollTo(0, 0);
};

// redraw charts when the screen size changes
var resizeTimer = null;
window.onresize = function () {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(paintAllCharts, 150);
};
