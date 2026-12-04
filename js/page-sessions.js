// =====================================================================
// page-sessions.js  -  "Reading Sessions" list and "New Reading"
// =====================================================================

// ---------------------------------------------------------------------
// READING SESSIONS LIST
// ---------------------------------------------------------------------
function pageSessions() {
  var html = pageHeader('Reading Sessions',
    'Each reading is independent: its own customers, rate, estimates, dashboard and reports.',
    '<a class="btn primary" href="#/new">+ New reading</a>');

  html += '<div class="toolbar">';
  html += '<input type="search" placeholder="Search readings" value="' + esc(ui.sessionSearch) + '" aria-label="Search readings" oninput="searchSessions(this.value)">';
  html += selectHtml([['date-desc', 'Newest first'], ['date-asc', 'Oldest first'], ['name', 'Name A to Z'],
    ['customers', 'Most customers'], ['units', 'Highest consumption']], ui.sessionSort, "setUi('sessionSort', this.value)", 'Sort readings');
  html += '</div>';

  if (data.sessions.length === 0) {
    return html + emptyBox('No readings yet', 'Create your first reading to start recording meter readings.',
      '<a class="btn primary" href="#/new">Start a new reading</a>');
  }
  html += '<div id="sessionGrid">' + sessionCardsHtml() + '</div>';
  return html;
}

// typing in the search box only redraws the cards (so the box keeps focus)
function searchSessions(text) {
  ui.sessionSearch = text;
  $('sessionGrid').innerHTML = sessionCardsHtml();
}

function sessionCardsHtml() {
  var search = cleanName(ui.sessionSearch);
  var list = [];
  for (var i = 0; i < data.sessions.length; i++) {
    if (search !== '' && cleanName(data.sessions[i].name).indexOf(search) === -1) { continue; }
    list.push({ sess: data.sessions[i], st: getSessionStats(data.sessions[i]) });
  }
  list.sort(function (a, b) {
    if (ui.sessionSort === 'date-asc') { return a.sess.date < b.sess.date ? -1 : (a.sess.date > b.sess.date ? 1 : 0); }
    if (ui.sessionSort === 'name') { return a.sess.name.localeCompare(b.sess.name); }
    if (ui.sessionSort === 'customers') { return b.st.customers - a.st.customers; }
    if (ui.sessionSort === 'units') { return b.st.totalUnits - a.st.totalUnits; }
    return a.sess.date < b.sess.date ? 1 : (a.sess.date > b.sess.date ? -1 : 0);
  });
  if (list.length === 0) {
    return emptyBox('No matches', 'No reading matches "' + ui.sessionSearch + '".');
  }

  var html = '<div class="session-grid">';
  for (var j = 0; j < list.length; j++) {
    var s = list[j].sess;
    var st = list[j].st;
    var id = s.id;
    html += '<article class="card session-card">';
    html += '<div class="sc-top"><a class="sc-title" href="#/session/' + id + '">' + esc(s.name) + '</a>';
    if (st.estimated > 0) { html += badge(st.estimated + ' estimated', 'est'); }
    html += '</div>';
    html += '<p class="muted small">' + esc(formatDate(s.date)) + ' · ' + st.customers + ' customer' + (st.customers === 1 ? '' : 's') + ' · Rate ₦' + esc(formatNumber(s.rate)) + '</p>';
    if (s.origin === 'copy' && s.sourceName) {
      html += '<p class="muted small">Started from "' + esc(s.sourceName) + '"</p>';
    }
    html += '<div class="sc-stats">';
    html += '<div><span class="muted small">Consumption</span><strong>' + esc(formatNumber(st.totalUnits)) + ' u</strong></div>';
    html += '<div><span class="muted small">Total bills</span><strong>' + esc(formatNaira(st.totalBill)) + '</strong></div>';
    html += '<div><span class="muted small">Read</span><strong>' + st.complete + '/' + st.customers + '</strong></div>';
    html += '</div>';
    html += '<div class="sc-actions">';
    html += '<a class="btn primary sm" href="#/session/' + id + '">Open</a>';
    html += '<a class="btn ghost sm" href="#/session/' + id + '/dashboard">Dashboard</a>';
    html += '<button class="btn ghost sm" onclick="renameSessionClick(\'' + id + '\')">Rename</button>';
    html += '<button class="btn ghost sm" onclick="duplicateSessionClick(\'' + id + '\')">Duplicate</button>';
    html += '<button class="btn danger sm" onclick="deleteSessionClick(\'' + id + '\')">Delete</button>';
    html += '</div></article>';
  }
  return html + '</div>';
}

function renameSessionClick(id) {
  var session = findSession(id);
  var newName = prompt('Rename this reading:', session.name);
  if (newName === null) { return; }
  if (cleanName(newName) === '') { toast('The name cannot be empty.', 'error'); return; }
  renameSession(id, newName);
  renderPage();
}

function duplicateSessionClick(id) {
  var copy = duplicateSession(id);
  toast('Duplicated as "' + copy.name + '".');
  renderPage();
}

