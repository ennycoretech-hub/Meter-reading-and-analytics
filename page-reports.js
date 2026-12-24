// =====================================================================
// page-reports.js  -  Reports: choose options, see a preview, download PNG
// =====================================================================

var reportPreset = null;        // set by other pages to open Reports pre-filled
var reportOptions = null;       // all the choices for the report
var previewTimer = null;
var previewCounter = 0;

var REPORT_KINDS = [
  ['reading', 'Individual reading report'], ['customer', 'Individual customer report'],
  ['general', 'General dashboard report'], ['comparison', 'Comparison report'], ['analysis', 'Consumption analysis report']
];

function makeDefaultReportOptions() {
  var sorted = sortedSessions();
  var last = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  var customers = getCustomerList();
  var recentIds = [];
  for (var i = Math.max(0, sorted.length - 3); i < sorted.length; i++) { recentIds.push(sorted[i].id); }
  return {
    kind: 'reading', title: '', theme: 'light', primary: data.settings.reportColor || BRAND_BLUE, bg: '#ffffff',
    chartType: 'bar', metric: 'units', sessionId: last ? last.id : '', sessionIds: recentIds,
    cid: customers.length > 0 ? customers[0].cid : '', cids: null, from: '', to: '', stats: null,
    showNames: true, showBilling: true, showRate: true, showLogo: true
  };
}

function pageReports() {
  var html = pageHeader('Reports', 'Create professional PNG reports from your real data. Reports are drawn directly, not screenshots.');
  if (data.sessions.length === 0) {
    return html + emptyBox('Nothing to report yet', 'Create a reading with some customers first.', '<a class="btn primary" href="#/new">New reading</a>');
  }
  if (reportOptions === null) { reportOptions = makeDefaultReportOptions(); }
  if (reportPreset !== null) {
    reportOptions.cids = null;
    reportOptions.stats = null;
    reportOptions.title = '';
    for (var key in reportPreset) { reportOptions[key] = reportPreset[key]; }
    reportPreset = null;
  }
  html += '<div class="report-layout"><div class="card pad report-form">' + reportFormHtml() + '</div>';
  html += '<div class="card pad report-preview"><div class="card-head flat"><h3>Preview</h3><div class="head-actions">';
  html += '<button class="btn ghost" onclick="exportReport(\'share\')">Share</button>';
  html += '<button class="btn primary" onclick="exportReport(\'download\')">Download PNG</button></div></div>';
  html += '<p class="muted small" id="previewInfo"></p><div class="preview-wrap" id="reportPreviewBox"></div></div></div>';
  afterRenderTasks.push(refreshReportPreview);
  return html;
}

