// =====================================================================
// main.js  -  starts the app and shows the right page for the address
//   #/dashboard  #/sessions  #/new  #/session/ID  #/session/ID/dashboard
//   #/customers  #/customers/CID  #/compare  #/reports  #/data  #/settings
// =====================================================================

// which menu item to highlight for each page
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

// builds the page HTML for the current address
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
  document.title = 'MRB99 - Meter Reading & Billing';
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

// Only this app's own offline worker is allowed. Any other one found here is removed.
function setupOfflineSupport() {
  if (!('serviceWorker' in navigator)) { return; }
  if (location.protocol !== 'http:' && location.protocol !== 'https:') { return; }
  navigator.serviceWorker.getRegistrations().then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var worker = list[i].active || list[i].waiting || list[i].installing;
      if (worker && worker.scriptURL.indexOf('/sw.js') === -1) {
        list[i].unregister();
      }
    }
    return navigator.serviceWorker.register('sw.js');
  }).catch(function () { /* offline support is optional */ });
}

// ---------- start ----------
window.onload = function () {
  loadData();
  renderPage();
  if (data.meta.legacyCount && !sessionStorage.getItem('mrb99_notice')) {
    sessionStorage.setItem('mrb99_notice', '1');
    toast('Your ' + data.meta.legacyCount + ' earlier record(s) were kept in the reading "Imported records".');
  }
  // charts and PNGs use the Inter font, so redraw once it has loaded
  if (document.fonts && document.fonts.load) {
    document.fonts.load('400 14px Inter');
    document.fonts.load('600 14px Inter');
    document.fonts.load('700 14px Inter').then(paintAllCharts);
  }
  setupOfflineSupport();
  startTourIfFirstVisit();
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