function deleteSessionClick(id) {
  var session = findSession(id);
  var message = 'Delete "' + session.name + '" and its ' + session.records.length + ' customer record(s)?\n\n' +
    'Other readings are not affected. A safety copy is kept so you can undo it in Data Management.';
  if (!confirm(message)) { return; }
  saveSnapshot();
  deleteSession(id);
  toast('Reading deleted.');
  if (location.hash.indexOf('#/session/') === 0) {
    goTo('/sessions');
  } else {
    renderPage();
  }
}

// ---------------------------------------------------------------------
// NEW READING
// ---------------------------------------------------------------------
function pageNewReading() {
  var sorted = sortedSessions().reverse();       // newest first
  if (ui.newSource === '' && sorted.length > 0) { ui.newSource = sorted[0].id; }
  if (!findSession(ui.newSource) && sorted.length > 0) { ui.newSource = sorted[0].id; }
  var canCopy = sorted.length > 0;
  if (!canCopy) { ui.newMode = 'blank'; }

  var html = pageHeader('New Reading', 'Every new reading starts at the default rate of ₦' + DEFAULT_RATE + ' per unit and is completely independent.');
  html += '<section class="card pad">';
  html += '<div class="form-grid two">';
  html += '<label class="field"><span>Reading name</span><input type="text" id="newName" value="' + esc(makeNameUnique(defaultReadingName())) + '"></label>';
  html += '<label class="field"><span>Reading date</span><input type="date" id="newDate" value="' + todayString() + '"></label>';
  html += '</div>';

  html += '<div class="choices">';
  html += '<button type="button" class="choice' + (ui.newMode === 'blank' ? ' on' : '') + '" onclick="chooseNewMode(\'blank\')">';
  html += '<strong>A. Start completely over</strong><span>An empty workspace. Type the customer names and previous / current readings yourself.</span></button>';
  html += '<button type="button" class="choice' + (ui.newMode === 'copy' ? ' on' : '') + '" onclick="chooseNewMode(\'copy\')"' + (canCopy ? '' : ' disabled') + '>';
  html += '<strong>B. Start from existing reading</strong><span>' + (canCopy
    ? 'Copy a reading\'s customers. Its current readings become the new previous readings; current stays blank.'
    : 'Available once you have at least one reading.') + '</span></button>';
  html += '</div>';

  if (ui.newMode === 'copy' && canCopy) {
    var source = findSession(ui.newSource);
    var options = [];
    for (var i = 0; i < sorted.length; i++) {
      options.push([sorted[i].id, sorted[i].name + ' - ' + formatDate(sorted[i].date) + ' (' + sorted[i].records.length + ' customers)']);
    }
    var withoutCurrent = 0;
    for (var j = 0; j < source.records.length; j++) {
      if (source.records[j].curr === null) { withoutCurrent++; }
    }
    html += '<label class="field"><span>Copy customers from</span>' + selectHtml(options, ui.newSource, "chooseNewSource(this.value)", 'Source reading') + '</label>';
    html += '<p class="muted">' + source.records.length + ' customer(s) will be copied. Example: previous 1000 and current 1150 becomes previous 1150 and current blank. The original reading is never changed.</p>';
    if (withoutCurrent > 0) {
      html += '<p class="note warn">' + withoutCurrent + ' customer(s) have no current reading in that reading. Their previous reading is kept as it was.</p>';
    }
    html += '<label class="check"><input type="checkbox" id="newCarry"' + (ui.newCarry ? ' checked' : '') + ' onchange="ui.newCarry = this.checked">';
    html += '<span>Also carry each customer\'s balance forward as "previous outstanding"</span></label>';
    html += '<p class="muted small">Off by default, so unpaid balances are never assumed. Estimates are never copied.</p>';
  } else {
    html += '<p class="muted">You will add customers on the next screen. A new customer can start with a previous reading of 0.</p>';
  }

  html += '<div class="form-actions"><button class="btn primary" onclick="createReadingClick()">Create reading</button>';
  html += '<a class="btn ghost" href="#/sessions">Cancel</a></div>';
  html += '</section>';
  return html;
}

function chooseNewMode(mode) {
  rememberNewReadingFields();
  ui.newMode = mode;
  renderPage();
}

function chooseNewSource(id) {
  rememberNewReadingFields();
  ui.newSource = id;
  renderPage();
}

// keep what was typed in the name/date boxes when the page redraws
var typedNewName = '';
var typedNewDate = '';
function rememberNewReadingFields() {
  if ($('newName')) { typedNewName = $('newName').value; }
  if ($('newDate')) { typedNewDate = $('newDate').value; }
  afterRenderTasks.push(function () {
    if (typedNewName !== '' && $('newName')) { $('newName').value = typedNewName; }
    if (typedNewDate !== '' && $('newDate')) { $('newDate').value = typedNewDate; }
  });
}

function createReadingClick() {
  var name = $('newName').value;
  if (cleanName(name) === '') {
    toast('Please give the reading a name.', 'error');
    return;
  }
  var date = $('newDate').value || todayString();
  var session = createSession(name, date, ui.newMode, ui.newSource, ui.newCarry);
  if (!session) {
    toast('Could not create the reading.', 'error');
    return;
  }
  typedNewName = '';
  typedNewDate = '';
  toast('Reading created at ₦' + DEFAULT_RATE + ' per unit.');
  goTo('/session/' + session.id);
}