function reportFormHtml() {
  var o = reportOptions;
  var sorted = sortedSessions();
  var html = '<h3 class="card-title">Report</h3>';
  html += '<label class="field"><span>Report type</span>' + selectHtml(REPORT_KINDS, o.kind, "changeReportKind(this.value)", 'Report type') + '</label>';
  html += '<label class="field"><span>Report title</span><input type="text" value="' + esc(o.title) + '" placeholder="Automatic title" oninput="setReportOption(\'title\', this.value, false)"></label>';

  // ----- what to include -----
  if (o.kind === 'reading' || o.kind === 'analysis') {
    if (!findSession(o.sessionId)) { o.sessionId = sorted[sorted.length - 1].id; }
    var sessionOptions = [];
    for (var i = sorted.length - 1; i >= 0; i--) { sessionOptions.push([sorted[i].id, sorted[i].name + ' (' + formatDate(sorted[i].date) + ')']); }
    html += '<label class="field"><span>Reading</span>' + selectHtml(sessionOptions, o.sessionId, "setReportOption('sessionId', this.value, true, true)", 'Reading') + '</label>';
  }
  if (o.kind === 'customer') {
    var customers = getCustomerList();
    var customerOptions = [];
    var found = false;
    for (var c = 0; c < customers.length; c++) {
      customerOptions.push([customers[c].cid, customers[c].name + ' (' + customers[c].readings + ' reading' + (customers[c].readings === 1 ? '' : 's') + ')']);
      if (customers[c].cid === o.cid) { found = true; }
    }
    if (!found && customers.length > 0) { o.cid = customers[0].cid; }
    html += '<label class="field"><span>Customer</span>' + selectHtml(customerOptions, o.cid, "setReportOption('cid', this.value, true)", 'Customer') + '</label>';
  }
  if (o.kind === 'comparison') {
    html += '<div class="field"><span>Readings to compare (2 or more)</span><div class="check-list">';
    for (var s = 0; s < sorted.length; s++) {
      var checked = o.sessionIds.indexOf(sorted[s].id) !== -1 ? ' checked' : '';
      html += '<label class="check"><input type="checkbox"' + checked + ' onchange="toggleReportSession(\'' + sorted[s].id + '\', this.checked)"><span>' + esc(sorted[s].name) + '</span></label>';
    }
    html += '</div></div>';
  }
  if (o.kind === 'customer' || o.kind === 'general') {
    html += '<div class="field"><span>Date range (optional)</span><div class="daterange">';
    html += '<input type="date" value="' + esc(o.from) + '" onchange="setReportOption(\'from\', this.value, false)" aria-label="From date">';
    html += '<input type="date" value="' + esc(o.to) + '" onchange="setReportOption(\'to\', this.value, false)" aria-label="To date"></div></div>';
  }
  if (o.kind === 'reading' || o.kind === 'comparison') {
    var label = o.cids ? o.cids.length + ' selected - change…' : 'All customers - choose…';
    html += '<div class="field"><span>Customers</span><button class="btn ghost" onclick="pickReportCustomers()">' + esc(label) + '</button></div>';
  }

  // ----- appearance -----
  html += '<h3 class="card-title mt">Appearance</h3><div class="form-grid two">';
  html += '<label class="field"><span>Theme</span>' + selectHtml([['light', 'Light'], ['dark', 'Dark'], ['custom', 'Custom background']], o.theme, "setReportOption('theme', this.value, true)", 'Theme') + '</label>';
  html += '<label class="field"><span>Primary colour</span><input type="color" value="' + esc(o.primary) + '" oninput="setReportOption(\'primary\', this.value, false)"></label>';
  if (o.theme === 'custom') {
    html += '<label class="field"><span>Background colour</span><input type="color" value="' + esc(o.bg) + '" oninput="setReportOption(\'bg\', this.value, false)"></label>';
  }
  var chartOptions = [['bar', 'Bar'], ['line', 'Line']];
  if (o.kind === 'reading' || o.kind === 'analysis') { chartOptions.push(['doughnut', 'Doughnut']); }
  html += '<label class="field"><span>Chart type</span>' + selectHtml(chartOptions, o.chartType, "setReportOption('chartType', this.value, false)", 'Chart type') + '</label>';
  html += '<label class="field"><span>Chart metric</span>' + selectHtml([['units', 'Consumption (units)'], ['bill', 'Bill amount (₦)']], o.metric, "setReportOption('metric', this.value, false)", 'Chart metric') + '</label>';
  html += '</div>';

  // ----- content -----
  html += '<h3 class="card-title mt">Content</h3><div class="field"><span>Statistics to display</span><div class="check-list">';
  var catalog = REPORT_STATS[o.kind];
  for (var k = 0; k < catalog.length; k++) {
    var on = (o.stats === null || o.stats.indexOf(catalog[k][0]) !== -1) ? ' checked' : '';
    html += '<label class="check"><input type="checkbox"' + on + ' onchange="toggleReportStat(\'' + catalog[k][0] + '\', this.checked)"><span>' + esc(catalog[k][1]) + '</span></label>';
  }
  html += '</div></div><div class="check-list">';
  html += checkOptionHtml('showNames', 'Show customer names (off = Customer 1, 2, 3…)');
  html += checkOptionHtml('showBilling', 'Show billing information');
  html += checkOptionHtml('showRate', 'Show rate per unit');
  if (data.settings.logo) { html += checkOptionHtml('showLogo', 'Show my logo'); }
  else { html += '<p class="muted small">Add a logo in Settings to show it on reports.</p>'; }
  html += '</div><p class="muted small">Every report always states the reading period and any estimates. This cannot be switched off.</p>';
  return html;
}

function checkOptionHtml(key, label) {
  var checked = reportOptions[key] ? ' checked' : '';
  return '<label class="check"><input type="checkbox"' + checked + ' onchange="setReportOption(\'' + key + '\', this.checked, false)"><span>' + esc(label) + '</span></label>';
}

// ---------------------------------------------------------------------
// CHANGING OPTIONS
// redrawForm = true when the form itself must change (for example new fields)
// ---------------------------------------------------------------------
function setReportOption(key, value, redrawForm, clearCustomers) {
  reportOptions[key] = value;
  if (clearCustomers) { reportOptions.cids = null; }
  if (key === 'cid') { reportOptions.cids = null; }
  if (redrawForm) {
    renderPage();
  } else {
    schedulePreview();
  }
}

function changeReportKind(kind) {
  reportOptions.kind = kind;
  reportOptions.cids = null;
  reportOptions.stats = null;
  if (reportOptions.chartType === 'doughnut' && kind !== 'reading' && kind !== 'analysis') {
    reportOptions.chartType = 'bar';
  }
  renderPage();
}

function toggleReportSession(id, checked) {
  var list = reportOptions.sessionIds;
  var index = list.indexOf(id);
  if (checked && index === -1) { list.push(id); }
  if (!checked && index !== -1) { list.splice(index, 1); }
  reportOptions.cids = null;
  schedulePreview();
}

function toggleReportStat(key, checked) {
  if (reportOptions.stats === null) {
    reportOptions.stats = [];
    var catalog = REPORT_STATS[reportOptions.kind];
    for (var i = 0; i < catalog.length; i++) { reportOptions.stats.push(catalog[i][0]); }
  }
  var index = reportOptions.stats.indexOf(key);
  if (checked && index === -1) { reportOptions.stats.push(key); }
  if (!checked && index !== -1) { reportOptions.stats.splice(index, 1); }
  schedulePreview();
}

function pickReportCustomers() {
  var items = [];
  if (reportOptions.kind === 'reading') {
    var sess = findSession(reportOptions.sessionId);
    for (var i = 0; sess && i < sess.records.length; i++) {
      items.push({ cid: sess.records[i].cid, name: sess.records[i].name });
    }
  } else {
    var cmp = getComparison(reportOptions.sessionIds);
    for (var j = 0; j < cmp.rows.length; j++) { items.push({ cid: cmp.rows[j].cid, name: cmp.rows[j].name }); }
  }
  openCustomerPicker(items, reportOptions.cids, 'applyReportCustomers');
}

function applyReportCustomers(chosen) {
  reportOptions.cids = chosen;
  renderPage();
}

// ---------------------------------------------------------------------
// PREVIEW AND EXPORT
// ---------------------------------------------------------------------
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(refreshReportPreview, 200);
}

function refreshReportPreview() {
  var box = $('reportPreviewBox');
  if (!box) { return; }
  previewCounter++;
  var thisRound = previewCounter;
  makeReportPng(reportOptions, 1, function (result) {
    var currentBox = $('reportPreviewBox');
    if (thisRound !== previewCounter || !currentBox) { return; }     // an older preview, ignore
    currentBox.innerHTML = '';
    if (result.error) {
      $('previewInfo').textContent = '';
      currentBox.innerHTML = emptyBox('Nothing to preview', result.error);
      return;
    }
    result.canvas.className = 'preview-canvas';
    currentBox.appendChild(result.canvas);
    $('previewInfo').textContent = 'The downloaded file is sharper (about 2x this preview). The preview is scaled to fit your screen.';
  });
}

function exportReport(how) {
  showBusy('Preparing your picture…');
  // wait a moment so the busy screen can appear before the heavy drawing starts
  setTimeout(function () { exportReportNow(how); }, 80);
}

function exportReportNow(how) {
  makeReportPng(reportOptions, 2, function (result) {
    hideBusy();
    if (result.error) { toast(result.error, 'error'); return; }
    if (result.scale < 1.6) { toast('Large report: the picture was made less sharp to fit your phone. Choose fewer customers for a sharper image.', 'warn'); }
    if (how === 'share') { sharePngs([result], reportOptions.title || 'MRB99 report'); }
    else { downloadPngs([result]); }
  });
}
